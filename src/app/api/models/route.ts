/*
 * @Description: 模型清单接口（前端据此渲染模型选择器）
 * @Author: didan
 * @Date: 2026-12-02 22:40:00
 * @LastEditTime: 2026-12-02 18:25:00
 * @LastEditors: didan
 */
import { NextResponse } from "next/server";
import { MODELS, toPublicModel } from "@/lib/providers/registry";
import { getBlockedModels, isModelBlocked } from "@/lib/providers/health";

export async function GET() {
    const blocked = getBlockedModels();
    const visible = MODELS.filter((m) => !isModelBlocked(m.id));

    return NextResponse.json({
        models: visible.map(toPublicModel),
        hiddenCount: MODELS.length - visible.length,
        hidden: blocked.map((b) => ({ id: b.id, reason: b.reason })),
    });
}
