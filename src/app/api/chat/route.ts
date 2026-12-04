import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { buildChatPrompt } from "@/lib/prompts";
import { MODELS } from "@/lib/providers/registry";
import { resolveChat, ModelError } from "@/lib/providers/client";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// 🔥 初始化 Upstash Redis 限流器 (如果没有配环境变量，做个容错降级)
let ratelimit: Ratelimit | null = null;
if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
  ratelimit = new Ratelimit({
    redis: redis,
    limiter: Ratelimit.slidingWindow(15, "1 m"), // 1分钟最多15次
  });
}

export async function POST(req: Request) {
  // 🔥 1. 企业级限流防刷 (基于 IP)
  if (ratelimit) {
    const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
    const { success } = await ratelimit.limit(ip);
    if (!success) {
      return NextResponse.json({ error: "请求过于频繁，请休息一下" }, { status: 429 });
    }
  }

  try {
    const { messages, sessionId, imageDataUrl, model: reqModel, systemPrompt, role } = await req.json();
    
    // 🔥 2. 防 Payload 攻击：限制图片 Base64 的大小 (约 7MB 的 Base64 = 5MB 原图)
    if (imageDataUrl && imageDataUrl.length > 7 * 1024 * 1024) {
      return NextResponse.json({ error: "图片过大，服务器拒绝处理" }, { status: 413 });
    }

    // 🔥 3. 防文本注入攻击：限制单次消息长度
    const lastUserMsg = messages[messages.length - 1];
    if (lastUserMsg.content && lastUserMsg.content.length > 30000) {
      return NextResponse.json({ error: "文本过长，请精简后发送" }, { status: 413 });
    }

    const apiKey = process.env.VISION_API_KEY;
    const baseURL = process.env.VISION_BASE_URL;
    
    const modelVisionMap: Record<string, string> = {
      "glm-5.3-flashx": "glm-5.3v-flashx",
      "glm-5.3-flash": "glm-5.3v-flash",
      "glm-4-flash": "glm-4v-flash",
      "glm-4-air": "glm-4v-plus",
      "glm-4-plus": "glm-4v-plus",
    };

    const searchModels = ["search-std", "search-pro", "search-pro-quark", "search-pro-sogou"];
    const premiumModels = ["glm-5.3-flashx", "glm-5.3-flash", "search-std", "search-pro", "search-pro-quark", "search-pro-sogou"];

    let proxyUrl: string | null = null;
    let proxyKey: string | null = null;
    let proxyBody: Record<string, unknown> | null = null;

    let model = reqModel || "glm-4-flash";
    if (imageDataUrl && modelVisionMap[model]) {
      model = modelVisionMap[model];
    }

    if (searchModels.includes(model) && imageDataUrl) {
      return NextResponse.json({ error: "联网搜索模型暂不支持图片，请切换到其他模型" }, { status: 400 });
    }

    const authSession = await auth();
    const userId = authSession?.user?.id;

    // 🔥 高级模型需要登录后才能使用（admin 也是登录用户，自动放行）
    if (premiumModels.includes(reqModel) && !userId) {
      return NextResponse.json({ error: "该模型需要登录后使用" }, { status: 403 });
    }

    // 🔥 跨供应商路由：注册表里的非智谱模型走统一客户端
    const multiProvider = reqModel && MODELS.some((m) => m.id === reqModel && m.provider !== "zhipu");
    if (multiProvider) {
      if (!userId) {
        return NextResponse.json({ error: "该模型需要登录后使用" }, { status: 403 });
      }
      const meta = MODELS.find((m) => m.id === reqModel)!;
      if (meta.capability === "image") {
        return NextResponse.json({ error: "图像模型不能用于对话" }, { status: 400 });
      }
      let resolved;
      try {
        resolved = resolveChat(reqModel);
      } catch (e) {
        const err = e as ModelError;
        return NextResponse.json({ error: err.message, details: err.details }, { status: err.status || 400 });
      }
      if (imageDataUrl && meta.provider !== "zhipu") {
        return NextResponse.json({ error: "该模型暂不支持图片输入，请切换到 GLM 视觉模型" }, { status: 400 });
      }
      proxyBody = {
        model: resolved.modelId,
        temperature: resolved.temperature,
        max_tokens: resolved.maxTokens,
        stream: true,
        ...(resolved.reasoningEffort ? { reasoning_effort: resolved.reasoningEffort } : {}),
      };
      proxyUrl = `${resolved.baseUrl}/chat/completions`;
      proxyKey = resolved.apiKey;
    }

    if (!apiKey || !baseURL || !sessionId) {
      if (!multiProvider) {
        return NextResponse.json({ error: "缺少配置或 sessionId" }, { status: 400 });
      }
    }

    const chatSession = await prisma.chatSession.findUnique({ where: { id: sessionId } });
    if (!chatSession) return NextResponse.json({ error: "会话不存在" }, { status: 404 });
    if (userId && chatSession.userId && chatSession.userId !== userId) {
      return NextResponse.json({ error: "无权访问" }, { status: 403 });
    }

    let userTextContent = lastUserMsg.content || "请分析这张图片";
    if (imageDataUrl) userTextContent = `[发送了一张图片] ${userTextContent}`;

    await prisma.message.create({
      data: { role: "user", content: userTextContent, sessionId },
    });

    if (chatSession.title === "新对话") {
      await prisma.chatSession.update({
        where: { id: sessionId },
        data: { title: userTextContent.slice(0, 15) },
      });
    }

    const apiMessages: any[] = [];
    const finalSystemPrompt =
      typeof systemPrompt === "string" && systemPrompt.trim()
        ? systemPrompt.trim()
        : buildChatPrompt(role);
    apiMessages.push({ role: "system", content: finalSystemPrompt });

    const MAX_HISTORY_CHARS = 24000;
    const buildMsg = (msg: any, index: number) => {
      if (index === messages.length - 1 && msg.role === "user" && imageDataUrl) {
        return {
          role: "user",
          content: [
            { type: "text", text: msg.content || "请分析这张图片" },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        };
      }
      return { role: msg.role, content: msg.content };
    };

    const textLen = (msg: any) =>
      Array.isArray(msg.content)
        ? msg.content.reduce((n: number, c: any) => n + (c.text?.length || 0), 0)
        : (msg.content?.length || 0);

    let keepFrom = 0;
    let totalChars = 0;
    for (let i = messages.length - 1; i >= 0; i--) {
      totalChars += textLen(messages[i]);
      if (totalChars > MAX_HISTORY_CHARS) {
        keepFrom = i + 1;
        break;
      }
    }
    while (keepFrom < messages.length && messages[keepFrom].role !== "user") {
      keepFrom++;
    }

    messages.slice(keepFrom).forEach((msg: any, relIndex: number) => {
      apiMessages.push(buildMsg(msg, keepFrom + relIndex));
    });

    if (proxyBody && !Array.isArray(proxyBody.messages)) {
      proxyBody.messages = apiMessages;
    }

    const targetUrl = proxyUrl || `${baseURL}/chat/completions`;
    const targetKey = proxyKey || apiKey;
    const targetBody = proxyBody || {
      model: model,
      messages: apiMessages,
      temperature: 0.7,
      stream: true,
    };

    const response = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${targetKey}`,
      },
      body: JSON.stringify(targetBody),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      let detail = errText;
      try {
        const obj = JSON.parse(errText);
        detail = obj.error?.message || obj.message || errText;
      } catch {
        // 保留原文
      }
      throw new Error(`模型调用失败（${response.status}）：${String(detail).slice(0, 160)}`);
    }

    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        if (!reader) return;

        let aiFullContent = "";
        let buffer = "";
        const encoder = new TextEncoder();

        const flushLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) return;
          const data = trimmed.slice(6);
          if (data === "[DONE]") return;
          try {
            const json = JSON.parse(data);
            const content = json.choices?.[0]?.delta?.content || "";
            if (content) {
              aiFullContent += content;
              controller.enqueue(encoder.encode(content));
            }
          } catch (e) {}
        };

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) flushLine(line);
          }
          buffer += decoder.decode();
          if (buffer.trim()) flushLine(buffer);
        } finally {
          controller.close();
          await prisma.message.create({
            data: { role: "assistant", content: aiFullContent, sessionId },
          });
          await prisma.chatSession.update({
            where: { id: sessionId },
            data: { updatedAt: new Date() },
          });
        }
      },
    });

    return new Response(stream, {
      headers: { "Content-Type": "text/event-stream" },
    });
  } catch (err) {
    console.error("Chat API Error:", err);
    return NextResponse.json({ error: "服务器异常" }, { status: 500 });
  }
}