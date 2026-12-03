"use client";

import { useEffect, useState } from "react";
import { Palette, Lock, Sparkles, Download, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import Link from "next/link";

const sizeOptions = [
  { id: "1024x1024", name: "正方形 1024×1024" },
  { id: "1344x768", name: "横版 1344×768" },
  { id: "768x1344", name: "竖版 768×1344" },
  { id: "1440x720", name: "宽屏 1440×720" },
  { id: "720x1440", name: "长图 720×1440" },
];

type PublicModel = {
  id: string;
  label: string;
  provider: string;
  providerName: string;
  capability: string;
  paid?: boolean;
};

const baseModelOptions = [
  { id: "cogview-3-flash", name: "CogView-3 Flash（免费）" },
  { id: "cogview-4-250304", name: "CogView-4（高清）" },
];

const presetPrompts = [
  "一座漂浮在云海之上的未来城市，赛博朋克风格，霓虹灯光，电影级光影",
  "水墨风格的江南水乡，晨雾弥漫，远处有青山与飞鸟，富有诗意",
  "一只戴着宇航头盔的橘猫，坐在月球表面回望地球，写实摄影风格",
  "极简主义风格的咖啡品牌海报，大面积留白，柔和的高级灰配色",
];

type ResultImage = { id: string; url: string; prompt: string; size: string; model: string };

export default function ImagePage() {
  const { status } = useSession();
  const isAuthed = status === "authenticated";

  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState("1024x1024");
  const [model, setModel] = useState("cogview-3-flash");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ResultImage[]>([]);
  const [histLoading, setHistLoading] = useState(false);
  const [preview, setPreview] = useState<ResultImage | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [extraModels, setExtraModels] = useState<{ id: string; name: string }[]>([]);

  const modelOptions = [...baseModelOptions, ...extraModels];

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        const imgs = (data.models || []).filter(
          (m: PublicModel) => m.provider !== "zhipu" && m.capability === "image"
        );
        setExtraModels(
          imgs.map((m: PublicModel) => ({
            id: m.id,
            name: `${m.label}（${m.providerName}${m.paid ? "·计费" : ""}）`,
          }))
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [preview]);

  const handleDownload = async (img: ResultImage) => {
    setDownloading(true);
    try {
      const res = await fetch(img.url);
      if (!res.ok) throw new Error("下载失败");
      const blob = await res.blob();
      const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${img.prompt.slice(0, 20).replace(/[\\/:*?"<>|]/g, "") || "ai-image"}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
      toast.success("已开始下载");
    } catch {
      toast.error("图片下载失败，可能是链接已过期");
    } finally {
      setDownloading(false);
    }
  };

  const mapRecords = (
    records: { id: string; url: string; prompt: string; size: string; model: string }[]
  ): ResultImage[] =>
    records.map((r) => ({
      id: r.id,
      url: r.url,
      prompt: r.prompt,
      size: r.size,
      model: r.model,
    }));

  useEffect(() => {
    if (!isAuthed) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setResults([]);
      setNextCursor(null);
      setHasMore(false);
      setTotal(0);
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }
    let aborted = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistLoading(true);
    fetch("/api/image-gen?limit=20")
      .then((r) => r.json())
      .then((data) => {
        if (aborted || !data.records) return;
        setResults(mapRecords(data.records));
        setNextCursor(data.nextCursor ?? null);
        setHasMore(!!data.hasMore);
        setTotal(data.total ?? data.records.length);
      })
      .catch(() => {})
      .finally(() => {
        if (!aborted) setHistLoading(false);
      });
    return () => {
      aborted = true;
    };
  }, [isAuthed]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/image-gen?limit=20&cursor=${encodeURIComponent(nextCursor)}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "加载更多失败");
        return;
      }
      setResults((prev) => {
        const exists = new Set(prev.map((p) => p.id));
        const fresh = mapRecords(data.records).filter((r) => !exists.has(r.id));
        return [...prev, ...fresh];
      });
      setNextCursor(data.nextCursor ?? null);
      setHasMore(!!data.hasMore);
    } catch {
      toast.error("加载更多失败，请稍后重试");
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected([]);
  };

  const handleBatchDelete = async () => {
    if (!selected.length || batchDeleting) return;
    if (!confirm(`确定删除选中的 ${selected.length} 张作品？此操作不可恢复。`)) return;

    const ids = selected;
    const backup = results;
    const backupTotal = total;
    setBatchDeleting(true);
    setResults((prev) => prev.filter((r) => !ids.includes(r.id)));
    setTotal((t) => Math.max(0, t - ids.length));
    setSelected([]);

    try {
      const res = await fetch("/api/image-gen", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResults(backup);
        setTotal(backupTotal);
        toast.error(data.error || "批量删除失败");
        return;
      }
      toast.success(`已删除 ${data.deleted ?? ids.length} 张`);
      if (ids.length >= backup.length) exitSelectMode();
    } catch {
      setResults(backup);
      setTotal(backupTotal);
      toast.error("批量删除失败，请稍后重试");
    } finally {
      setBatchDeleting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const backup = results;
    setResults((prev) => prev.filter((r) => r.id !== id));
    try {
      const res = await fetch("/api/image-gen", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResults(backup);
        toast.error(data.error || "删除失败");
        return;
      }
      setTotal((t) => Math.max(0, t - 1));
      setSelected((prev) => prev.filter((x) => x !== id));
      toast.success("已删除");
    } catch {
      setResults(backup);
      toast.error("删除失败，请稍后重试");
    }
  };

  const handleGenerate = async () => {
    if (!isAuthed) {
      toast.error("图片生成需要登录后使用，请先登录");
      return;
    }
    if (!prompt.trim()) {
      toast.error("请先输入图片描述");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/image-gen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), size, model }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "生成失败");
        return;
      }

      setResults((prev) => [
        { id: data.id, url: data.url, prompt: prompt.trim(), size, model },
        ...prev,
      ]);
      setTotal((t) => t + 1);
      toast.success("图片生成成功");
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="relative max-w-5xl mx-auto px-4 md:px-8 py-8">
        <div className="page-aurora" />
        <div className="relative mb-6 animate-fade-up">
          <h1 className="flex items-center gap-2.5 text-2xl md:text-3xl font-black tracking-tight text-ink">
            <Palette className="h-7 w-7 text-brand" />
            AI 绘画 <span className="text-gradient">Studio</span>
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            描述你想要的画面，AI 将为你绘制作品。{isAuthed ? "" : "该功能需登录后使用。"}
          </p>
        </div>

        {!isAuthed && (
          <div className="relative mb-6 flex items-center justify-between gap-4 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
            <span className="flex items-center gap-1.5"><Lock className="h-4 w-4" />图片生成需要登录，登录后即可无限创作。</span>
            <Link href="/login" className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700">
              去登录
            </Link>
          </div>
        )}

        <div className="relative gradient-border rounded-2xl p-4 md:p-6 glow-card">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="例如：一座漂浮在云海之上的未来城市，赛博朋克风格，霓虹灯光…"
            rows={4}
            maxLength={2000}
            className="w-full resize-none rounded-xl border border-line bg-surface p-4 text-sm text-ink outline-none transition-all focus:border-brand/60 focus:ring-2 focus:ring-brand/20 placeholder:text-ink-subtle"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            {presetPrompts.map((p, i) => (
              <button
                key={i}
                onClick={() => setPrompt(p)}
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink-muted transition-colors hover:border-brand/40 hover:text-brand"
              >
                {p.slice(0, 16)}…
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row">
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink-secondary outline-none transition-colors focus:border-brand/60"
              >
                {modelOptions.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>

              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink-secondary outline-none transition-colors focus:border-brand/60"
              >
                {sizeOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <button
              onClick={handleGenerate}
              disabled={loading || !isAuthed}
              className="btn-shine inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-ink-subtle disabled:shadow-none"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  绘制中…
                </>
              ) : (
                <><Sparkles className="h-4 w-4" />开始绘制</>
              )}
            </button>
          </div>
        </div>

        {isAuthed && (
          <div className="mt-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">我的作品</h2>
              <div className="flex flex-wrap items-center gap-2">
                {results.length > 0 && (
                  <span className="text-xs text-ink-subtle">
                    {selectMode ? `已选 ${selected.length} / ${results.length} 张` : `共 ${total} 张 · 已自动保存`}
                  </span>
                )}
                {results.length > 0 && (
                  <button
                    onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
                    className="rounded-lg border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                  >
                    {selectMode ? "取消选择" : "批量管理"}
                  </button>
                )}
                {selectMode && (
                  <>
                    <button
                      onClick={() =>
                        setSelected(
                          selected.length === results.length ? [] : results.map((r) => r.id)
                        )
                      }
                      className="rounded-lg border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink"
                    >
                      {selected.length === results.length ? "取消全选" : "全选"}
                    </button>
                    <button
                      onClick={handleBatchDelete}
                      disabled={!selected.length || batchDeleting}
                      className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
                    >
                      {batchDeleting ? "删除中…" : `删除选中${selected.length ? `（${selected.length}）` : ""}`}
                    </button>
                  </>
                )}
              </div>
            </div>

            {histLoading ? (
              <div className="flex items-center gap-2 py-10 text-sm text-ink-subtle">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-brand" />
                正在加载历史作品…
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line py-12 text-center text-sm text-ink-subtle">
                还没有作品，输入描述开始你的第一张创作吧 🎨
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {results.map((img) => (
                  <div
                    key={img.id}
                    className={`group overflow-hidden rounded-2xl border bg-surface ${
                      selectMode && selected.includes(img.id)
                        ? "border-brand ring-2 ring-brand/40"
                        : "border-line"
                    }`}
                  >
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.prompt}
                        onClick={() => (selectMode ? toggleSelect(img.id) : setPreview(img))}
                        className={`w-full object-cover ${
                          selectMode && selected.includes(img.id) ? "cursor-pointer opacity-80" : "cursor-zoom-in"
                        }`}
                      />
                      {selectMode && (
                        <div className="absolute left-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-black/40 text-xs font-bold text-white backdrop-blur">
                          {selected.includes(img.id) ? "✓" : ""}
                        </div>
                      )}
                      <div className="absolute right-3 top-3 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          onClick={() => setPreview(img)}
                          className="rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black/80"
                        >
                          预览
                        </button>
                        <button
                          onClick={() => handleDelete(img.id)}
                          className="rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-red-600"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-xs text-ink-secondary">{img.prompt}</p>
                      <p className="mt-1 text-[11px] text-ink-subtle">{img.size} · {img.model}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {results.length > 0 && hasMore && (
              <div className="mt-5 flex justify-center">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="rounded-xl border border-line bg-surface px-6 py-2 text-sm font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-ink disabled:opacity-50"
                >
                  {loadingMore ? "加载中…" : "加载更多"}
                </button>
              </div>
            )}

            {results.length > 0 && !hasMore && total > results.length && (
              <p className="mt-5 text-center text-xs text-ink-subtle">已经到底了</p>
            )}
          </div>
        )}
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreview(null)}
        >
          <button
            onClick={() => setPreview(null)}
            aria-label="关闭预览"
            className="absolute right-5 top-5 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>

          <img
            src={preview.url}
            alt={preview.prompt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[78vh] max-w-full rounded-xl object-contain shadow-2xl"
          />

          <div
            className="mt-4 w-full max-w-2xl rounded-2xl glass p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-ink">{preview.prompt}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-ink-muted">
                {preview.size} · {preview.model}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDownload(preview)}
                  disabled={downloading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white shadow-md shadow-brand/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {downloading ? (
                    <>
                      <span className="h-3 w-3 animate-spin rounded-full border border-white/40 border-t-white" />
                      下载中…
                    </>
                  ) : (
                    <><Download className="h-3.5 w-3.5" />下载图片</>
                  )}
                </button>
                <button
                  onClick={() => setPreview(null)}
                  className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}