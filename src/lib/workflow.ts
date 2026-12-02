import type { Framework } from "@/types/agent";

export type StepKey = "analyze" | "design" | "code";
export type StepStatus = "pending" | "running" | "done" | "edited" | "error";

export interface StepContext {
    prompt: string;
    framework: Framework;
    analyze?: string;
    design?: string;
}

export interface StepDef {
    key: StepKey;
    title: string;
    desc: string;
    system: string;
    buildPrompt: (ctx: StepContext) => string;
}

const FRAMEWORK_HINT: Record<Framework, string> = {
    "react-vite": "React 18 + Vite + TypeScript，样式用 Tailwind CSS",
    nextjs: "Next.js 15 App Router + TypeScript，样式用 Tailwind CSS",
    "vue-vite": "Vue 3 + Vite + TypeScript，样式用 Tailwind CSS",
};

export const STEPS: StepDef[] = [
    {
        key: "analyze",
        title: "需求分析",
        desc: "拆解功能点、数据结构与边界条件",
        system:
            "你是资深产品经理。请把用户需求拆解成清晰的功能清单。只输出分析结果，不要写代码。",
        buildPrompt: (ctx) =>
            `用户想做这样一个应用：\n"""\n${ctx.prompt}\n"""\n\n技术栈：${FRAMEWORK_HINT[ctx.framework]}\n\n请输出：\n1. 核心功能（按优先级列出，3-6 条）\n2. 需要的数据结构\n3. 关键交互流程\n4. 明确不做的内容\n\n用简洁的中文条目式输出，不要客套话，不要写代码。`,
    },
    {
        key: "design",
        title: "技术方案",
        desc: "确定文件结构、组件划分与状态管理",
        system:
            "你是资深前端架构师。基于需求分析给出落地技术方案。只输出方案，不要写完整代码。",
        buildPrompt: (ctx) =>
            `需求原文：\n"""\n${ctx.prompt}\n"""\n\n需求分析结论：\n"""\n${ctx.analyze || ""}\n"""\n\n技术栈：${FRAMEWORK_HINT[ctx.framework]}\n\n请输出：\n1. 文件结构（只列关键文件及职责）\n2. 组件划分与各自职责\n3. 状态管理方式\n4. 组件间数据流向\n5. 需要注意的技术风险\n\n用简洁的中文条目式输出，不要写完整代码。`,
    },
    {
        key: "code",
        title: "代码生成",
        desc: "按方案产出全部源码文件",
        system:
            "你是资深前端工程师。严格按照给定的需求与方案产出代码，不擅自改变方案。",
        buildPrompt: (ctx) =>
            `需求原文：\n"""\n${ctx.prompt}\n"""\n\n需求分析：\n"""\n${ctx.analyze || ""}\n"""\n\n技术方案：\n"""\n${ctx.design || ""}\n"""\n\n技术栈：${FRAMEWORK_HINT[ctx.framework]}\n\n请输出完整可运行的项目源码，每个文件用如下格式包裹：\n<file path="src/App.tsx">\n文件内容\n</file>\n\n要求：\n- 必须包含入口组件并 export default\n- 所有 import 的模块都要实际存在\n- 不输出 package.json、vite.config.ts、tsconfig.json、index.html 等脚手架文件\n- 不输出解释性文字，只输出文件块`,
    },
];

export const STEP_MAP = new Map(STEPS.map((s) => [s.key, s]));

export function nextStep(key: StepKey): StepKey | null {
    const idx = STEPS.findIndex((s) => s.key === key);
    if (idx < 0 || idx >= STEPS.length - 1) return null;
    return STEPS[idx + 1].key;
}

export function stepIndex(key: StepKey): number {
    return STEPS.findIndex((s) => s.key === key);
}

export function isStepKey(v: string): v is StepKey {
    return STEPS.some((s) => s.key === v);
}
