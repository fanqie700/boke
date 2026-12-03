/*
 * @Description: 供应商与模型注册表（配置驱动，新增模型只需追加一项）
 * @Author: didan
 * @Date: 2026-12-02 22:32:00
 * @LastEditTime: 2026-12-02 18:04:36
 * @LastEditors: didan
 */
import type { ProviderId, ProviderMeta, ModelMeta } from "./types";

export const PROVIDERS: Record<ProviderId, ProviderMeta> = {
    zhipu: {
        id: "zhipu",
        name: "智谱 GLM",
        chatBaseUrl: process.env.VISION_BASE_URL || "https://open.bigmodel.cn/api/paas/v4",
        apiKey: process.env.VISION_API_KEY || "",
        supportsCompletions: true,
    },
    siliconflow: {
        id: "siliconflow",
        name: "硅基流动",
        chatBaseUrl: process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1",
        apiKey: process.env.SILICONFLOW_API_KEY || "",
        supportsCompletions: true,
    },
    aliyun: {
        id: "aliyun",
        name: "阿里云百炼",
        chatBaseUrl:
            process.env.ALIYUN_BASE_URL ||
            "https://dashscope.aliyuncs.com/compatible-mode/v1",
        apiKey: process.env.ALIYUN_API_KEY || "",
        supportsCompletions: true,
    },
};

const IMAGE_SIZES_SQUARE = ["1024x1024", "768x768", "512x512"];
const IMAGE_SIZES_RATIO = ["1024x1024", "1344x768", "768x1344", "1440x720", "720x1440"];
const ALIYUN_IMAGE_SIZES = ["1024x1024", "1280x720", "720*1280", "960x1280", "1280x960"];

const aliyunChat = (
    id: string,
    label: string,
    description: string,
    opts?: { capability?: "chat" | "code" | "vision"; fast?: boolean; maxTokens?: number }
): ModelMeta => ({
    id,
    label,
    provider: "aliyun",
    capability: opts?.capability ?? "chat",
    description,
    dial: { temperature: 0.7, maxTokens: opts?.maxTokens ?? 8192 },
    fast: opts?.fast,
    paid: true,
});


export const MODELS: ModelMeta[] = [
    {
        id: "glm-5.3-flashx",
        label: "GLM-5.3 FlashX",
        provider: "zhipu",
        capability: "code",
        description: "智谱旗舰推理模型，代码生成质量最高",
        dial: { temperature: 0.7, maxTokens: 8192, reasoningEffort: "low" },
        free: true,
    },
    {
        id: "glm-5.3-flash",
        label: "GLM-5.3 Flash",
        provider: "zhipu",
        capability: "code",
        description: "智谱快速模型，性价比高",
        dial: { temperature: 0.7, maxTokens: 8192, reasoningEffort: "low" },
        free: true,
    },
    {
        id: "glm-4-flash",
        label: "GLM-4 Flash",
        provider: "zhipu",
        capability: "code",
        description: "免费基础模型，无需登录",
        dial: { temperature: 0.6, maxTokens: 4096 },
        free: true,
        fast: true,
    },
    {
        id: "Qwen/Qwen3-Coder-30B-A3B-Instruct",
        label: "Qwen3 Coder 30B（硅基）",
        provider: "siliconflow",
        capability: "code",
        description: "硅基流动托管的 Qwen3 Coder",
        dial: { temperature: 0.5, maxTokens: 8192 },
    },
    {
        id: "deepseek-ai/DeepSeek-V4.1-Flash",
        label: "DeepSeek V4.1 Flash",
        provider: "siliconflow",
        capability: "chat",
        description: "快速通用对话，响应约 0.8s",
        dial: { temperature: 0.7, maxTokens: 4096 },
        fast: true,
    },
    {
        id: "Pro/deepseek-ai/DeepSeek-V3.2",
        label: "DeepSeek V3.2",
        provider: "siliconflow",
        capability: "chat",
        description: "DeepSeek 旗舰对话模型",
        dial: { temperature: 0.7, maxTokens: 8192 },
    },
    {
        id: "zai-org/GLM-5.3",
        label: "GLM-5.3（硅基）",
        provider: "siliconflow",
        capability: "chat",
        description: "硅基流动托管的 GLM 旗舰版",
        dial: { temperature: 0.7, maxTokens: 8192, reasoningEffort: "low" },
    },
    {
        id: "qwen3.7-plus",
        label: "Qwen3.7 Plus",
        provider: "aliyun",
        capability: "chat",
        description: "阿里通义千问增强版，综合能力强",
        dial: { temperature: 0.7, maxTokens: 8192 },
    },
    {
        id: "qwen3.6-flash",
        label: "Qwen3.6 Flash",
        provider: "aliyun",
        capability: "chat",
        description: "阿里通义千问快速版，响应快成本低",
        dial: { temperature: 0.7, maxTokens: 4096 },
        fast: true,
    },

    aliyunChat("qwen4-max", "Qwen4 Max", "通义千问新一代旗舰多模态模型"),
    aliyunChat("qwen3.8-max", "Qwen3.8 Max", "千问 3.8 旗舰，综合能力顶尖"),
    aliyunChat("qwen3.8-max-0902", "Qwen3.8 Max 0902", "千问 3.8 旗舰快照版"),
    aliyunChat("qwen3.8-flash", "Qwen3.8 Flash", "千问 3.8 快速版", { fast: true, maxTokens: 4096 }),
    aliyunChat("qwen3.7-max", "Qwen3.7 Max", "千问 3.7 旗舰"),
    aliyunChat("qwen3.7-max-preview", "Qwen3.7 Max Preview", "千问 3.7 旗舰预览版"),
    aliyunChat("qwen3.7-flash", "Qwen3.7 Flash", "千问 3.7 快速版", { fast: true, maxTokens: 4096 }),
    aliyunChat("qwen3.6-plus", "Qwen3.6 Plus", "千问 3.6 增强版"),
    aliyunChat("qwen3-vl-plus", "Qwen3 VL Plus", "千问视觉理解增强版，可读图", { capability: "vision" }),
    aliyunChat("qwen-max", "Qwen Max", "千问经典旗舰"),
    aliyunChat("qwen-plus", "Qwen Plus", "千问通用增强版"),
    aliyunChat("qwen-plus-latest", "Qwen Plus Latest", "千问通用增强版最新"),
    aliyunChat("qwen-flash", "Qwen Flash", "千问通用快速版", { fast: true, maxTokens: 4096 }),
    aliyunChat("qwen-long", "Qwen Long", "千问长文本模型，适合长文档"),
    aliyunChat("glm-5.3", "GLM-5.3（阿里）", "阿里托管的 GLM-5.3"),
    aliyunChat("glm-5.3-prime", "GLM-5.3 Prime（阿里）", "阿里托管的 GLM-5.3 旗舰版"),
    aliyunChat("glm-5.2", "GLM-5.2（阿里）", "阿里托管的 GLM-5.2"),
    aliyunChat("glm-5.1", "GLM-5.1（阿里）", "阿里托管的 GLM-5.1"),
    aliyunChat("glm-5", "GLM-5（阿里）", "阿里托管的 GLM-5"),
    aliyunChat("kimi-k3", "Kimi K3", "月之暗面 K3 旗舰"),
    aliyunChat("kimi-k3.1-pro", "Kimi K3.1 Pro", "月之暗面 K3.1 Pro"),
    aliyunChat("kimi-k2.7-code", "Kimi K2.7 Code", "Kimi 代码专用模型", { capability: "code" }),
    aliyunChat("kimi-k2.6", "Kimi K2.6", "月之暗面 K2.6"),
    aliyunChat("kimi-k2.5", "Kimi K2.5", "月之暗面 K2.5"),
    aliyunChat("deepseek-v4-pro", "DeepSeek V4 Pro", "DeepSeek V4 旗舰"),
    aliyunChat("deepseek-v4-pro-0813", "DeepSeek V4 Pro 0813", "DeepSeek V4 旗舰快照"),
    aliyunChat("deepseek-v4.1-flash", "DeepSeek V4.1 Flash（阿里）", "DeepSeek V4.1 快速版", { fast: true, maxTokens: 4096 }),
    aliyunChat("deepseek-v4-flash-0731", "DeepSeek V4 Flash 0731", "DeepSeek V4 快速版", { fast: true, maxTokens: 4096 }),
    aliyunChat("MiniMax-M2.5", "MiniMax M2.5", "MiniMax M2.5 通用模型"),
    aliyunChat("qwen3-coder-flash", "Qwen3 Coder Flash（阿里）", "阿里代码专用模型，速度最快（约 0.2s）", { capability: "code", fast: true }),
    {
        id: "Qwen/Qwen-Image",
        label: "Qwen Image",
        provider: "siliconflow",
        capability: "image",
        description: "通义万相文生图，语义理解强",
        image: { sizes: IMAGE_SIZES_RATIO },
    },
    {
        id: "Kwai-Kolors/Kolors",
        label: "Kolors",
        provider: "siliconflow",
        capability: "image",
        description: "快手可图文生图，人像与插画表现好",
        image: { sizes: IMAGE_SIZES_SQUARE },
    },
    {
        id: "qwen-image-3.0",
        label: "Qwen Image 3.0",
        provider: "aliyun",
        capability: "image",
        description: "阿里通义万相 3.0，画质最高",
        image: { sizes: ALIYUN_IMAGE_SIZES },
    },
    {
        id: "qwen-image-3.0-pro",
        label: "Qwen Image 3.0 Pro",
        provider: "aliyun",
        capability: "image",
        description: "阿里通义万相 3.0 专业版",
        image: { sizes: ALIYUN_IMAGE_SIZES },
    },
    {
        id: "qwen-image-2.1-pro",
        label: "Qwen Image 2.1 Pro",
        provider: "aliyun",
        capability: "image",
        description: "阿里通义万相 2.1 Pro",
        image: { sizes: ALIYUN_IMAGE_SIZES },
    },
    {
        id: "cogview-3-flash",
        label: "CogView-3 Flash",
        provider: "zhipu",
        capability: "image",
        description: "智谱免费文生图",
        image: { sizes: IMAGE_SIZES_SQUARE },
        free: true,
    },
    {
        id: "cogview-4",
        label: "CogView-4",
        provider: "zhipu",
        capability: "image",
        description: "智谱高清文生图",
        image: { sizes: IMAGE_SIZES_SQUARE },
    },
];

export function getProvider(id: ProviderId): ProviderMeta {
    return PROVIDERS[id];
}

export function getModel(id: string): ModelMeta | undefined {
    return MODELS.find((m) => m.id === id);
}

export function listModels(capability: ModelMeta["capability"]): ModelMeta[] {
    return MODELS.filter((m) => m.capability === capability);
}

export function toPublicModel(m: ModelMeta) {
    return {
        id: m.id,
        label: m.label,
        provider: m.provider,
        providerName: PROVIDERS[m.provider].name,
        capability: m.capability,
        description: m.description ?? "",
        fast: m.fast ?? false,
        free: m.free ?? false,
        paid: m.paid ?? false,
        sizes: m.image?.sizes ?? [],
    };
}