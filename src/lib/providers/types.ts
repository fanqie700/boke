/*
 * @Description: 模型供应商与模型注册表类型定义
 * @Author: didan
 * @Date: 2026-12-02 22:30:00
 * @LastEditTime: 2026-12-02 17:23:36
 * @LastEditors: didan
 */

export type ProviderId = "zhipu" | "siliconflow" | "aliyun";

export type ModelCapability = "chat" | "code" | "image" | "vision";

export interface ProviderMeta {
    id: ProviderId;
    name: string;
    chatBaseUrl: string;
    apiKey: string;
    supportsCompletions: boolean;
}

export interface ModelMeta {
    id: string;
    label: string;
    provider: ProviderId;
    capability: ModelCapability;
    description?: string;
    maxTokens?: number;
    fast?: boolean;
    dial?: {
        temperature?: number;
        maxTokens?: number;
        reasoningEffort?: "low" | "high" | "max";
        extraBody?: Record<string, unknown>;
    };
    image?: {
        sizes: string[];
        defaultParams?: Record<string, unknown>;
    };
    free?: boolean;
    paid?: boolean;
}