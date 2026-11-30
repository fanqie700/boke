// src/app/api/chat/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const { messages, sessionId } = await req.json();
    const apiKey = process.env.VISION_API_KEY;
    const baseURL = process.env.VISION_BASE_URL;
    const model = "glm-4-flash"; 

    if (!apiKey || !baseURL || !sessionId) {
      return NextResponse.json({ error: "缺少配置或 sessionId" }, { status: 400 });
    }

    // 1. 先把用户的消息存进数据库
    const lastUserMsg = messages[messages.length - 1];
    await prisma.message.create({
      data: {
        role: "user",
        content: lastUserMsg.content,
        sessionId,
      },
    });

    // 2. 如果这是第一句话，自动把会话标题改成这句话
    const session = await prisma.session.findUnique({ where: { id: sessionId } });
    if (session && session.title === "新对话") {
      await prisma.session.update({
        where: { id: sessionId },
        data: { title: lastUserMsg.content.slice(0, 15) }, // 截取前15个字作为标题
      });
    }

    // 3. 请求大模型
    const response = await fetch(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.7,
        stream: true,
      }),
    });

    if (!response.ok) throw new Error("模型调用失败");

    // 4. 创建流，并在流结束时保存 AI 回复
    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        if (!reader) return;

        let aiFullContent = ""; // 收集完整的 AI 回复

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
                    aiFullContent += content; // 累积文本
                    controller.enqueue(new TextEncoder().encode(content));
                  }
                } catch (e) {}
              }
            }
          }
        } finally {
          controller.close();
          // 5. 流结束，把 AI 的完整回复存入数据库
          await prisma.message.create({
            data: {
              role: "assistant",
              content: aiFullContent,
              sessionId,
            },
          });
          // 更新会话的最后活跃时间
          await prisma.session.update({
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
    return NextResponse.json({ error: "服务器异常", details: String(err) }, { status: 500 });
  }
}