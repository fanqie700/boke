// src/app/api/sessions/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const sessions = await prisma.session.findMany({
    orderBy: { updatedAt: "desc" }, // 按更新时间倒序
  });
  return NextResponse.json(sessions);
}

export async function POST() {
  const session = await prisma.session.create({
    data: { title: "新对话" },
  });
  return NextResponse.json(session);
}