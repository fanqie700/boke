// src/app/api/sessions/[id]/messages/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 关键：在 Next.js 15 中，必须 await params
    const { id } = await params;
    
    if (!id) {
      return NextResponse.json({ error: "缺少 Session ID" }, { status: 400 });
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