import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { chat, ModelError, type ChatMessage } from "@/lib/providers/client";
import { listModels } from "@/lib/providers/registry";
import { buildVisionPrompt, buildVisionUserText, type VisionMode } from "@/lib/prompts";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

let ratelimit: Ratelimit | null = null;
if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
  ratelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(8, "1 m"),
  });
}

export const maxDuration = 60;

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const ALLOWED_MODES: VisionMode[] = ["describe", "ocr", "ui"];

function parseDataUrl(image: string): { mime: string; base64: string } | null {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(image.trim());
  if (!match) return null;
  return { mime: match[1].toLowerCase(), base64: match[2].replace(/\s/g, "") };
}

export async function GET() {
  const models = listModels("vision").map((m) => ({
    id: m.id,
    label: m.label,
    description: m.description,
  }));
  return NextResponse.json({ models });
}

export async function POST(req: Request) {
  try {
    const authSession = await auth();
    if (!authSession?.user?.id) {
      return NextResponse.json({ error: "图片识别需要登录后使用" }, { status: 403 });
    }

    if (ratelimit) {
      const { success } = await ratelimit.limit(`vision:${authSession.user.id}`);
      if (!success) {
        return NextResponse.json({ error: "识别请求过于频繁，请稍后再试" }, { status: 429 });
      }
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    const { image, question, mode, model } = body as {
      image?: unknown;
      question?: unknown;
      mode?: unknown;
      model?: unknown;
    };

    if (typeof image !== "string" || !image.trim()) {
      return NextResponse.json({ error: "请先选择要识别的图片" }, { status: 400 });
    }

    const parsed = parseDataUrl(image);
    if (!parsed) {
      return NextResponse.json(
        { error: "图片格式不正确，请上传 PNG / JPEG / WEBP / GIF 格式的图片" },
        { status: 400 }
      );
    }
    if (!ALLOWED_MIME.includes(parsed.mime)) {
      return NextResponse.json({ error: `不支持的图片类型：${parsed.mime}` }, { status: 400 });
    }

    const byteLength = Math.ceil((parsed.base64.length * 3) / 4);
    if (byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "图片过大，请压缩到 6MB 以内再试" }, { status: 413 });
    }

    const visionMode: VisionMode = ALLOWED_MODES.includes(mode as VisionMode)
      ? (mode as VisionMode)
      : "describe";

    const visionModels = listModels("vision");
    if (visionModels.length === 0) {
      return NextResponse.json({ error: "服务端暂未配置可用的视觉模型" }, { status: 500 });
    }
    const picked =
      (typeof model === "string" && visionModels.find((m) => m.id === model)) || visionModels[0];

    const userText = buildVisionUserText(
      typeof question === "string" ? question : "",
      visionMode
    );

    const messages: ChatMessage[] = [
      { role: "system", content: buildVisionPrompt(visionMode) },
      {
        role: "user",
        content: [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: image.trim() } },
        ],
      },
    ];

    const result = await chat(picked.id, messages, { temperature: 0.2, maxTokens: 4096 });

    return NextResponse.json({
      text: result.text,
      model: picked.id,
      modelLabel: picked.label,
      mode: visionMode,
    });
  } catch (err) {
    if (err instanceof ModelError) {
      return NextResponse.json(
        { error: err.message, details: err.details },
        { status: err.status || 502 }
      );
    }
    console.error("[vision POST] 失败:", err);
    return NextResponse.json(
      { error: "图片识别时网络异常", details: String(err) },
      { status: 502 }
    );
  }
}