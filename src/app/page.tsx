import Link from "next/link";
import {
  MessageSquare, Bot, Workflow, Palette, ArrowRight, Code2, Mail,
  Sparkles, GraduationCap, Briefcase, Cpu, Rocket,
} from "lucide-react";

const SKILLS = [
  "React", "Vue", "TypeScript", "Next.js", "Taro", "React Native",
  "Zustand", "Redux", "Recoil", "Node.js", "Prisma",
  "Tailwind CSS", "ECharts", "前端工程化", "AI 流式渲染",
];

const FEATURES = [
  { href: "/chat", icon: MessageSquare, title: "AI 实验室", desc: "多供应商大模型对话，流式输出与视觉理解", accent: "from-blue-500/25 to-cyan-500/10" },
  { href: "/agent", icon: Bot, title: "代码 Agent", desc: "一句话生成可运行的 React 应用，实时预览", accent: "from-violet-500/25 to-purple-500/10" },
  { href: "/workflow", icon: Workflow, title: "工作流编排", desc: "多节点串行协作，中间结果可编辑重跑", accent: "from-emerald-500/25 to-teal-500/10" },
  { href: "/image", icon: Palette, title: "AI 绘画", desc: "文生图创作与作品集管理", accent: "from-amber-500/25 to-orange-500/10" },
];

const PROJECTS = [
  {
    title: "京东商城售后服务体系 AFS",
    role: "上海微创软件 (驻场京东) · 前端开发工程师",
    time: "2025.11 - 至今",
    points: [
      ["Taro 多端重构：", "参与 Taro 4.x 页面重构，使用 TypeScript 全量类型化，基于 Zustand 完成 Store 分层与数据流对接，处理 H5 / 小程序 / 鸿蒙等端渲染差异。"],
      ["React Native 阶段：", "开发 40+ 路由页面，抽象 15+ Service 层；基于最短列优先算法开发瀑布流组件；通过「300ms 停留 + 50% 可见」实现商品卡片精准曝光埋点。"],
      ["AI 能力落地：", "开发流式 Markdown 渲染引擎（StreamMarkdownRenderer），支持 AI 诊断结果逐字流式输出与光标动效；实现 AI 智能排障弹窗与正则匹配高亮。"],
    ],
    tags: ["Taro 4.x", "React Native", "Zustand", "AI 流式渲染"],
  },
  {
    title: "U-Addwin 广告投放平台",
    role: "西安博博信云创 (驻场阿里) · 前端开发工程师",
    time: "2024.07 - 2025.11",
    points: [
      ["状态管理与表单持久化：", "针对 5 步复杂表单，基于 Recoil 设计原子状态，开发 useFormPersistence Hook 实现分场景持久化（LocalStorage / SessionStorage）。"],
      ["前端工程化：", "主导构建工具从 Webpack 迁移至 RSBuild，利用 ESBuild 提升热更新速度；集成 ESLint / Prettier / Husky 规范团队代码。"],
      ["组件封装：", "封装 CrowdFilter 人群圈选、MetricChart 指标图表组件，基于 ECharts 实现多维度数据可视化与交互钻取。"],
    ],
    tags: ["React 18", "Recoil", "RSBuild", "ECharts"],
  },
];

const TIMELINE = [
  ["上海微创软件（京东）", "前端开发工程师 · 2025.11 - 至今", true],
  ["西安博博信云创（阿里）", "前端开发工程师 · 2024.07 - 2025.11", false],
  ["北京优品酷卖科技", "前端开发工程师 · 2022.03 - 2024.07", false],
] as const;

function SectionTitle({ icon: Icon, children }: { icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-ink-subtle">
      <Icon className="h-3.5 w-3.5 text-brand" />
      {children}
    </h2>
  );
}

export default function Home() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="relative mx-auto max-w-5xl space-y-14 px-6 pb-32 pt-6 lg:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-bg opacity-70" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] aurora" />

        <section className="relative z-10 animate-fade-up space-y-6 pt-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand-soft/60 px-3.5 py-1.5 text-[13px] font-medium text-brand-soft-text backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand/70" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-brand" />
            </span>
            求职意向 · 北京 · 全栈工程师（偏前端）
          </div>

          <h1 className="text-[38px] font-extrabold leading-[1.1] tracking-tight text-ink lg:text-[58px]">
            你好，我是
            <br className="sm:hidden" />
            <span className="text-gradient"> 程一鸣</span>
          </h1>

          <p className="max-w-2xl text-[15px] leading-relaxed text-ink-secondary lg:text-base">
            <strong className="font-semibold text-ink">7 年以上</strong>中大型企业（京东、阿里生态、快消、医疗）前端开发经验，
            熟悉 PC / APP / 小程序多端系统开发，擅长性能优化与前端基建。
            近期深度探索 <strong className="font-semibold text-ink">大模型（LLM）全栈应用落地</strong>与 AI 流式渲染技术。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/chat" className="btn-shine group inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition-all hover:shadow-xl hover:shadow-brand/30 active:scale-[0.98]">
              <Sparkles className="h-4 w-4" />
              体验 AI Agent 应用
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <a href="https://github.com" target="_blank" className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface/70 px-5 py-3 text-sm font-medium text-ink-secondary backdrop-blur transition-all hover:border-brand/40 hover:text-ink active:scale-[0.98]">
              <Code2 className="h-4 w-4" />
              GitHub
            </a>
            <a href="mailto:13911123794@163.com" className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface/70 px-5 py-3 text-sm font-medium text-ink-secondary backdrop-blur transition-all hover:border-brand/40 hover:text-ink active:scale-[0.98]">
              <Mail className="h-4 w-4" />
              联系我
            </a>
          </div>
        </section>

        <section className="relative z-10 space-y-5">
          <SectionTitle icon={Cpu}>在线体验</SectionTitle>
          <div className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FEATURES.map(({ href, icon: Icon, title, desc, accent }) => (
              <Link key={href} href={href} className="glow-card group relative overflow-hidden rounded-2xl border border-line bg-surface p-5">
                <div className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br ${accent} opacity-70 blur-2xl`} />
                <div className="relative flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-muted text-brand transition-colors group-hover:border-brand/40 group-hover:bg-brand-soft">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h3 className="flex items-center gap-1.5 font-semibold text-ink">
                      {title}
                      <ArrowRight className="h-3.5 w-3.5 -translate-x-1 text-brand opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                    </h3>
                    <p className="text-[13px] leading-snug text-ink-muted">{desc}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="relative z-10 space-y-5">
          <SectionTitle icon={Sparkles}>技术栈</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {SKILLS.map((skill) => (
              <span key={skill} className="rounded-lg border border-line bg-surface-muted/60 px-3 py-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-brand">
                {skill}
              </span>
            ))}
          </div>
        </section>

        <section className="relative z-10 space-y-5">
          <SectionTitle icon={Rocket}>核心项目</SectionTitle>

          <article className="gradient-border glow-card overflow-hidden p-6">
            <div className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft/80 px-2.5 py-1 text-[11px] font-bold text-brand-soft-text backdrop-blur">
              <Sparkles className="h-3 w-3" />
              前沿探索
            </div>
            <div className="mb-3 flex flex-col gap-4 pr-24 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-ink lg:text-xl">全栈 AI 智能对话助手（Agent 平台）</h3>
                <p className="text-xs font-medium text-brand lg:text-sm">Next.js 全栈 BFF 架构 · 独立开发</p>
              </div>
              <Link href="/chat" className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg bg-brand px-4 py-2 text-xs font-bold text-white shadow-md shadow-brand/20 transition-all hover:brightness-110">
                在线体验
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <p className="mb-4 text-sm leading-relaxed text-ink-secondary">
              基于 Next.js App Router 与智谱 GLM 视觉模型构建。攻克了大模型流式输出（Stream）在浏览器端转发的截断乱码问题；
              通过 Prisma 实现多用户 / 访客级会话持久化隔离；结合 Auth.js 实现 GitHub OAuth 第三方登录；
              前端集成 Markdown 实时渲染与代码高亮，提供丝滑的打字机交互体验。
            </p>
            <div className="flex flex-wrap gap-2">
              {["Next.js 16", "ReadableStream", "Prisma ORM", "NextAuth", "多供应商接入"].map((t) => (
                <span key={t} className="rounded-md border border-line bg-surface/80 px-2.5 py-1 text-[11px] font-medium text-ink-muted">{t}</span>
              ))}
            </div>
          </article>

          {PROJECTS.map((p) => (
            <article key={p.title} className="glow-card rounded-2xl border border-line bg-surface p-6">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-ink">{p.title}</h3>
                  <p className="text-xs font-medium text-ink-muted">{p.role}</p>
                </div>
                <span className="shrink-0 rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-subtle">{p.time}</span>
              </div>
              <ul className="mb-4 space-y-2">
                {p.points.map(([label, body]) => (
                  <li key={label} className="flex gap-2 text-sm leading-relaxed text-ink-secondary">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />
                    <span>
                      <strong className="font-semibold text-ink">{label}</strong> {body}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                {p.tags.map((t) => (
                  <span key={t} className="rounded-md border border-line bg-surface-muted/60 px-2.5 py-1 text-[11px] font-medium text-ink-muted">{t}</span>
                ))}
              </div>
            </article>
          ))}
        </section>

        <section className="relative z-10 grid grid-cols-1 gap-10 md:grid-cols-2">
          <div className="space-y-5">
            <SectionTitle icon={Briefcase}>近期履历</SectionTitle>
            <div className="relative space-y-5 border-l border-line pl-5">
              {TIMELINE.map(([company, detail, active]) => (
                <div key={company} className="relative">
                  <div className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-bg ${active ? "bg-brand shadow-[0_0_10px_2px] shadow-brand/40" : "bg-ink-subtle"}`} />
                  <h4 className="text-sm font-semibold text-ink">{company}</h4>
                  <p className="mt-0.5 text-xs text-ink-muted">{detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <SectionTitle icon={GraduationCap}>教育经历</SectionTitle>
            <div className="glow-card rounded-2xl border border-line bg-surface-muted/50 p-6">
              <h4 className="text-base font-bold text-ink">广东开放大学</h4>
              <p className="mt-1 text-sm text-ink-secondary">计算机科学与技术 · 本科</p>
              <p className="mt-2 text-xs text-ink-subtle">2022.09 - 2025.01</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
