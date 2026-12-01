/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 21:52:07
 * @LastEditTime: 2026-11-30 21:52:14
 * @LastEditors: didan
 */
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  // 1. 获取当前登录用户
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { clientId } = await req.json();
  if (!clientId) {
    return NextResponse.json({ success: true, message: "无需合并" });
  }

  try {
    // 2. 把该 clientId 下、且没有 userId 的会话，全部绑定到当前 userId
    const result = await prisma.chatSession.updateMany({
      where: {
        clientId: clientId,
        userId: null, // 确保只合并没主的
      },
      data: {
        userId: session.user.id,
      },
    });

    return NextResponse.json({ success: true, count: result.count });
  } catch (error) {
    console.error("合并数据失败:", error);
    return NextResponse.json({ error: "合并失败" }, { status: 500 });
  }
}