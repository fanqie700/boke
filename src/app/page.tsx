import Link from "next/link";
import { useSession } from "next-auth/react";

export default function Home() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto p-8 lg:p-12 space-y-20 pb-24">
        {/* 1. Hero 个人简介区 */}
        <section className="flex flex-col md:flex-row items-start md:items-center justify-between gap-10">
          <div className="space-y-5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm font-medium">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
              求职意向：北京 · 全栈工程师（偏前端）
            </div>
            
            <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-gray-900">
              你好，我是 <span className="bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent">程一鸣</span>
            </h1>
            
            <p className="text-lg text-gray-600 leading-relaxed">
              拥有 <strong>7 年以上</strong>中大型企业（京东、阿里生态、快消、医疗）前端开发经验。
              熟悉 PC / APP / 小程序多端系统开发，擅长性能优化与前端基建。
              近期深度探索 <strong>大模型（LLM）全栈应用落地</strong>与 AI 流式渲染技术。
            </p>
            
            <div className="flex flex-wrap gap-4 pt-4">
              <Link 
                href="/chat" 
                className="px-6 py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200"
              >
                体验 AI Agent 应用 →
              </Link>
              <a 
                href="https://github.com" // TODO: 换成你的 GitHub 主页
                target="_blank" 
                className="px-6 py-3 border border-gray-200 rounded-xl font-medium hover:bg-gray-50 transition-colors text-gray-700"
              >
                GitHub
              </a>
              <a 
                href="mailto:13911123794@163.com" 
                className="px-6 py-3 border border-gray-200 rounded-xl font-medium hover:bg-gray-50 transition-colors text-gray-700"
              >
                联系我
              </a>
            </div>
          </div>
        </section>

        {/* 2. 技术栈 */}
        <section className="space-y-6">
          <h2 className="text-2xl font-bold border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>🛠️</span> 技术栈
          </h2>
          <div className="flex flex-wrap gap-3">
            {[
              "React", "Vue", "TypeScript", "Next.js", "Taro", "React Native", 
              "Zustand", "Redux", "Recoil", "Node.js", "Prisma", 
              "Tailwind CSS", "ECharts", "前端工程化", "AI 流式渲染"
            ].map((skill) => (
              <span key={skill} className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:border-blue-300 transition-colors cursor-default">
                {skill}
              </span>
            ))}
          </div>
        </section>

        {/* 3. 核心项目经历 */}
        <section className="space-y-8">
          <h2 className="text-2xl font-bold border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>🚀</span> 核心项目
          </h2>
          
          {/* 个人全栈项目 (重点展示) */}
          <div className="group p-6 rounded-2xl border border-blue-100 bg-blue-50/30 hover:bg-blue-50/60 transition-colors relative">
            <div className="absolute top-0 right-0 bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-bl-xl rounded-tr-xl">
              前沿探索
            </div>
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">全栈 AI 智能对话助手 (Agent 平台)</h3>
                <p className="text-blue-600 text-sm font-medium mt-1">Next.js 15 全栈 BFF 架构 / 独立开发</p>
              </div>
              <Link href="/chat" className="hidden sm:block px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 shadow-sm">
                在线体验
              </Link>
            </div>
            <p className="text-gray-600 mb-4 text-sm leading-relaxed">
              基于 Next.js 15 (App Router) 与智谱 GLM 视觉模型构建。攻克了大模型流式输出（Stream）在浏览器端转发的截断乱码问题；通过 Prisma + SQLite 实现了多用户/访客级会话持久化隔离；结合 Auth.js 实现了基于 GitHub OAuth 的第三方登录；前端集成 Markdown 实时渲染与代码高亮，提供丝滑的打字机交互体验。
            </p>
            <div className="flex flex-wrap gap-2 text-xs text-gray-500 font-medium">
              <span className="px-2 py-1 bg-white border rounded shadow-sm whitespace-nowrap">Next.js 15</span>
              <span className="px-2 py-1 bg-white border rounded shadow-sm whitespace-nowrap">ReadableStream</span>
              <span className="px-2 py-1 bg-white border rounded shadow-sm whitespace-nowrap">Prisma ORM</span>
              <span className="px-2 py-1 bg-white border rounded shadow-sm whitespace-nowrap">NextAuth</span>
            </div>
          </div>

          {/* 京东项目 */}
          <div className="p-6 rounded-2xl border border-gray-100 bg-white shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">京东商城售后服务体系 AFS</h3>
                <p className="text-gray-500 text-sm font-medium mt-1">上海微创软件 (驻场京东) / 前端开发工程师</p>
              </div>
              <span className="text-sm text-gray-400">2025.11 - 至今</span>
            </div>
            <ul className="text-gray-600 mb-4 text-sm leading-relaxed list-disc pl-5 space-y-2">
              <li><strong>Taro 多端重构：</strong> 参与 Taro 4.x 页面重构，使用 TypeScript 全量类型化，基于 Zustand 完成 Store 分层与数据流对接，处理 H5/小程序/鸿蒙等端渲染差异。</li>
              <li><strong>React Native 阶段：</strong> 开发 40+ 路由页面，抽象 15+ Service 层；基于最短列优先算法开发瀑布流组件；通过“300ms 停留 + 50% 可见”实现商品卡片精准曝光埋点。</li>
              <li><strong>AI 能力落地：</strong> 开发流式 Markdown 渲染引擎（StreamMarkdownRenderer），支持 AI 诊断结果逐字流式输出与光标动效；实现 AI 智能排障弹窗与正则匹配高亮。</li>
            </ul>
            <div className="flex flex-wrap gap-2 text-xs text-gray-500">
              <span className="px-2 py-1 bg-gray-100 rounded">Taro 4.x</span>
              <span className="px-2 py-1 bg-gray-100 rounded">React Native</span>
              <span className="px-2 py-1 bg-gray-100 rounded">Zustand</span>
              <span className="px-2 py-1 bg-gray-100 rounded">AI 流式渲染</span>
            </div>
          </div>

          {/* 阿里项目 */}
          <div className="p-6 rounded-2xl border border-gray-100 bg-white shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">U-Addwin 广告投放平台</h3>
                <p className="text-gray-500 text-sm font-medium mt-1">西安博博信云创 (驻场阿里) / 前端开发工程师</p>
              </div>
              <span className="text-sm text-gray-400">2024.07 - 2025.11</span>
            </div>
            <ul className="text-gray-600 mb-4 text-sm leading-relaxed list-disc pl-5 space-y-2">
              <li><strong>状态管理与表单持久化：</strong> 针对 5 步复杂表单，基于 Recoil 设计原子状态，开发 useFormPersistence Hook 实现分场景持久化（LocalStorage/SessionStorage）。</li>
              <li><strong>前端工程化：</strong> 主导构建工具从 Webpack 迁移至 RSBuild，利用 ESbuild 提升热更新速度；集成 ESLint/Prettier/Husky 规范团队代码。</li>
              <li><strong>组件封装：</strong> 封装 CrowdFilter 人群圈选、MetricChart 指标图表组件，基于 ECharts 实现多维度数据可视化与交互钻取。</li>
            </ul>
            <div className="flex flex-wrap gap-2 text-xs text-gray-500">
              <span className="px-2 py-1 bg-gray-100 rounded">React 18</span>
              <span className="px-2 py-1 bg-gray-100 rounded">Recoil</span>
              <span className="px-2 py-1 bg-gray-100 rounded">RSBuild</span>
              <span className="px-2 py-1 bg-gray-100 rounded">ECharts</span>
            </div>
          </div>
        </section>

        {/* 4. 工作与教育经历 (简略版) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div className="space-y-6">
            <h2 className="text-2xl font-bold border-b border-gray-100 pb-2 flex items-center gap-2">
              <span>💼</span> 近期履历
            </h2>
            <div className="space-y-6 border-l-2 border-gray-100 pl-4 ml-2">
              <div className="relative">
                <div className="absolute -left-[21px] top-1.5 w-3 h-3 bg-blue-500 rounded-full border-2 border-white"></div>
                <h4 className="font-bold text-gray-800">上海微创软件（京东）</h4>
                <p className="text-sm text-gray-500">前端开发工程师 | 2025.11 - 至今</p>
              </div>
              <div className="relative">
                <div className="absolute -left-[21px] top-1.5 w-3 h-3 bg-gray-300 rounded-full border-2 border-white"></div>
                <h4 className="font-bold text-gray-800">西安博博信云创（阿里）</h4>
                <p className="text-sm text-gray-500">前端开发工程师 | 2024.07 - 2025.11</p>
              </div>
              <div className="relative">
                <div className="absolute -left-[21px] top-1.5 w-3 h-3 bg-gray-300 rounded-full border-2 border-white"></div>
                <h4 className="font-bold text-gray-800">北京优品酷卖科技</h4>
                <p className="text-sm text-gray-500">前端开发工程师 | 2022.03 - 2024.07</p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <h2 className="text-2xl font-bold border-b border-gray-100 pb-2 flex items-center gap-2">
              <span>🎓</span> 教育经历
            </h2>
            <div className="bg-gray-50 p-6 rounded-2xl border border-gray-100">
              <h4 className="font-bold text-gray-800 text-lg">广东开放大学</h4>
              <p className="text-gray-600 mt-1">计算机科学与技术 · 本科</p>
              <p className="text-sm text-gray-400 mt-2">2022.09 - 2025.01</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}