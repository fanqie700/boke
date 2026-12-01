import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// 🔥 初始化 Upstash Redis 限流器（未配置环境变量时降级为空）
let ratelimit: Ratelimit | null = null;
if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
  ratelimit = new Ratelimit({
    redis: redis,
    limiter: Ratelimit.slidingWindow(10, "1 m"), // 1分钟最多10次
  });
}

export const maxDuration = 60;

export async function POST(req: Request) {
  if (ratelimit) {
    const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
    const { success } = await ratelimit.limit(ip);
    if (!success) {
      return NextResponse.json(
        { error: "图片生成请求过于频繁，请稍后再试" },
        { status: 429 }
      );
    }
  }

  try {
    const { prompt, size, model } = await req.json();

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "请输入图片描述" }, { status: 400 });
    }

    if (prompt.length > 2000) {
      return NextResponse.json(
        { error: "描述过长，请精简到 2000 字以内" },
        { status: 413 }
      );
    }

    // 🔥 图片生成需要登录后使用（保护 API Key 与额度）
    const authSession = await auth();
    if (!authSession?.user?.id) {
      return NextResponse.json(
        { error: "图片生成需要登录后使用" },
        { status: 403 }
      );
    }

    const apiKey = process.env.VISION_API_KEY;
    const baseURL = process.env.VISION_BASE_URL;
    if (!apiKey || !baseURL) {
      return NextResponse.json({ error: "缺少模型配置" }, { status: 500 });
    }

    const allowedSizes = ["1024x1024", "768x1344", "864x1152", "1344x768", "1152x864", "1440x720", "720x1440"];
    const imageSize = allowedSizes.includes(size) ? size : "1024x1024";

    const allowedModels = ["cogview-3-flash", "cogview-4-250304"];
    const imageModel = allowedModels.includes(model) ? model : "cogview-3-flash";

    const res = await fetch(`${baseURL}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: imageModel,
        prompt: prompt.trim(),
        size: imageSize,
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
        { error: "图片生成失败", details: errDetail },
        { status: 502 }
      );
    }

    const data = await res.json();
    const image = data?.data?.[0];

    if (!image?.url) {
      return NextResponse.json(
        { error: "模型没有返回图片结果" },
        { status: 502 }
      );
    }

    return NextResponse.json({ url: image.url });
  } catch (err) {
    return NextResponse.json(
      { error: "图片生成时网络异常", details: String(err) },
      { status: 502 }
    );
  }
}

export async function GET() {
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "需要登录" }, { status: 403 });
  }

  const records = await prisma.imageRecord.findMany({
    where: { userId: authSession.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ records });
}

export async function DELETE(req: Request) {
  try {
    const authSession = await auth();
    if (!authSession?.user?.id) {
      return NextResponse.json({ error: "需要登录" }, { status: 403 });
    }

    const { id } = await req.json();
    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "缺少记录 ID" }, { status: 400 });
    }

    await prisma.imageRecord.deleteMany({
      where: { id, userId: authSession.user.id },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[image-gen DELETE] 失败:", err);
    return NextResponse.json(
      { error: "删除失败", details: String(err) },
      { status: 500 }
    );
  }
}