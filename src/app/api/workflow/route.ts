/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-02 20:51:46
 * @LastEditTime: 2026-12-03 19:52:31
 * @LastEditors: didan
 */
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
    const session = await auth();
    const userId = session?.user?.id ?? null;
    const clientId = req.nextUrl.searchParams.get("clientId")?.trim() || null;

    if (!userId && !clientId) {
        return NextResponse.json({ runs: [], total: 0 });
    }

    const where = userId ? { userId } : { clientId, userId: null };

    const [runs, total] = await Promise.all([
        prisma.workflowRun.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 30,
            select: {
                id: true,
                title: true,
                prompt: true,
                framework: true,
                model: true,
                status: true,
                createdAt: true,
                steps: { select: { key: true, status: true, order: true }, orderBy: { order: "asc" } },
            },
        }),
        prisma.workflowRun.count({ where }),
    ]);

    return NextResponse.json(
        { runs, total },
        {
            headers: {
                "Cache-Control": "private, max-age=15, stale-while-revalidate=60",
            },
        }
    );
}