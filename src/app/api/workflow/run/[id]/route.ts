import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

async function resolveOwner(req: NextRequest) {
    const session = await auth();
    const userId = session?.user?.id ?? null;
    const clientId = req.nextUrl.searchParams.get("clientId")?.trim() || null;
    if (!userId && !clientId) return null;
    return userId ? { userId } : { clientId, userId: null };
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    const owner = await resolveOwner(req);
    if (!owner) return NextResponse.json({ error: "缺少身份标识" }, { status: 400 });

    const run = await prisma.workflowRun.findFirst({
        where: { id, ...owner },
        include: { steps: { orderBy: { order: "asc" } } },
    });

    if (!run) return NextResponse.json({ error: "工作流不存在或无权访问" }, { status: 404 });

    return NextResponse.json({ run });
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    const owner = await resolveOwner(req);
    if (!owner) return NextResponse.json({ error: "缺少身份标识" }, { status: 400 });

    const result = await prisma.workflowRun.deleteMany({ where: { id, ...owner } });
    if (result.count === 0) {
        return NextResponse.json({ error: "工作流不存在或无权访问" }, { status: 404 });
    }

    return NextResponse.json({ deleted: result.count });
}
