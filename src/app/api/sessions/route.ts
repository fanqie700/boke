/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 20:08:09
 * @LastEditTime: 2026-12-03 19:52:45
 * @LastEditors: didan
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");
  
  // 检查是否登录
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId && !clientId) {
    return NextResponse.json({ error: "缺少身份标识" }, { status: 400 });
  }

  // 如果登录了，按 userId 查；否则按 clientId 查
  const whereClause = userId ? { userId } : { clientId, userId: null };

  const sessions = await prisma.chatSession.findMany({
    where: whereClause,
    orderBy: { updatedAt: "desc" }, 
  });
  
  return NextResponse.json(sessions, {
    headers: {
      "Cache-Control": "private, max-age=10, stale-while-revalidate=60",
    },
  });
}

export async function POST(req: Request) {
  const { clientId } = await req.json();
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId && !clientId) {
    return NextResponse.json({ error: "缺少身份标识" }, { status: 400 });
  }

  const chatSession = await prisma.chatSession.create({
    data: { 
      title: "新对话",
      clientId: userId ? null : clientId, // 登录了就不需要 clientId 了
      userId: userId || null,             // 如果登录了就挂载 userId
    },
  });
  return NextResponse.json(chatSession);
}