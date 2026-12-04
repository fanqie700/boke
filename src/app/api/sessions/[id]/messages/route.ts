// src/app/api/sessions/[id]/messages/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "缺少 Session ID" }, { status: 400 });
    }

    const session = await prisma.chatSession.findUnique({ where: { id } });
    if (!session) {
      return NextResponse.json({ error: "会话不存在" }, { status: 404 });
    }

    const authSession = await auth();
    const userId = authSession?.user?.id;
    const clientId = new URL(req.url).searchParams.get("clientId");

    const owned =
      (userId && session.userId === userId) ||
      (!session.userId && clientId && session.clientId === clientId);
    if (!owned) {
      return NextResponse.json({ error: "无权访问该会话" }, { status: 403 });
    }

    const messages = await prisma.message.findMany({
      where: { sessionId: id },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(messages);
  } catch (error) {
    console.error("获取消息失败:", error);
    return NextResponse.json({ error: "获取消息失败" }, { status: 500 });
  }
}
