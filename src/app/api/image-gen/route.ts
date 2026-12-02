import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { buildImagePrompt } from "@/lib/prompts";
import { MODELS } from "@/lib/providers/registry";
import { generateImage, ModelError } from "@/lib/providers/client";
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

    const multiImage = MODELS.find((m) => m.id === model && m.capability === "image" && m.provider !== "zhipu");

    if (multiImage) {
      if (!authSession?.user?.id) {
        return NextResponse.json({ error: "该模型需要登录后使用" }, { status: 403 });
      }
      let url: string;
      try {
        const r = await generateImage(multiImage.id, buildImagePrompt(prompt.trim(), imageSize).slice(0, 2000), imageSize);
        url = r.url;
      } catch (e) {
        const err = e as ModelError;
        return NextResponse.json({ error: err.message, details: err.details }, { status: err.status || 502 });
      }
      const record = await prisma.imageRecord.create({
        data: {
          prompt: prompt.trim(),
          size: imageSize,
          model: multiImage.id,
          url,
          userId: authSession.user.id,
        },
      });
      return NextResponse.json({ id: record.id, url });
    }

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
        prompt: buildImagePrompt(prompt.trim(), imageSize).slice(0, 2000),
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

    const record = await prisma.imageRecord.create({
      data: {
        prompt: prompt.trim(),
        size: imageSize,
        model: imageModel,
        url: image.url,
        userId: authSession.user.id,
      },
    });

    return NextResponse.json({ id: record.id, url: image.url });
  } catch (err) {
    console.error("[image-gen POST] 失败:", err);
    return NextResponse.json(
      { error: "图片生成时网络异常", details: String(err) },
      { status: 502 }
    );
  }
}

export async function GET(req: Request) {
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "需要登录" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "20", 10) || 20, 1), 60);
  const cursor = searchParams.get("cursor");

  const userId = authSession.user.id;

  const records = await prisma.imageRecord.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = records.length > limit;
  const page = hasMore ? records.slice(0, limit) : records;
  const nextCursor = hasMore ? page[page.length - 1].id : null;
  const total = await prisma.imageRecord.count({ where: { userId } });

  return NextResponse.json({ records: page, nextCursor, hasMore, total });
}

export async function DELETE(req: Request) {
  try {
    const authSession = await auth();
    if (!authSession?.user?.id) {
      return NextResponse.json({ error: "需要登录" }, { status: 403 });
    }

    const body = await req.json();
    const ids: string[] = Array.isArray(body?.ids)
      ? body.ids.filter((v: unknown): v is string => typeof v === "string" && v.length > 0)
      : typeof body?.id === "string"
        ? [body.id]
        : [];

    if (ids.length === 0) {
      return NextResponse.json({ error: "缺少记录 ID" }, { status: 400 });
    }

    if (ids.length > 200) {
      return NextResponse.json({ error: "单次最多删除 200 张" }, { status: 400 });
    }

    const result = await prisma.imageRecord.deleteMany({
      where: { id: { in: ids }, userId: authSession.user.id },
    });

    return NextResponse.json({ success: true, deleted: result.count });
  } catch (err) {
    console.error("[image-gen DELETE] 失败:", err);
    return NextResponse.json(
      { error: "删除失败", details: String(err) },
      { status: 500 }
    );
  }
}