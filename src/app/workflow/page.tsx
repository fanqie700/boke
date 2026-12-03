"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useCachedData } from "@/lib/use-cached-fetch";
import { TEMPLATES, getTemplate, type WorkflowTemplate } from "@/lib/workflow";
import { buildSandpackFiles, getEntryFile, isAppEntry, parseGeneratedFiles } from "@/lib/sandpack";
import type { Framework } from "@/types/agent";
import { Workflow, Eye } from "lucide-react";
import dynamic from "next/dynamic";

const SandpackViewer = dynamic(() => import("@/components/SandpackViewer"), {
    ssr: false,
    loading: () => (
        <div className="flex h-full items-center justify-center text-sm text-ink-subtle">
            正在准备预览环境…
        </div>
    ),
});

interface StepRow {
    id: string;
    key: string;
    order: number;
    title: string;
    status: string;
    output: string;
    error: string | null;
    userEdited: boolean;
}

interface RunRow {
    id: string;
    title: string;
    prompt: string;
    template: string;
    framework: string;
    model: string;
    status: string;
    createdAt: string;
    steps: StepRow[];
}

const STATUS_STYLE: Record<string, string> = {
    pending: "bg-line",
    running: "bg-blue-500 animate-pulse",
    done: "bg-green-500",
    edited: "bg-amber-500",
    error: "bg-red-500",
};

const STATUS_TEXT: Record<string, string> = {
    pending: "等待",
    running: "执行中",
    done: "完成",
    edited: "已修改",
    error: "失败",
};

function getClientId() {
    if (typeof window === "undefined") return null;
    let id = localStorage.getItem("ai_client_id");
    if (!id) {
        id = "guest_" + Math.random().toString(36).substring(2, 15);
        localStorage.setItem("ai_client_id", id);
    }
    return id;
}

export default function WorkflowPage() {
    const [prompt, setPrompt] = useState("");
    const [framework, setFramework] = useState("react-vite");
    const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
    const tpl: WorkflowTemplate = getTemplate(templateId);
    const [runs, setRuns] = useState<RunRow[]>([]);
    const [activeRun, setActiveRun] = useState<RunRow | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingStep, setLoadingStep] = useState<string | null>(null);
    const [editing, setEditing] = useState<string | null>(null);
    const [editText, setEditText] = useState("");
    const [message, setMessage] = useState<{ type: "error" | "info"; text: string } | null>(null);
    const [mounted] = useState(() => typeof window !== "undefined");
    const [pane, setPane] = useState<"preview" | "code">("preview");
    const abortRef = useRef(false);

    const loadRuns = useCallback(async () => {
        const clientId = getClientId();
        const url = clientId ? `/api/workflow?clientId=${clientId}` : "/api/workflow";
        try {
            const res = await fetch(url);
            if (!res.ok) return;
            const data = await res.json();
            setRuns(data.runs || []);
        } catch {
            // 忽略列表加载失败
        }
    }, []);

    const clientIdForHistory = typeof window !== "undefined" ? getClientId() : null;
    const historyUrl = clientIdForHistory
        ? `/api/workflow?clientId=${clientIdForHistory}`
        : "/api/workflow";
    const { data: historyData } = useCachedData<{ runs: WorkflowRun[] }>(
        clientIdForHistory ? `workflow:${clientIdForHistory}` : null,
        historyUrl
    );

    useEffect(() => {
        if (historyData?.runs) setRuns(historyData.runs);
    }, [historyData]);

    const startWorkflow = async () => {
        const p = prompt.trim();
        if (!p) {
            setMessage({ type: "error", text: `请先填写「${tpl.inputLabel}」` });
            return;
        }
        setLoading(true);
        setMessage(null);
        setActiveRun(null);
        abortRef.current = false;

        try {
            const clientId = getClientId();
            const res = await fetch("/api/workflow/run", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ prompt: p, template: templateId, framework, clientId }),
            });
            const data = await res.json();
            if (!res.ok) {
                setMessage({ type: "error", text: data.error || "启动失败" });
                return;
            }
            setActiveRun(data.run);
            await loadRuns();
        } catch {
            setMessage({ type: "error", text: "网络异常，请稍后重试" });
        } finally {
            setLoading(false);
        }
    };

    const runStep = async (key: string) => {
        if (!activeRun) return;
        setLoadingStep(key);
        setMessage(null);

        const optimistic: RunRow = {
            ...activeRun,
            steps: activeRun.steps.map((s) =>
                s.key === key ? { ...s, status: "running", error: null } : s
            ),
        };
        setActiveRun(optimistic);

        try {
            const clientId = getClientId();
            const res = await fetch("/api/workflow/run", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ runId: activeRun.id, step: key, clientId }),
            });
            const data = await res.json();
            if (!res.ok) {
                setMessage({ type: "error", text: data.error || "步骤执行失败" });
                const refreshed = await refetchRun(activeRun.id);
                if (refreshed) setActiveRun(refreshed);
                return;
            }
            setActiveRun(data.run);
            await loadRuns();
        } catch {
            setMessage({ type: "error", text: "网络异常，请稍后重试" });
            const refreshed = await refetchRun(activeRun.id);
            if (refreshed) setActiveRun(refreshed);
        } finally {
            setLoadingStep(null);
        }
    };

    const refetchRun = async (id: string): Promise<RunRow | null> => {
        try {
            const clientId = getClientId();
            const url = `/api/workflow/run/${id}${clientId ? `?clientId=${clientId}` : ""}`;
            const res = await fetch(url);
            if (!res.ok) return null;
            const data = await res.json();
            return data.run;
        } catch {
            return null;
        }
    };

    const saveEdit = async (key: string) => {
        if (!activeRun) return;
        setLoadingStep(key);
        try {
            const clientId = getClientId();
            const res = await fetch("/api/workflow/run", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ runId: activeRun.id, step: key, clientId, editedOutput: editText }),
            });
            const data = await res.json();
            if (!res.ok) {
                setMessage({ type: "error", text: data.error || "保存失败" });
                return;
            }
            setActiveRun(data.run);
            setEditing(null);
            await loadRuns();
        } catch {
            setMessage({ type: "error", text: "网络异常，请稍后重试" });
        } finally {
            setLoadingStep(null);
        }
    };

    const selectRun = async (run: RunRow) => {
        const full = await refetchRun(run.id);
        setActiveRun(full || run);
        setMessage(null);
    };

    const resetAll = () => {
        setActiveRun(null);
        setPrompt("");
        setMessage(null);
        setEditing(null);
    };

    const stepOf = (key: string) => activeRun?.steps.find((s) => s.key === key);
    const canRun = (idx: number) => {
        if (!activeRun) return false;
        if (idx === 0) return true;
        const prev = activeRun.steps.find((s) => s.order === idx - 1);
        return !!prev && (prev.status === "done" || prev.status === "edited");
    };

    const allFinished =
        activeRun &&
        activeRun.steps.every((s) => s.status === "done" || s.status === "edited");

    const fileStep = activeRun?.steps
        .slice()
        .reverse()
        .find((s) => s.output.includes("<file path="));

    const supportsPreview =
        !!activeRun &&
        (activeRun.template === "code-gen" || activeRun.template === "code-review") &&
        activeRun.framework === "react-vite";

    const generatedFiles =
        fileStep && supportsPreview ? parseGeneratedFiles(fileStep.output) : [];
    const fw = (activeRun?.framework || "react-vite") as Framework;
    const sandpackFiles = generatedFiles.length > 0 ? buildSandpackFiles(fw, generatedFiles) : null;
    const entryFile = generatedFiles.length > 0 ? getEntryFile(fw, generatedFiles) : undefined;
    const activeFile =
        generatedFiles.find((f) => isAppEntry(f.path))?.path.replace(/^\.\//, "") ||
        Object.keys(sandpackFiles || {})[0];

    return (
        <div className="h-full w-full min-h-0 overflow-y-auto overscroll-contain">
            <div className="mx-auto max-w-4xl px-4 py-6 md:px-6 md:py-8">
                <header className="relative mb-6 animate-fade-up">
                    <div className="page-aurora" />
                    <h1 className="relative flex items-center gap-2 text-xl font-bold text-ink whitespace-nowrap">
                        <Workflow className="h-5 w-5 text-brand" />
                        工作流编排
                    </h1>
                    <p className="relative mt-1 text-sm text-ink-muted">
                        分步生成：需求分析 → 技术方案 → 代码，每步结果可查看、可修改、可重跑
                    </p>
                </header>

                {message && (
                    <div
                        className={`mb-4 rounded-lg px-4 py-3 text-sm ${
                            message.type === "error"
                                ? "border border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-300"
                                : "border border-brand/25 bg-brand-soft text-brand-soft-text"
                        }`}
                    >
                        {message.text}
                    </div>
                )}

                {!activeRun && (
                    <div className="glow-card rounded-2xl border border-line bg-surface p-4 md:p-5">
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-sm font-medium text-ink-secondary">
                                选择工作流
                            </span>
                            <span className="text-xs text-ink-subtle">
                                {tpl.steps.length} 个步骤
                            </span>
                        </div>
                        <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {TEMPLATES.map((t) => {
                                const on = t.id === templateId;
                                return (
                                    <button
                                        key={t.id}
                                        onClick={() => {
                                            setTemplateId(t.id);
                                            setMessage(null);
                                        }}
                                        className={`rounded-xl border p-3 text-left transition-all ${
                                            on
                                                ? "border-brand/60 bg-brand-soft shadow-md shadow-brand/10"
                                                : "border-line bg-surface hover:border-brand/40"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-base">{t.icon}</span>
                                            <span
                                                className={`text-sm font-semibold ${
                                                    on
                                                        ? "text-brand-soft-text"
                                                        : "text-ink"
                                                }`}
                                            >
                                                {t.name}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                            {t.desc}
                                        </p>
                                        <p className="mt-2 text-[11px] text-ink-subtle">
                                            {t.steps.map((x) => x.title).join(" → ")}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>

                        <label className="mb-2 block text-sm font-medium text-ink-secondary">
                            {tpl.inputLabel}
                        </label>
                        <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder={tpl.inputPlaceholder}
                            rows={5}
                            maxLength={20000}
                            className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 font-mono text-sm text-ink outline-none transition-all focus:border-brand/60 focus:ring-2 focus:ring-brand/20 placeholder:text-ink-subtle"
                        />
                        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            {tpl.supportsFramework ? (
                                <select
                                    value={framework}
                                    onChange={(e) => setFramework(e.target.value)}
                                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink sm:w-auto"
                                >
                                    <option value="react-vite">React + Vite</option>
                                    <option value="nextjs">Next.js</option>
                                    <option value="vue-vite">Vue + Vite</option>
                                </select>
                            ) : (
                                <span className="text-xs text-ink-subtle">
                                    该工作流不需要选择技术栈
                                </span>
                            )}
                            <button
                                onClick={startWorkflow}
                                disabled={loading || !prompt.trim()}
                                className="btn-shine w-full rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-ink-subtle disabled:shadow-none sm:w-auto"
                            >
                                {loading ? "启动中…" : "开始工作流"}
                            </button>
                        </div>
                    </div>
                )}

                {activeRun && (
                    <div className="mb-5 rounded-xl border border-line bg-surface p-3 text-sm glow-card">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="truncate font-medium text-ink">{activeRun.title}</p>
                                <p className="mt-1 text-xs text-ink-muted">
                                    {activeRun.framework} · {activeRun.model}
                                </p>
                            </div>
                            <button
                                onClick={resetAll}
                                className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1 text-xs text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                            >
                                新建
                            </button>
                        </div>
                    </div>
                )}

                {(activeRun || loading) && (
                    <div className="space-y-3">
                        {(activeRun ? getTemplate(activeRun.template) : tpl).steps.map((def, idx) => {
                            const row = stepOf(def.key);
                            const status = row?.status || "pending";
                            const isEditing = editing === def.key;
                            const busy = loadingStep === def.key;
                            const runnable = canRun(idx) && status !== "running";

                            return (
                                <div
                                    key={def.key}
                                    className={`rounded-xl border bg-surface p-4 md:p-5 transition-all ${
                                        status === "error"
                                            ? "border-red-500/40"
                                            : status === "running"
                                              ? "border-brand/60 shadow-lg shadow-brand/15"
                                              : "border-line"
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-hover text-xs font-bold text-ink-secondary">
                                            {idx + 1}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-sm font-semibold text-ink">
                                                    {def.title}
                                                </h3>
                                                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                                                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[status]}`} />
                                                    {STATUS_TEXT[status]}
                                                </span>
                                                {row?.userEdited && (
                                                    <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                                        已手动修改
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mt-1 text-xs text-ink-muted">{def.desc}</p>
                                        </div>
                                        {row && status !== "pending" && !isEditing && (
                                            <button
                                                onClick={() => {
                                                    setEditing(def.key);
                                                    setEditText(row.output);
                                                }}
                                                className="shrink-0 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                                            >
                                                编辑
                                            </button>
                                        )}
                                    </div>

                                    {row?.error && (
                                        <div className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                                            {row.error}
                                        </div>
                                    )}

                                    {isEditing ? (
                                        <div className="mt-3">
                                            <textarea
                                                value={editText}
                                                onChange={(e) => setEditText(e.target.value)}
                                                rows={10}
                                                className="w-full resize-y rounded-xl border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink outline-none transition-all focus:border-brand/60 focus:ring-2 focus:ring-brand/20"
                                            />
                                            <div className="mt-2 flex gap-2">
                                                <button
                                                    onClick={() => saveEdit(def.key)}
                                                    disabled={busy}
                                                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-brand/20 hover:brightness-110 disabled:opacity-50"
                                                >
                                                    {busy ? "保存中…" : "保存修改"}
                                                </button>
                                                <button
                                                    onClick={() => setEditing(null)}
                                                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:text-ink"
                                                >
                                                    取消
                                                </button>
                                            </div>
                                        </div>
                                    ) : row?.output ? (
                                        <div className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-line bg-surface-muted p-3">
                                            <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink-secondary">
                                                {row.output}
                                            </pre>
                                        </div>
                                    ) : null}

                                    {!isEditing && (
                                        <div className="mt-3 flex items-center gap-2">
                                            {status === "pending" || status === "error" ? (
                                                <button
                                                    onClick={() => runStep(def.key)}
                                                    disabled={!runnable || busy}
                                                    className="rounded-lg bg-brand px-4 py-1.5 text-xs font-semibold text-white shadow-sm shadow-brand/20 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-ink-subtle disabled:shadow-none"
                                                >
                                                    {busy
                                                        ? "执行中…"
                                                        : status === "error"
                                                          ? "重试本步"
                                                          : `执行「${def.title}」`}
                                                </button>
                                            ) : null}
                                            {(status === "done" || status === "edited") && (
                                                <button
                                                    onClick={() => runStep(def.key)}
                                                    disabled={busy}
                                                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
                                                >
                                                    重新执行
                                                </button>
                                            )}
                                            {!runnable && status === "pending" && (
                                                <span className="text-xs text-ink-subtle">
                                                    需先完成上一步
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}

                {sandpackFiles && (
                    <section className="relative mt-6 gradient-border glow-card rounded-2xl p-4 md:p-5">
                        <span className="pointer-events-none absolute -inset-px rounded-2xl bg-gradient-to-br from-brand/10 via-transparent to-cyan-500/10 blur-sm" />
                        <div className="relative mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                                <Eye className="h-4 w-4 text-brand" />
                                产物预览
                                <span className="ml-2 text-xs font-normal text-ink-muted">
                                    {generatedFiles.length} 个文件
                                </span>
                            </h2>
                            <div className="flex rounded-lg border border-line bg-surface p-0.5">
                                <button
                                    onClick={() => setPane("preview")}
                                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                                        pane === "preview"
                                            ? "bg-brand text-white shadow-sm shadow-brand/25"
                                            : "text-ink-muted hover:text-ink"
                                    }`}
                                >
                                    预览
                                </button>
                                <button
                                    onClick={() => setPane("code")}
                                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                                        pane === "code"
                                            ? "bg-brand text-white shadow-sm shadow-brand/25"
                                            : "text-ink-muted hover:text-ink"
                                    }`}
                                >
                                    源码
                                </button>
                            </div>
                        </div>
                        <div className="relative h-[520px] overflow-hidden rounded-xl border border-line bg-surface shadow-inner">
                            {mounted ? (
                                <SandpackViewer
                                    framework="react-ts"
                                    files={sandpackFiles}
                                    entryFile={entryFile}
                                    activeFile={activeFile}
                                    pane={pane}
                                />
                            ) : (
                                <div className="flex h-full items-center justify-center text-sm text-ink-subtle">
                                    正在准备预览环境…
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {allFinished && !sandpackFiles && (
                    <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
                        全部步骤已完成，但未解析到代码文件，请检查「代码生成」步骤的输出格式。
                    </div>
                )}

                <section className="mt-8">
                    <h2 className="mb-3 text-sm font-semibold text-ink">历史工作流</h2>
                    {runs.length === 0 ? (
                        <p className="text-xs text-ink-subtle">还没有历史记录</p>
                    ) : (
                        <div className="space-y-2">
                            {runs.map((r) => (
                                <button
                                    key={r.id}
                                    onClick={() => selectRun(r)}
                                    className="glow-card flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm text-ink">{r.title}</p>
                                        <p className="mt-0.5 text-xs text-ink-subtle">
                                            {new Date(r.createdAt).toLocaleString("zh-CN", {
                                                month: "2-digit",
                                                day: "2-digit",
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            })}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 gap-1">
                                        {r.steps.map((s) => (
                                            <span
                                                key={s.key}
                                                title={s.key}
                                                className={`h-2 w-2 rounded-full ${STATUS_STYLE[s.status] || "bg-line"}`}
                                            />
                                        ))}
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
