import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

const clientIdSchema = z.string().min(1).max(200);

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const clientIdRaw = searchParams.get("clientId");

    const session = await auth();
    const userId = session?.user?.id;

    const clientId = clientIdRaw ? clientIdSchema.safeParse(clientIdRaw) : null;
    if (!userId && (!clientId || !clientId.success)) {
      return NextResponse.json({ error: "缺少身份标识" }, { status: 400 });
    }

    const whereClause = userId
      ? { userId }
      : { clientId: clientId!.data, userId: null };

    const sessions = await prisma.chatSession.findMany({
      where: whereClause,
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json(sessions, {
      headers: {
        "Cache-Control": "private, max-age=10, stale-while-revalidate=60",
      },
    });
  } catch (error) {
    console.error("获取会话列表失败:", error);
    return NextResponse.json({ error: "获取会话列表失败" }, { status: 500 });
  }
}

const createBodySchema = z.object({
  clientId: clientIdSchema.optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    const parsed = createBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "参数不合法" }, { status: 400 });
    }
    const clientId = parsed.data.clientId;

    const session = await auth();
    const userId = session?.user?.id;

    if (!userId && !clientId) {
      return NextResponse.json({ error: "缺少身份标识" }, { status: 400 });
    }

    const chatSession = await prisma.chatSession.create({
      data: {
        title: "新对话",
        clientId: userId ? null : clientId,
        userId: userId || null,
      },
    });
    return NextResponse.json(chatSession);
  } catch (error) {
    console.error("创建会话失败:", error);
    return NextResponse.json({ error: "创建会话失败" }, { status: 500 });
  }
}
