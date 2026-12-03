"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
    SandpackProvider,
    SandpackLayout,
    SandpackFileExplorer,
    SandpackCodeEditor,
    SandpackPreview,
} from "@codesandbox/sandpack-react";
import { TEMPLATES, getTemplate, type WorkflowTemplate } from "@/lib/workflow";
import { buildSandpackFiles, getEntryFile, isAppEntry, parseGeneratedFiles } from "@/lib/sandpack";
import type { Framework } from "@/types/agent";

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
    pending: "bg-gray-400",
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

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            const clientId = getClientId();
            const url = clientId ? `/api/workflow?clientId=${clientId}` : "/api/workflow";
            try {
                const res = await fetch(url);
                if (!res.ok || cancelled) return;
                const data = await res.json();
                if (!cancelled) setRuns(data.runs || []);
            } catch {
                // 忽略列表加载失败
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, []);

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
        <div className="h-full w-full min-h-0 overflow-y-auto overscroll-contain bg-white dark:bg-gray-950">
            <div className="mx-auto max-w-4xl px-4 py-6 md:px-6 md:py-8">
                <header className="mb-6">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white whitespace-nowrap">
                        ⚙️ 工作流编排
                    </h1>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        分步生成：需求分析 → 技术方案 → 代码，每步结果可查看、可修改、可重跑
                    </p>
                </header>

                {message && (
                    <div
                        className={`mb-4 rounded-lg px-4 py-3 text-sm ${
                            message.type === "error"
                                ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                                : "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                        }`}
                    >
                        {message.text}
                    </div>
                )}

                {!activeRun && (
                    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 md:p-5">
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                选择工作流
                            </span>
                            <span className="text-xs text-gray-400 dark:text-gray-500">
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
                                        className={`rounded-lg border p-3 text-left transition ${
                                            on
                                                ? "border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-950"
                                                : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-gray-600"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-base">{t.icon}</span>
                                            <span
                                                className={`text-sm font-semibold ${
                                                    on
                                                        ? "text-blue-700 dark:text-blue-300"
                                                        : "text-gray-900 dark:text-white"
                                                }`}
                                            >
                                                {t.name}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                                            {t.desc}
                                        </p>
                                        <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500">
                                            {t.steps.map((x) => x.title).join(" → ")}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>

                        <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            {tpl.inputLabel}
                        </label>
                        <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder={tpl.inputPlaceholder}
                            rows={5}
                            maxLength={20000}
                            className="w-full resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                        />
                        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            {tpl.supportsFramework ? (
                                <select
                                    value={framework}
                                    onChange={(e) => setFramework(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white sm:w-auto"
                                >
                                    <option value="react-vite">React + Vite</option>
                                    <option value="nextjs">Next.js</option>
                                    <option value="vue-vite">Vue + Vite</option>
                                </select>
                            ) : (
                                <span className="text-xs text-gray-400 dark:text-gray-500">
                                    该工作流不需要选择技术栈
                                </span>
                            )}
                            <button
                                onClick={startWorkflow}
                                disabled={loading || !prompt.trim()}
                                className="w-full rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300 dark:disabled:bg-gray-700 sm:w-auto"
                            >
                                {loading ? "启动中…" : "开始工作流"}
                            </button>
                        </div>
                    </div>
                )}

                {activeRun && (
                    <div className="mb-5 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-800 dark:bg-gray-900">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="truncate font-medium text-gray-900 dark:text-white">{activeRun.title}</p>
                                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                    {activeRun.framework} · {activeRun.model}
                                </p>
                            </div>
                            <button
                                onClick={resetAll}
                                className="shrink-0 rounded-lg border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:bg-white dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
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
                                    className={`rounded-xl border bg-white p-4 dark:bg-gray-900 md:p-5 ${
                                        status === "error"
                                            ? "border-red-300 dark:border-red-800"
                                            : status === "running"
                                              ? "border-blue-400 dark:border-blue-600"
                                              : "border-gray-200 dark:border-gray-800"
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                            {idx + 1}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                                                    {def.title}
                                                </h3>
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[status]}`} />
                                                    {STATUS_TEXT[status]}
                                                </span>
                                                {row?.userEdited && (
                                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                                        已手动修改
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{def.desc}</p>
                                        </div>
                                        {row && status !== "pending" && !isEditing && (
                                            <button
                                                onClick={() => {
                                                    setEditing(def.key);
                                                    setEditText(row.output);
                                                }}
                                                className="shrink-0 rounded-lg border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                                            >
                                                编辑
                                            </button>
                                        )}
                                    </div>

                                    {row?.error && (
                                        <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                                            {row.error}
                                        </div>
                                    )}

                                    {isEditing ? (
                                        <div className="mt-3">
                                            <textarea
                                                value={editText}
                                                onChange={(e) => setEditText(e.target.value)}
                                                rows={10}
                                                className="w-full resize-y rounded-lg border border-gray-300 bg-white p-3 font-mono text-xs leading-relaxed text-gray-900 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                                            />
                                            <div className="mt-2 flex gap-2">
                                                <button
                                                    onClick={() => saveEdit(def.key)}
                                                    disabled={busy}
                                                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-700"
                                                >
                                                    {busy ? "保存中…" : "保存修改"}
                                                </button>
                                                <button
                                                    onClick={() => setEditing(null)}
                                                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                                                >
                                                    取消
                                                </button>
                                            </div>
                                        </div>
                                    ) : row?.output ? (
                                        <div className="mt-3 max-h-64 overflow-y-auto rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                                            <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-gray-700 dark:text-gray-300">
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
                                                    className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300 dark:disabled:bg-gray-700"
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
                                                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                                                >
                                                    重新执行
                                                </button>
                                            )}
                                            {!runnable && status === "pending" && (
                                                <span className="text-xs text-gray-400 dark:text-gray-500">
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
                    <section className="mt-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                                产物预览
                                <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                                    {generatedFiles.length} 个文件
                                </span>
                            </h2>
                            <div className="flex rounded-lg border border-gray-300 p-0.5 dark:border-gray-700">
                                <button
                                    onClick={() => setPane("preview")}
                                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                                        pane === "preview"
                                            ? "bg-blue-600 text-white"
                                            : "text-gray-600 dark:text-gray-300"
                                    }`}
                                >
                                    预览
                                </button>
                                <button
                                    onClick={() => setPane("code")}
                                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                                        pane === "code"
                                            ? "bg-blue-600 text-white"
                                            : "text-gray-600 dark:text-gray-300"
                                    }`}
                                >
                                    源码
                                </button>
                            </div>
                        </div>
                        <div className="h-[520px] overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                            {mounted ? (
                                <SandpackProvider
                                    template="react-ts"
                                    files={sandpackFiles}
                                    theme="dark"
                                    style={{ height: "100%" }}
                                    customSetup={{ entry: entryFile }}
                                    options={{ activeFile }}
                                >
                                    <SandpackLayout style={{ height: "100%", borderRadius: 0, border: "none" }}>
                                        {pane === "preview" ? (
                                            <div className="h-full w-full" style={{ flex: 1 }}>
                                                <SandpackPreview
                                                    style={{ height: "100%", width: "100%" }}
                                                    showRefreshButton
                                                    showOpenInCodeSandbox={false}
                                                />
                                            </div>
                                        ) : (
                                            <>
                                                <div className="hidden h-full md:block" style={{ flexShrink: 0 }}>
                                                    <SandpackFileExplorer style={{ height: "100%", width: "170px" }} />
                                                </div>
                                                <div className="h-full" style={{ flex: 1 }}>
                                                    <SandpackCodeEditor
                                                        style={{ height: "100%", width: "100%" }}
                                                        showTabs
                                                        showLineNumbers
                                                        wrapContent
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </SandpackLayout>
                                </SandpackProvider>
                            ) : (
                                <div className="flex h-full items-center justify-center text-sm text-gray-400">
                                    正在准备预览环境…
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {allFinished && !sandpackFiles && (
                    <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-300">
                        全部步骤已完成，但未解析到代码文件，请检查「代码生成」步骤的输出格式。
                    </div>
                )}

                <section className="mt-8">
                    <h2 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">历史工作流</h2>
                    {runs.length === 0 ? (
                        <p className="text-xs text-gray-400 dark:text-gray-500">还没有历史记录</p>
                    ) : (
                        <div className="space-y-2">
                            {runs.map((r) => (
                                <button
                                    key={r.id}
                                    onClick={() => selectRun(r)}
                                    className="flex w-full items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 text-left hover:border-blue-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-blue-700"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm text-gray-900 dark:text-white">{r.title}</p>
                                        <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">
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
                                                className={`h-2 w-2 rounded-full ${STATUS_STYLE[s.status] || "bg-gray-300"}`}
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
