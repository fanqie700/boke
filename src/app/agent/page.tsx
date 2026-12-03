/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-12-02 15:13:43
 * @LastEditTime: 2026-12-03 17:23:39
 * @LastEditors: didan
 */
"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import Link from "next/link";
import { Bot, Lock, Sparkles } from "lucide-react";
import type { Framework, GeneratedFile } from "@/types/agent";
import { buildSandpackFiles, mergeFiles, getEntryFile } from "@/lib/sandpack";
import dynamic from "next/dynamic";

const SandpackViewer = dynamic(() => import("@/components/SandpackViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm text-ink-subtle">
      正在准备预览环境…
    </div>
  ),
});

type ChatMsg =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; fileCount?: number; warnings?: string[]; hasError?: boolean };

type RoundLog = { round: number; errors: number; warns: number };

const fileExt = (path: string) => {
  const m = path.match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toLowerCase() : "txt";
};

const copyText = async (text: string, okMsg: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMsg);
  } catch {
    toast.error("复制失败，请手动选择复制");
  }
};

const downloadBlob = (content: BlobPart, filename: string, mime: string) => {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const frameworks: { id: Framework; name: string }[] = [
  { id: "react-vite", name: "React + Tailwind" },
];

type PublicModel = {
  id: string;
  label: string;
  provider: string;
  providerName: string;
  capability: string;
  paid?: boolean;
};

const baseCodeModels: { id: string; name: string }[] = [
  { id: "glm-5.3-flashx", name: "GLM-5.3 FlashX（推荐）" },
  { id: "glm-5.3-flash", name: "GLM-5.3 Flash" },
  { id: "glm-4-flash", name: "GLM-4 Flash（基础）" },
];

const presets = [
  { icon: "🛒", title: "商品卡片页", text: "做一个电商商品列表页，包含搜索框、筛选栏、3列商品卡片网格，每张卡片有图片占位、标题、价格、加入购物车按钮，配色清新现代。" },
  { icon: "📝", title: "待办清单", text: "做一个 Todo 待办清单应用，支持添加任务、勾选完成、删除任务，顶部有统计已完成数量，界面简洁美观。" },
  { icon: "🌤️", title: "天气卡片", text: "做一个天气信息卡片，显示城市名、当前温度、天气图标(用emoji)、湿度风速等详情，下方有未来几天的简要预报，风格清新。" },
  { icon: "⏱️", title: "番茄钟", text: "做一个番茄钟计时器，支持开始/暂停/重置，25分钟倒计时，圆形进度条显示剩余时间，时间到有提示。" },
];

const initialFiles: GeneratedFile[] = [
  {
    path: "src/App.tsx",
    content: `export default function App() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center p-10">
        <div className="text-6xl mb-4">⚡</div>
        <h1 className="text-2xl font-bold text-ink">AI 代码生成器</h1>
        <p className="text-ink-muted mt-2">在左侧描述你想要的应用，我会实时生成并运行</p>
      </div>
    </div>
  );
}`,
  },
];

export default function AgentPage() {
  const { status } = useSession();
  const isAuthed = status === "authenticated";

  const [framework, setFramework] = useState<Framework>("react-vite");
  const [codeModel, setCodeModel] = useState("glm-5.3-flashx");
  const [extraCodeModels, setExtraCodeModels] = useState<{ id: string; name: string }[]>([]);

  const codeModels = [...baseCodeModels, ...extraCodeModels];

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        const code = (data.models || []).filter(
          (m: PublicModel) => m.provider !== "zhipu" && m.capability === "code"
        );
        setExtraCodeModels(
          code.map((m: PublicModel) => ({
            id: m.id,
            name: `${m.label}（${m.providerName}${m.paid ? "·计费" : ""}）`,
          }))
        );
      })
      .catch(() => {});
  }, []);
  const [files, setFiles] = useState<GeneratedFile[]>(initialFiles);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [mobilePane, setMobilePane] = useState<"preview" | "code">("preview");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const sandpackFiles = buildSandpackFiles(framework, files);
  const entryFile = getEntryFile(framework, files);
  const activeFile = hasGenerated
    ? Object.keys(sandpackFiles).find((p) => p === "/src/App.tsx") ?? entryFile
    : entryFile;

  const handleCopyAll = () => {
    if (!files.length) return;
    const text = files
      .map((f) => `// ==== ${f.path} ====\n${f.content}`)
      .join("\n\n");
    copyText(text, `已复制 ${files.length} 个文件`);
  };

  const handleDownloadSingle = (file: GeneratedFile) => {
    const name = file.path.split("/").filter(Boolean).pop() || `file.${fileExt(file.path)}`;
    downloadBlob(file.content, name, "text/plain;charset=utf-8");
  };

  const handleDownloadAll = () => {
    if (!files.length) return;
    const merged = files
      .map((f) => `/* ==================== ${f.path} ==================== */\n${f.content}`)
      .join("\n\n\n");
    downloadBlob(
      `项目文件汇总（共 ${files.length} 个文件，路径见文件头）\n\n${merged}`,
      `project-${Date.now()}.txt`,
      "text/plain;charset=utf-8"
    );
    toast.success("已下载项目源码");
  };

  const handleRegenerate = () => {
    if (loading) return;
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) {
      toast.error("还没有可重新生成的需求");
      return;
    }
    setInput(lastUser.content);
    toast.info("已填回需求，点击发送即可重新生成");
  };

  const handleSend = async () => {
    if (!isAuthed) {
      toast.error("代码生成需要登录后使用，请先登录");
      return;
    }
    const text = input.trim();
    if (!text) return;
    if (loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requirement: text,
          framework,
          model: codeModel,
          existingFiles: hasGenerated ? files : undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "生成失败");
        setMessages((prev) => [...prev, { role: "assistant", content: `❌ ${data.error || "生成失败，请重试"}` }]);
        return;
      }

      const newFiles: GeneratedFile[] = data.files;
      const merged = hasGenerated ? mergeFiles(files, newFiles) : newFiles;
      setFiles(merged);
      setHasGenerated(true);

      const rounds: RoundLog[] = data.rounds || [];
      const fixRounds = Math.max(0, rounds.length - 1);
      const warnings: string[] = data.warnings || [];
      const hasError = (data.issues || []).some((i: { level: string }) => i.level === "error");

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.notes || "已生成代码",
          fileCount: newFiles.length,
          warnings,
          hasError,
        },
      ]);

      if (hasError) {
        toast.warning("代码已生成，但仍有部分问题未能自动修复");
      } else if (fixRounds > 0) {
        toast.success(`代码已生成，自检修复 ${fixRounds} 轮`);
      } else {
        toast.success("代码已生成并运行");
      }
    } catch {
      toast.error("网络异常，请稍后重试");
      setMessages((prev) => [...prev, { role: "assistant", content: "❌ 网络异常，请重试" }]);
    } finally {
      setLoading(false);
    }
  };

  const handlePreset = (text: string) => {
    setInput(text);
  };

  return (
    <div className="h-full w-full flex flex-col md:flex-row overflow-hidden">
      {/* 左侧：对话区 */}
      <div className="w-full md:w-[380px] md:shrink-0 flex flex-col border-r border-line bg-surface-muted/40 flex-1 md:flex-none md:h-full min-h-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex flex-col gap-2">
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 text-base font-bold text-ink whitespace-nowrap">
              <Bot className="h-4 w-4 text-brand" />
              代码生成 Agent
            </h1>
            <p className="text-[11px] text-ink-subtle mt-0.5">描述需求，实时生成并预览</p>
          </div>
          <div className="flex flex-col gap-1">
            <select
              value={codeModel}
              onChange={(e) => setCodeModel(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink-secondary"
            >
              {codeModels.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <select
              value={framework}
              onChange={(e) => setFramework(e.target.value as Framework)}
              className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink-secondary"
            >
              {frameworks.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        </div>

        {!isAuthed && (
          <div className="m-3 flex items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" />需登录后使用</span>
            <Link href="/login" className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700">
              去登录
            </Link>
          </div>
        )}

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-xs text-ink-subtle px-1"><Sparkles className="h-3.5 w-3.5 text-brand" />试试这些需求</p>
              {presets.map((p) => (
                <button
                  key={p.title}
                  onClick={() => handlePreset(p.text)}
                  className="glow-card w-full text-left rounded-xl border border-line bg-surface px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg leading-none">{p.icon}</span>
                    <span className="text-sm font-medium text-ink">{p.title}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted line-clamp-2">{p.text}</p>
                </button>
              ))}
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-brand to-blue-600 px-3.5 py-2 text-sm text-white shadow-sm shadow-brand/20"
                    : "max-w-[85%] rounded-2xl rounded-bl-sm bg-surface border border-line px-3.5 py-2 text-sm text-ink"
                }
              >
                {m.content}
                {m.role === "assistant" && m.fileCount != null && (
                  <div className="mt-1 text-[11px] font-medium text-brand">✓ 生成/修改 {m.fileCount} 个文件</div>
                )}
                {m.role === "assistant" && m.warnings && m.warnings.length > 0 && !m.hasError && (
                  <div className="mt-1.5 space-y-1 border-t border-line pt-1.5">
                    {m.warnings.map((w, wi) => (
                      <div key={wi} className="text-[11px] text-amber-600 dark:text-amber-400">⚠ {w}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-surface border border-line px-3.5 py-2 text-sm text-ink-muted flex items-center gap-2">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line border-t-brand" />
                Agent 正在编写代码…
              </div>
            </div>
          )}
        </div>

        <div className="p-3 border-t border-line bg-surface/60">
          <div className="flex gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={hasGenerated ? "描述你想修改的地方，例如：把主色调改成绿色…" : "描述你要做的应用，例如：做一个待办清单…"}
              rows={2}
              className="flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand/60 focus:ring-2 focus:ring-brand/20 transition-all placeholder:text-ink-subtle"
            />
            <button
              onClick={handleSend}
              disabled={loading || !isAuthed || !input.trim()}
              className="btn-shine shrink-0 self-end rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:bg-surface-hover disabled:text-ink-subtle disabled:cursor-not-allowed shadow-md shadow-brand/20"
            >
              {loading ? "..." : "发送"}
            </button>
          </div>
        </div>
      </div>

      {/* 右侧：Sandpack 实时预览 */}
      <div className="shrink-0 min-h-0 h-[38dvh] max-h-[420px] md:flex-1 md:h-full md:max-h-none flex flex-col overflow-hidden border-t md:border-t-0 border-line">
        {hasGenerated && (
          <div className="flex items-center gap-2 px-3 py-2 border-b border-line glass overflow-x-auto shrink-0">
            <div className="md:hidden flex shrink-0 rounded-lg border border-line p-0.5">
              <button
                onClick={() => setMobilePane("preview")}
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium ${mobilePane === "preview" ? "bg-brand text-white shadow-sm shadow-brand/25" : "text-ink-muted hover:text-ink"}`}
              >
                预览
              </button>
              <button
                onClick={() => setMobilePane("code")}
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium ${mobilePane === "code" ? "bg-brand text-white shadow-sm shadow-brand/25" : "text-ink-muted hover:text-ink"}`}
              >
                代码
              </button>
            </div>
            <span className="text-[11px] font-medium text-ink-subtle whitespace-nowrap shrink-0">
              {files.length} 个文件
            </span>
            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              <button
                onClick={handleCopyAll}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-brand/40 hover:text-ink whitespace-nowrap transition-colors"
              >
                复制全部
              </button>
              <button
                onClick={handleDownloadAll}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-brand/40 hover:text-ink whitespace-nowrap transition-colors"
              >
                下载源码
              </button>
              <button
                onClick={() => files[0] && handleDownloadSingle(files[0])}
                disabled={!files.length}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-brand/40 hover:text-ink whitespace-nowrap transition-colors disabled:opacity-40"
              >
                下载主文件
              </button>
              <button
                onClick={handleRegenerate}
                disabled={loading}
                className="rounded-lg bg-brand px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm shadow-brand/25 hover:brightness-110 whitespace-nowrap disabled:opacity-40 transition-all"
              >
                重新生成
              </button>
            </div>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-hidden">
          {mounted ? (
          <SandpackViewer
            framework="react-ts"
            files={sandpackFiles}
            entryFile={entryFile}
            activeFile={activeFile}
            showFileExplorer
            mobilePane={mobilePane}
          />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-ink-subtle">
              正在准备预览环境…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}