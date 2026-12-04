// src/app/api/sessions/[id]/route.ts
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

export async function DELETE(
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
      return NextResponse.json({ error: "无权删除该会话" }, { status: 403 });
    }

    await prisma.chatSession.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "会话不存在" }, { status: 404 });
    }
    console.error("删除会话失败:", error);
    return NextResponse.json({ error: "删除会话失败" }, { status: 500 });
  }
}
