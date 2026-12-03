import type { Framework } from "@/types/agent";

export type StepStatus = "pending" | "running" | "done" | "edited" | "error";

export interface StepContext {
    input: string;
    prev: Record<string, string>;
    framework: Framework;
}

export interface StepDef {
    key: string;
    title: string;
    desc: string;
    system: string;
    temperature?: number;
    buildPrompt: (ctx: StepContext) => string;
}

export interface WorkflowTemplate {
    id: string;
    name: string;
    desc: string;
    icon: string;
    inputLabel: string;
    inputPlaceholder: string;
    supportsFramework: boolean;
    steps: StepDef[];
}

const FRAMEWORK_HINT: Record<Framework, string> = {
    "react-vite": "React 18 + Vite + TypeScript，样式用 Tailwind CSS",
    nextjs: "Next.js 15 App Router + TypeScript，样式用 Tailwind CSS",
    "vue-vite": "Vue 3 + Vite + TypeScript，样式用 Tailwind CSS",
};

const CODE_GEN: WorkflowTemplate = {
    id: "code-gen",
    name: "代码生成",
    desc: "从需求分析到可运行源码，三步产出完整项目",
    icon: "⚡",
    inputLabel: "你想做什么应用",
    inputPlaceholder: "例如：做一个待办清单，支持增删改和标记完成",
    supportsFramework: true,
    steps: [
        {
            key: "analyze",
            title: "需求分析",
            desc: "拆解功能点、数据结构与边界条件",
            system:
                "你是资深产品经理。请把用户需求拆解成清晰的功能清单。只输出分析结果，不要写代码。",
            buildPrompt: (ctx) =>
                `用户想做这样一个应用：\n"""\n${ctx.input}\n"""\n\n技术栈：${FRAMEWORK_HINT[ctx.framework]}\n\n请输出：\n1. 核心功能（按优先级列出，3-6 条）\n2. 需要的数据结构\n3. 关键交互流程\n4. 明确不做的内容\n\n用简洁的中文条目式输出，不要客套话，不要写代码。`,
        },
        {
            key: "design",
            title: "技术方案",
            desc: "确定文件结构、组件划分与状态管理",
            system:
                "你是资深前端架构师。基于需求分析给出落地技术方案。只输出方案，不要写完整代码。",
            buildPrompt: (ctx) =>
                `需求原文：\n"""\n${ctx.input}\n"""\n\n需求分析结论：\n"""\n${ctx.prev.analyze || ""}\n"""\n\n技术栈：${FRAMEWORK_HINT[ctx.framework]}\n\n请输出：\n1. 文件结构（只列关键文件及职责）\n2. 组件划分与各自职责\n3. 状态管理方式\n4. 组件间数据流向\n5. 需要注意的技术风险\n\n用简洁的中文条目式输出，不要写完整代码。`,
        },
        {
            key: "code",
            title: "代码生成",
            desc: "按方案产出全部源码文件",
            system:
                "你是资深前端工程师。严格按照给定的需求与方案产出代码，不擅自改变方案。",
            temperature: 0.3,
            buildPrompt: (ctx) =>
                `需求原文：\n"""\n${ctx.input}\n"""\n\n需求分析：\n"""\n${ctx.prev.analyze || ""}\n"""\n\n技术方案：\n"""\n${ctx.prev.design || ""}\n"""\n\n技术栈：${FRAMEWORK_HINT[ctx.framework]}\n\n请输出完整可运行的项目源码，每个文件用如下格式包裹：\n<file path="src/App.tsx">\n文件内容\n</file>\n\n要求：\n- 必须包含入口组件并 export default\n- 所有 import 的模块都要实际存在\n- 单个文件超过 150 行时拆分为多个文件\n- 不输出 package.json、vite.config.ts、tsconfig.json、index.html 等脚手架文件\n- 不输出解释性文字，只输出文件块`,
        },
    ],
};

const CODE_REVIEW: WorkflowTemplate = {
    id: "code-review",
    name: "代码审查",
    desc: "读懂代码、定位问题、给出改法和重构后的实现",
    icon: "🔍",
    inputLabel: "粘贴要审查的代码",
    inputPlaceholder:
        "把需要 review 的代码贴进来，可以在前面加一句你关心的问题，例如：这段为什么会有内存泄漏？",
    supportsFramework: false,
    steps: [
        {
            key: "understand",
            title: "代码理解",
            desc: "梳理职责、依赖与数据流，确认理解无误",
            system:
                "你是资深代码评审专家。请先准确读懂这段代码在做什么，不要急着评价好坏。",
            buildPrompt: (ctx) =>
                `待审查代码：\n"""\n${ctx.input}\n"""\n\n请输出：\n1. 这段代码的职责（一句话说清）\n2. 对外暴露的接口与依赖\n3. 关键数据流（数据从哪来、经过了哪些处理、到哪去）\n4. 疑似存在的隐患点（只列出位置和现象，先不展开）\n\n用简洁的中文条目式输出。如果代码里有你无法确定的地方，明确指出「不确定」而不是猜测。`,
        },
        {
            key: "diagnose",
            title: "问题诊断",
            desc: "按严重程度定位缺陷与风险",
            system:
                "你是严格的代码评审专家。只报告能在代码中找到依据的问题，禁止编造。",
            temperature: 0.4,
            buildPrompt: (ctx) =>
                `原始代码：\n"""\n${ctx.input}\n"""\n\n上一轮代码理解：\n"""\n${ctx.prev.understand || ""}\n"""\n\n请逐条列出问题，每条包含：\n- 严重程度（严重 / 中等 / 轻微）\n- 位置（具体的函数名或行内容片段）\n- 问题描述（为什么这是问题，会导致什么后果）\n- 依据（引用代码里的具体片段）\n\n重点检查：空值与边界、错误处理、并发与竞态、资源释放、重复代码、命名与可读性、安全隐患。\n\n只列出确实存在的问题。如果某类问题不存在，不要为了凑数硬写。`,
        },
        {
            key: "propose",
            title: "改进方案",
            desc: "针对每个问题给出可落地的修改思路",
            system:
                "你是资深技术负责人。请给出务实、可执行的改进建议，拒绝空泛的正确废话。",
            buildPrompt: (ctx) =>
                `原始代码：\n"""\n${ctx.input}\n"""\n\n问题诊断：\n"""\n${ctx.prev.diagnose || ""}\n"""\n\n请按以下顺序输出：\n1. 必须修改（对应严重问题，逐条给出具体怎么改）\n2. 建议修改（中等问题，给出方向即可）\n3. 可以不改（轻微问题，说明理由）\n4. 整体评价（这段代码的主要薄弱点是什么）\n\n每条建议都要具体到「改哪一行、改成什么」，不要说「建议优化一下」这种话。`,
        },
        {
            key: "refactor",
            title: "重构实现",
            desc: "输出修复后的完整代码",
            system:
                "你是资深工程师。请严格按改进方案输出重构后的完整代码。",
            temperature: 0.3,
            buildPrompt: (ctx) =>
                `原始代码：\n"""\n${ctx.input}\n"""\n\n问题诊断：\n"""\n${ctx.prev.diagnose || ""}\n"""\n\n改进方案：\n"""\n${ctx.prev.propose || ""}\n"""\n\n请输出修复后的完整代码，用如下格式包裹：\n<file path="文件名">\n完整文件内容\n</file>\n\n要求：\n- 保持原有的文件路径与模块边界，除非方案明确要求拆分\n- 完整输出，不要用「...省略」占位\n- 每个修复点对应方案里的建议，可在代码中用注释标注修复的是什么问题\n- 不要输出无关说明文字`,
        },
    ],
};

const ARTICLE: WorkflowTemplate = {
    id: "article",
    name: "技术写作",
    desc: "从选题到成稿，每一步都能修改后再继续",
    icon: "✍️",
    inputLabel: "你想写什么主题",
    inputPlaceholder: "例如：给前端新人讲讲 React 状态管理该怎么选",
    supportsFramework: false,
    steps: [
        {
            key: "topic",
            title: "选题分析",
            desc: "明确读者、核心观点与切入角度",
            system:
                "你是资深技术编辑。请帮作者把模糊的想法收敛成一个值得写的选题。",
            buildPrompt: (ctx) =>
                `作者的写作想法：\n"""\n${ctx.input}\n"""\n\n请输出：\n1. 目标读者（具体到经验和痛点）\n2. 一句话核心观点\n3. 读者读完能收获什么（2-3 条）\n4. 建议的切入角度（哪个反常识的点最能吸引人）\n5. 需要避免的写法（例如避免泛泛而谈）\n\n用简洁的中文输出，不要客套话。`,
        },
        {
            key: "outline",
            title: "文章大纲",
            desc: "搭出结构骨架，确定每节要讲什么",
            system:
                "你是资深技术编辑。请基于选题分析给出结构清晰的大纲。",
            buildPrompt: (ctx) =>
                `写作想法：\n"""\n${ctx.input}\n"""\n\n选题分析：\n"""\n${ctx.prev.topic || ""}\n"""\n\n请输出文章大纲：\n- 标题（给出 3 个候选，风格各不同）\n- 每个章节的标题、要讲的核心内容、预计篇幅\n- 章节之间的逻辑衔接（为什么从这节到那节）\n- 需要配的例子或代码片段位置\n\n用简洁的中文条目式输出。`,
        },
        {
            key: "draft",
            title: "正文初稿",
            desc: "按大纲写出完整正文",
            system:
                "你是擅长技术写作的资深工程师。请按大纲写出完整、有信息量的正文。",
            buildPrompt: (ctx) =>
                `写作想法：\n"""\n${ctx.input}\n"""\n\n选题分析：\n"""\n${ctx.prev.topic || ""}\n"""\n\n文章大纲：\n"""\n${ctx.prev.outline || ""}\n"""\n\n请写出完整正文：\n- 严格遵守大纲的章节结构\n- 每个观点都要有具体例子或代码，不要空泛\n- 语言直接，少用「众所周知」「显而易见」这类填充词\n- 需要代码示例的地方用代码块给出\n- 输出 Markdown 格式的完整文章，从标题开始`,
        },
        {
            key: "polish",
            title: "标题与摘要",
            desc: "提炼标题、摘要与发布文案",
            system: "你是资深编辑。请为文章提炼标题、摘要和发布信息。",
            buildPrompt: (ctx) =>
                `正文：\n"""\n${ctx.prev.draft || ""}\n"""\n\n请输出：\n1. 推荐标题（3 个，附各自适用场景）\n2. 文章摘要（150 字以内，要有信息密度，不要「本文介绍了」这种开头）\n3. 关键要点（3-4 条，供读者快速扫读）\n4. 适合发布的话题标签\n\n用 Markdown 格式输出。`,
        },
    ],
};

const PRD: WorkflowTemplate = {
    id: "prd",
    name: "需求评审",
    desc: "把一句话需求拆成可验收的产品方案",
    icon: "📋",
    inputLabel: "描述你的产品想法",
    inputPlaceholder: "例如：给公司内部做一个会议室预定系统",
    supportsFramework: false,
    steps: [
        {
            key: "clarify",
            title: "需求澄清",
            desc: "识别隐含前提与关键决策点",
            system:
                "你是资深产品经理。请找出需求里的模糊之处和隐藏假设，不要直接开始设计方案。",
            buildPrompt: (ctx) =>
                `需求描述：\n"""\n${ctx.input}\n"""\n\n请输出：\n1. 这个需求背后真正要解决的问题\n2. 关键假设（哪些前提如果错了，方案就要推翻）\n3. 需要澄清的问题（最多 5 个，按重要性排序）\n4. 关键决策点（必须在方案里拉平的分歧）\n\n用简洁的中文条目式输出。`,
        },
        {
            key: "story",
            title: "用户故事",
            desc: "梳理角色、场景与主流程",
            system: "你是资深产品经理。请基于需求澄清输出用户故事。",
            buildPrompt: (ctx) =>
                `需求描述：\n"""\n${ctx.input}\n"""\n\n需求澄清：\n"""\n${ctx.prev.clarify || ""}\n"""\n\n请输出：\n1. 用户角色（有哪些角色，各自诉求）\n2. 核心用户故事（用「作为...我希望...以便...」格式，按优先级排列）\n3. 主流程（用户从进入到完成核心任务的完整路径）\n4. 边界场景（异常和边缘情况）\n\n用简洁的中文条目式输出。`,
        },
        {
            key: "acceptance",
            title: "验收标准",
            desc: "写清每个功能怎样才算做完",
            system: "你是严谨的产品经理。请为每个用户故事给出可验证的验收标准。",
            buildPrompt: (ctx) =>
                `需求描述：\n"""\n${ctx.input}\n"""\n\n用户故事：\n"""\n${ctx.prev.story || ""}\n"""\n\n请输出：\n1. 按用户故事逐条给出验收标准（用「给定...当...那么...」格式，可测试可验证）\n2. 优先级分级（P0 必须上线 / P1 应该做 / P2 可以做）\n3. 本期明确不做的范围\n4. 上线后需要观察的指标\n\n用简洁的中文条目式输出。`,
        },
    ],
};

export const TEMPLATES: WorkflowTemplate[] = [CODE_GEN, CODE_REVIEW, ARTICLE, PRD];

export const TEMPLATE_MAP = new Map(TEMPLATES.map((t) => [t.id, t]));

export const DEFAULT_TEMPLATE_ID = CODE_GEN.id;

export function getTemplate(id: string | null | undefined): WorkflowTemplate {
    return TEMPLATE_MAP.get(id || "") || CODE_GEN;
}

export function isTemplateId(v: string): boolean {
    return TEMPLATE_MAP.has(v);
}

export function findStep(template: WorkflowTemplate, key: string): StepDef | undefined {
    return template.steps.find((s) => s.key === key);
}

export function stepIndexOf(template: WorkflowTemplate, key: string): number {
    return template.steps.findIndex((s) => s.key === key);
}

export function prevSteps(template: WorkflowTemplate, key: string): StepDef[] {
    const idx = stepIndexOf(template, key);
    if (idx <= 0) return [];
    return template.steps.slice(0, idx);
}
