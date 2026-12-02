/*
 * @Description: 模型健康状态（欠费/未开通等不可用模型自动熔断，到期自愈）
 * @Author: didan
 * @Date: 2026-12-02 18:20:00
 * @LastEditTime: 2026-12-02 18:20:00
 * @LastEditors: didan
 */

type BlockReason = "billing" | "unavailable" | "auth" | "network";

interface BlockRecord {
    reason: BlockReason;
    message: string;
    until: number;
}

const BLOCK_DURATION: Record<BlockReason, number> = {
    billing: 6 * 60 * 60 * 1000,
    unavailable: 24 * 60 * 60 * 1000,
    auth: 30 * 60 * 1000,
    network: 60 * 1000,
};

const blocks = new Map<string, BlockRecord>();

function classify(rawText: string): BlockReason | null {
    const lower = rawText.toLowerCase();
    if (lower.includes("arrearage") || lower.includes("overdue") || lower.includes("good standing")) {
        return "billing";
    }
    if (lower.includes("insufficient") || lower.includes("quota")) {
        return "billing";
    }
    if (lower.includes("not activated") || lower.includes("access to model denied") || lower.includes("not authorized")) {
        return "unavailable";
    }
    if (lower.includes("invalid_api_key") || lower.includes("invalidapikey") || lower.includes("unauthorized")) {
        return "auth";
    }
    return null;
}

export function markModelFailure(modelId: string, rawText: string, message: string): void {
    const reason = classify(rawText);
    if (!reason) return;
    blocks.set(modelId, {
        reason,
        message,
        until: Date.now() + BLOCK_DURATION[reason],
    });
}

export function markNetworkFailure(modelId: string): void {
    blocks.set(modelId, {
        reason: "network",
        message: "网络超时或连接失败，稍后重试",
        until: Date.now() + BLOCK_DURATION.network,
    });
}

export function markModelSuccess(modelId: string): void {
    if (blocks.delete(modelId)) {
        console.log(`[health] ${modelId} 已恢复，解除熔断`);
    }
}

export function isModelBlocked(modelId: string): boolean {
    const rec = blocks.get(modelId);
    if (!rec) return false;
    if (Date.now() > rec.until) {
        blocks.delete(modelId);
        return false;
    }
    return true;
}

export function getBlockedModels(): { id: string; reason: BlockReason; message: string }[] {
    const now = Date.now();
    const out: { id: string; reason: BlockReason; message: string }[] = [];
    for (const [id, rec] of blocks.entries()) {
        if (now > rec.until) {
            blocks.delete(id);
            continue;
        }
        out.push({ id, reason: rec.reason, message: rec.message });
    }
    return out;
}
