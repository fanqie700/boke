import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

// 🔥 简单的内存限流缓存
const rateLimit = new Map<string, { count: number; resetTime: number }>();

export async function POST(req: Request) {
  // 🔥 1. 防刷限流逻辑 (基于 IP)
  const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown";
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 分钟
  const maxRequests = 15; // 每分钟最多 15 次请求

  const userRecord = rateLimit.get(ip);
  if (userRecord) {
    if (now > userRecord.resetTime) {
      rateLimit.set(ip, { count: 1, resetTime: now + windowMs });
    } else {
      if (userRecord.count >= maxRequests) {
        return NextResponse.json({ error: "请求过于频繁，请稍后再试" }, { status: 429 });
      }
      userRecord.count++;
    }
  } else {
    rateLimit.set(ip, { count: 1, resetTime: now + windowMs });
  }
  if (rateLimit.size > 1000) rateLimit.clear(); // 防止内存泄漏

  try {
    // 🔥 2. 接收 systemPrompt
    const { messages, sessionId, imageDataUrl, model: reqModel, systemPrompt } = await req.json();
    const apiKey = process.env.VISION_API_KEY;
    const baseURL = process.env.VISION_BASE_URL;
    
    let model = reqModel || "glm-4-flash";
    if (imageDataUrl) {
      if (model === "glm-4-flash") model = "glm-4v-flash";
      else if (model === "glm-4-air" || model === "glm-4-plus") model = "glm-4v-plus";
    }

    const authSession = await auth();
    const userId = authSession?.user?.id;

    if (!apiKey || !baseURL || !sessionId) {
      return NextResponse.json({ error: "缺少配置或 sessionId" }, { status: 400 });
    }

    const chatSession = await prisma.chatSession.findUnique({ where: { id: sessionId } });
    if (!chatSession) return NextResponse.json({ error: "会话不存在" }, { status: 404 });
    if (userId && chatSession.userId && chatSession.userId !== userId) {
      return NextResponse.json({ error: "无权访问" }, { status: 403 });
    }

    const lastUserMsg = messages[messages.length - 1];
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

    // 🔥 3. 构造 messages 数组（插入 System Prompt）
    const apiMessages: any[] = [];
    if (systemPrompt) {
      apiMessages.push({ role: "system", content: systemPrompt });
    }

    messages.forEach((msg: any, index: number) => {
      if (index === messages.length - 1 && msg.role === "user" && imageDataUrl) {
        apiMessages.push({
          role: "user",
          content: [
            { type: "text", text: msg.content || "请分析这张图片" },
            { type: "image_url", image_url: { url: imageDataUrl } }
          ]
        });
      } else {
        apiMessages.push({ role: msg.role, content: msg.content });
      }
    });

    const response = await fetch(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: apiMessages,
        temperature: 0.7,
        stream: true,
      }),
    });

    if (!response.ok) throw new Error("模型调用失败");

    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        if (!reader) return;

        let aiFullContent = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split("\n").filter((line) => line.trim() !== "");

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const data = line.slice(6);
                if (data === "[DONE]") continue;
                try {
                  const json = JSON.parse(data);
                  const content = json.choices[0]?.delta?.content || "";
                  if (content) {
                    aiFullContent += content;
                    controller.enqueue(new TextEncoder().encode(content));
                  }
                } catch (e) {}
              }
            }
          }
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