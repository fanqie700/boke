import { NextResponse } from "next/server";
import { z } from "zod";
import { buildSystemPrompt } from "@/lib/prompts";
import type { Framework } from "@/types/agent";

const bodySchema = z.object({
  requirement: z.string().min(1),
  framework: z.enum(["react-vite", "nextjs", "vue-vite"]),
  imageDataUrl: z.string().optional(),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "参数不合法", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { requirement, framework, imageDataUrl } = parsed.data;

  const apiKey = process.env.VISION_API_KEY;
  const baseURL = process.env.VISION_BASE_URL;
  const model = process.env.VISION_MODEL;

  if (!apiKey || !baseURL || !model) {
    return NextResponse.json(
      { error: "服务端缺少 VISION_API_KEY / VISION_BASE_URL / VISION_MODEL" },
      { status: 500 }
    );
  }

  // 构造用户消息：文本 + 可选图片
  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: requirement }];

  if (imageDataUrl) {
    userContent.push({
      type: "image_url",
      image_url: { url: imageDataUrl },
    });
  }

  let modelText: string;

  try {
    const res = await fetch(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: buildSystemPrompt(framework as Framework) },
          { role: "user", content: userContent },
        ],
        temperature: 0.2, // 降低随机性
        max_tokens: 4096, 
        // 注意：去掉了 max_tokens，防止长代码被强行截断导致解析失败
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let errDetail = errText;
      try {
        const errObj = JSON.parse(errText);
        errDetail = errObj.error?.message || errText;
      } catch {
        // 保留原文
      }
      return NextResponse.json(
        { error: "模型调用失败", details: errDetail },
        { status: 502 }
      );
    }

    const data = await res.json();
    modelText = data?.choices?.[0]?.message?.content;

    if (typeof modelText !== "string" || !modelText.trim()) {
      return NextResponse.json(
        { error: "模型没有返回文本内容" },
        { status: 502 }
      );
    }
  } catch (err) {
    return NextResponse.json(
      { error: "调用模型时网络异常", details: String(err) },
      { status: 502 }
    );
  }

  // ====== 核心解析逻辑（加入容错） ======
  const files: { path: string; content: string }[] = [];
  
  // 容错正则：优先匹配到 </file>，如果没匹配到，就匹配到字符串结尾
  const fileRegex = /<file\s+path="([^"]+)">([\s\S]*?)(?:<\/file>|$)/g;
  
  let match;
  while ((match = fileRegex.exec(modelText)) !== null) {
    // 剔除可能残留的 </file> 标签
    let content = match[2].trim();
    if (content.endsWith("</file>")) {
      content = content.slice(0, -7).trim();
    }
    files.push({
      path: match[1].trim(),
      content,
    });
  }

  // 如果正则没有匹配到任何文件，说明模型没有按格式回答
  if (files.length === 0) {
    return NextResponse.json(
      { 
        error: "未能从模型返回中提取到文件，模型可能没有按 XML 格式输出", 
        raw: modelText.slice(0, 800) 
      },
      { status: 502 }
    );
  }

  // 将提取好的结构化数据返回给前端
  return NextResponse.json({
    files,
    notes: `成功生成 ${files.length} 个文件`,
  });
}