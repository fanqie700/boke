"use client";

import { useCallback, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { toast } from "sonner";
import dynamic from "next/dynamic";
import { compressImageToDataUrl, estimateDataUrlBytes } from "@/lib/image";

const ReactMarkdownDynamic = dynamic(() => import("@/components/MarkdownRender"), {
  loading: () => <div className="h-4 w-1/2 animate-pulse rounded bg-surface-muted" />,
});
import {
  ScanEye,
  X,
  Lock,
  Sparkles,
  Loader2,
  Copy,
  Check,
  ImageIcon,
  FileText,
  LayoutTemplate,
  MessageSquareText,
  Camera,
  Images,
} from "lucide-react";

type Mode = "describe" | "ocr" | "ui";

const modes: { id: Mode; name: string; desc: string; icon: typeof ScanEye }[] = [
  { id: "describe", name: "智能描述", desc: "看懂画面内容", icon: ImageIcon },
  { id: "ocr", name: "文字提取", desc: "OCR 还原排版", icon: FileText },
  { id: "ui", name: "界面还原", desc: "截图转代码", icon: LayoutTemplate },
];

const MAX_SIZE = 4 * 1024 * 1024;

function errorMessageByStatus(status: number): string {
  if (status === 413) return "图片太大，请换一张更小的图片或重新截图";
  if (status === 429) return "识别请求过于频繁，请稍后再试";
  if (status === 403) return "请先登录后使用图片识别";
  if (status === 401) return "登录信息已过期，请重新登录";
  if (status === 502 || status === 503 || status === 504) return "识别服务暂时繁忙，请稍后再试";
  return "识别失败，请稍后重试";
}

export default function VisionPage() {
  const { status } = useSession();
  const isLoggedIn = status === "authenticated";

  const [image, setImage] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [mode, setMode] = useState<Mode>("describe");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file, 1568, 0.8, MAX_SIZE);
      if (estimateDataUrlBytes(dataUrl) > MAX_SIZE) {
        toast.error("图片过大，请换一张更小的图片");
        return;
      }
      setImage(dataUrl);
      setFileName(file.name);
      setResult(null);
    } catch {
      toast.error("图片读取失败，请重试");
    }
  }, []);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleFile(file);
            toast.success("已粘贴图片");
            return;
          }
        }
      }
    },
    [handleFile]
  );

  const clearImage = () => {
    setImage(null);
    setFileName("");
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const run = async () => {
    if (!isLoggedIn) {
      toast.error("请先登录后使用图片识别");
      return;
    }
    if (!image) {
      toast.error("请先选择一张图片");
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, question, mode }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(data?.error || errorMessageByStatus(res.status));
        return;
      }
      if (!data?.text) {
        toast.error("识别结果为空，请稍后重试");
        return;
      }
      setResult(data.text);
    } catch {
      toast.error("网络异常或服务器错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="relative max-w-5xl mx-auto px-4 md:px-8 py-8">
        <div className="page-aurora" />

        <header className="relative mb-6 animate-fade-up">
          <h1 className="flex items-center gap-2.5 text-2xl md:text-3xl font-black tracking-tight text-ink">
            <ScanEye className="h-7 w-7 text-brand" />
            图片识别 <span className="text-gradient">Vision</span>
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            上传图片，让 AI 看懂画面、提取文字，或把界面截图还原成代码
          </p>
        </header>

        {!isLoggedIn && (
          <div className="relative mb-5 flex items-center gap-2 rounded-xl border border-brand/25 bg-brand-soft px-4 py-3 text-sm text-brand-soft-text">
            <Lock className="h-4 w-4 shrink-0" />
            <span>图片识别需要登录后使用</span>
            <Link href="/login" className="ml-auto font-medium underline underline-offset-2">
              去登录
            </Link>
          </div>
        )}

        <div className="relative mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {modes.map((m) => {
            const on = mode === m.id;
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id);
                  setResult(null);
                }}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                  on
                    ? "border-brand/60 bg-brand-soft shadow-md shadow-brand/10"
                    : "border-line bg-surface hover:border-brand/40"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    on ? "bg-brand text-white" : "bg-surface-muted text-ink-muted"
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${on ? "text-brand-soft-text" : "text-ink"}`}>
                    {m.name}
                  </span>
                  <span className="block text-xs text-ink-muted">{m.desc}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative mb-5 gradient-border glow-card rounded-2xl bg-surface p-4 md:p-5">
          {!image ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
              className={`flex w-full flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed px-4 py-10 transition-colors ${
                dragging
                  ? "border-brand/70 bg-brand-soft"
                  : "border-line"
              }`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <ScanEye className="h-5 w-5" />
              </span>
              <div className="text-center">
                <span className="block text-sm font-medium text-ink">拍照或上传图片</span>
                <span className="mt-1 block text-xs text-ink-subtle">支持 PNG / JPG / WEBP / GIF，最大 6MB</span>
              </div>
              <div className="flex w-full max-w-sm gap-2">
                <button
                  onClick={() => cameraRef.current?.click()}
                  className="btn-shine flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand py-2.5 text-sm font-medium text-white shadow-md shadow-brand/25 transition-all hover:brightness-110"
                >
                  <Camera className="h-4 w-4" />
                  拍照识别
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                >
                  <Images className="h-4 w-4" />
                  从相册选择
                </button>
              </div>
              <span className="text-[11px] text-ink-subtle">也可直接拖拽，或按 ⌘V / Ctrl+V 粘贴截图</span>
            </div>
          ) : (
            <div className="relative">
              <div className="relative flex items-center justify-center overflow-hidden rounded-xl bg-surface-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="待识别图片" className="max-h-[360px] w-auto object-contain" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{fileName}</span>
                <button
                  onClick={() => cameraRef.current?.click()}
                  className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                >
                  <Camera className="h-3.5 w-3.5" />
                  重拍
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                >
                  <Images className="h-3.5 w-3.5" />
                  换图
                </button>
                <button
                  onClick={clearImage}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-muted transition-colors hover:border-red-500/40 hover:text-red-500"
                  aria-label="移除图片"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />

          {/* capture=environment 在手机端直接唤起后置摄像头拍照 */}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />

          <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface-muted px-3 py-2">
            <MessageSquareText className="h-4 w-4 shrink-0 text-ink-subtle" />
            <input
              onPaste={handlePaste}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  run();
                }
              }}
              placeholder={
                mode === "ocr"
                  ? "补充说明（可留空），如：只提取表格里的数字"
                  : mode === "ui"
                    ? "补充说明（可留空），如：用 Vue3 + Tailwind 来写"
                    : "想问点什么？（可留空），如：图里有几个人？"
              }
              maxLength={500}
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-subtle"
            />
          </div>

          <button
            onClick={run}
            disabled={loading || !image || !isLoggedIn}
            className="btn-shine mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-medium text-white shadow-md shadow-brand/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                识别中…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                开始识别
              </>
            )}
          </button>
        </div>

        {(loading || result) && (
          <div className="relative gradient-border glow-card rounded-2xl bg-surface p-4 md:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ScanEye className="h-4 w-4 text-brand" />
                识别结果
              </h2>
              {result && (
                <button
                  onClick={copy}
                  className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-brand" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "已复制" : "复制"}
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-ink-muted">
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                正在分析图片，请稍候…
              </div>
            ) : (
              <div className="prose-sm max-w-none text-sm leading-relaxed text-ink [&_code]:rounded [&_code]:bg-surface-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13px] [&_code]:text-brand-soft-text [&_h1]:mt-4 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:font-semibold [&_li]:my-1 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-surface-muted [&_pre]:p-3 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-line [&_th]:bg-surface-muted [&_th]:px-2 [&_th]:py-1 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5">
                <ReactMarkdownDynamic content={result ?? ""} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}