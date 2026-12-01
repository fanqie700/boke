/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 20:08:52
 * @LastEditTime: 2026-11-30 21:24:29
 * @LastEditors: didan
 */
// src/app/api/sessions/[id]/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await prisma.chatSession.delete({ where: { id } });
  return NextResponse.json({ success: true });
}