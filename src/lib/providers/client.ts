/*
 * @Description: 统一模型调用客户端（屏蔽各家供应商差异）
 * @Author: didan
 * @Date: 2026-12-02 22:36:00
 * @LastEditTime: 2026-12-02 17:32:59
 * @LastEditors: didan
 */
import { getModel, getProvider } from "./registry";
import type { ModelMeta } from "./types";
import { markModelFailure, markModelSuccess, markNetworkFailure } from "./health";

const ERROR_HINTS: Record<string, string> = {
    Arrearage: "账户欠费，请到阿里云百炼控制台充值后再使用",
    InvalidApiKey: "API Key 无效或已过期",
    insufficient_quota: "配额已用尽，请充值",
    "product is not activated": "该模型尚未开通，请到百炼控制台开通对应模型",
    "Access to model denied": "当前账号无权访问该模型，需要单独申请开通",
    "url error": "该模型不支持此调用方式，或参数不合法",
};

function translateError(rawText: string, fallback: string): string {
    const lower = rawText.toLowerCase();
    for (const [key, hint] of Object.entries(ERROR_HINTS)) {
        if (rawText.includes(key) || lower.includes(key.toLowerCase())) return hint;
    }
    if (lower.includes("overdue-payment") || lower.includes("good standing")) return ERROR_HINTS.Arrearage;
    if (lower.includes("not activated") || lower.includes("not authorized")) return ERROR_HINTS["product is not activated"];
    if (lower.includes("quota") || lower.includes("insufficient")) return ERROR_HINTS.insufficient_quota;
    return fallback;
}

export interface ChatMessage {
    role: "system" | "user" | "assistant";
    content:
        | string
        | Array<
              | { type: "text"; text: string }
              | { type: "image_url"; image_url: { url: string } }
          >;
}

export interface ChatResult {
    text: string;
    reasoning: string;
    finishReason: string;
    model: string;
    provider: string;
}

export class ModelError extends Error {
    status: number;
    details?: string;
    constructor(status: number, message: string, details?: string) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

export async function chat(
    modelId: string,
    messages: ChatMessage[],
    overrides?: {
        temperature?: number;
        maxTokens?: number;
        reasoningEffort?: "low" | "high" | "max";
    }
): Promise<ChatResult> {
    const meta = getModel(modelId);
    if (!meta) throw new ModelError(400, `未知模型：${modelId}`);
    if (meta.capability === "image") throw new ModelError(400, `${modelId} 是图像模型，不能用于对话`);

    const provider = getProvider(meta.provider);
    if (!provider.apiKey) {
        throw new ModelError(
            500,
            `服务端缺少 ${provider.name} 的 API Key（${meta.provider === "zhipu" ? "VISION_API_KEY" : meta.provider === "siliconflow" ? "SILICONFLOW_API_KEY" : "ALIYUN_API_KEY"}）`
        );
    }

    const body: Record<string, unknown> = {
        model: meta.id,
        messages,
        temperature: overrides?.temperature ?? meta.dial?.temperature ?? 0.7,
        max_tokens: overrides?.maxTokens ?? meta.dial?.maxTokens ?? 4096,
        stream: false,
    };

    const effort = overrides?.reasoningEffort ?? meta.dial?.reasoningEffort;
    if (effort) {
        body.reasoning_effort = effort;
    }

    if (meta.dial?.extraBody) {
        Object.assign(body, meta.dial.extraBody);
    }

    let res: Response;
    try {
        res = await fetch(`${provider.chatBaseUrl}/chat/completions`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${provider.apiKey}`,
            },
            body: JSON.stringify(body),
        });
    } catch (err) {
        markNetworkFailure(meta.id);
        throw new ModelError(502, `连接 ${provider.name} 失败`, String(err));
    }

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        let detail = errText;
        try {
            const obj = JSON.parse(errText);
            detail = obj.error?.message || obj.message || errText;
        } catch {
            // 保留原文
        }
        markModelFailure(meta.id, errText + " " + detail, translateError(errText, `${provider.name} 调用失败（${res.status}）`));
        throw new ModelError(res.status, translateError(errText, `${provider.name} 调用失败（${res.status}）`), detail);
    }

    const data = await res.json();
    const choice = data?.choices?.[0];
    const message = choice?.message;
    const content: string = typeof message?.content === "string" ? message.content : "";
    const reasoning: string = typeof message?.reasoning_content === "string" ? message.reasoning_content : "";
    const text = content.trim() ? content : reasoning;

    if (!text.trim()) {
        throw new ModelError(
            502,
            "模型没有返回内容",
            `finish_reason=${choice?.finish_reason ?? "unknown"}，可能是思考耗尽 max_tokens 或被截断`
        );
    }

    markModelSuccess(meta.id);

    return {
        text,
        reasoning,
        finishReason: choice?.finish_reason ?? "unknown",
        model: meta.id,
        provider: provider.name,
    };
}

export async function generateImage(
    modelId: string,
    prompt: string,
    size: string
): Promise<{ url: string; model: string; provider: string }> {
    const meta = getModel(modelId);
    if (!meta) throw new ModelError(400, `未知图像模型：${modelId}`);
    if (meta.capability !== "image") throw new ModelError(400, `${modelId} 不是图像模型`);

    const provider = getProvider(meta.provider);
    if (!provider.apiKey) {
        throw new ModelError(500, `服务端缺少 ${provider.name} 的 API Key`);
    }

    const body: Record<string, unknown> = {
        model: meta.id,
        prompt,
        size,
        n: 1,
    };

    if (meta.provider === "siliconflow") {
        body.image_size = size;
        delete body.size;
        body.num_inference_steps = meta.dial?.extraBody?.num_inference_steps ?? 25;
    }

    let res: Response;
    try {
        res = await fetch(`${provider.chatBaseUrl}/images/generations`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${provider.apiKey}`,
            },
            body: JSON.stringify(body),
        });
    } catch (err) {
        markNetworkFailure(meta.id);
        throw new ModelError(502, `连接 ${provider.name} 失败`, String(err));
    }

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        let detail = errText;
        try {
            const obj = JSON.parse(errText);
            detail = obj.error?.message || obj.message || errText;
        } catch {
            // 保留原文
        }
        markModelFailure(meta.id, errText + " " + detail, translateError(errText, `${provider.name} 图像生成失败`));
        throw new ModelError(res.status, translateError(errText, `${provider.name} 图像生成失败`), detail);
    }

    const data = await res.json();
    const url: string =
        data?.data?.[0]?.url ||
        data?.images?.[0]?.url ||
        data?.results?.[0]?.url ||
        "";

    if (!url) {
        throw new ModelError(502, `${provider.name} 未返回图片地址`, JSON.stringify(data).slice(0, 300));
    }

    return { url, model: meta.id, provider: provider.name };
}

export function defaultChatModel(): ModelMeta {
    const m = getModel("deepseek-ai/DeepSeek-V4.1-Flash");
    if (m) return m;
    return getProvider("zhipu").apiKey ? getModel("glm-5.3-flash")! : getModel("glm-4-flash")!;
}

export function defaultCodeModel(): ModelMeta {
    return getModel("glm-5.3-flashx") || getModel("glm-4-flash")!;
}

export function defaultImageModel(): ModelMeta {
    return getModel("cogview-3-flash") || getModel("Qwen/Qwen-Image")!;
}

export interface ResolvedChat {
    providerName: string;
    baseUrl: string;
    apiKey: string;
    modelId: string;
    temperature: number;
    maxTokens: number;
    reasoningEffort?: "low" | "high" | "max";
}

export function resolveChat(modelId: string, overrides?: { temperature?: number; maxTokens?: number }): ResolvedChat {
    const meta = getModel(modelId);
    if (!meta) throw new ModelError(400, `未知模型：${modelId}`);
    const provider = getProvider(meta.provider);
    if (!provider.apiKey) {
        throw new ModelError(500, `服务端缺少 ${provider.name} 的 API Key`);
    }
    return {
        providerName: provider.name,
        baseUrl: provider.chatBaseUrl,
        apiKey: provider.apiKey,
        modelId: meta.id,
        temperature: overrides?.temperature ?? meta.dial?.temperature ?? 0.7,
        maxTokens: overrides?.maxTokens ?? meta.dial?.maxTokens ?? 4096,
        reasoningEffort: meta.dial?.reasoningEffort,
    };
}

export function isRegisteredModel(modelId: string): boolean {
    return !!getModel(modelId);
}