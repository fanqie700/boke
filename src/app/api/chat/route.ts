import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();

    const apiKey = process.env.VISION_API_KEY;
    const baseURL = process.env.VISION_BASE_URL;
    // 使用免费的文本模型，响应快
    const model = "glm-4-flash"; 

    if (!apiKey || !baseURL) {
      return NextResponse.json({ error: "缺少 API 配置" }, { status: 500 });
    }

    // 向智谱发起请求，并开启 stream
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
        stream: true, // 🔥 开启流式输出
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json({ error: "模型调用失败", details: errText }, { status: 502 });
    }

    // 创建一个可读流，用于向前端实时发送数据
    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        
        if (!reader) {
          controller.close();
          return;
        }

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            // 解码当前数据块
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
                    // 把解析出的纯文本实时塞给前端
                    controller.enqueue(new TextEncoder().encode(content));
                  }
                } catch (e) {
                  // 忽略不完整 JSON 的解析错误
                }
              }
            }
          }
        } catch (error) {
          controller.error(error);
        } finally {
          controller.close();
        }
      },
    });

    // 返回流式响应
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: "服务器异常", details: String(err) }, { status: 500 });
  }
}