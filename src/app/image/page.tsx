"use client";

import { useEffect, useState } from "react";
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

const modelOptions = [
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

  useEffect(() => {
    if (!isAuthed) {
      setResults([]);
      return;
    }
    let aborted = false;
    setHistLoading(true);
    fetch("/api/image-gen")
      .then((r) => r.json())
      .then((data) => {
        if (aborted || !data.records) return;
        setResults(
          data.records.map((r: any) => ({
            id: r.id,
            url: r.url,
            prompt: r.prompt,
            size: r.size,
            model: r.model,
          }))
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!aborted) setHistLoading(false);
      });
    return () => {
      aborted = true;
    };
  }, [isAuthed]);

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
      toast.success("图片生成成功");
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-white dark:bg-gray-950">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8">
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            AI 绘画 <span className="text-blue-600">Studio</span>
          </h1>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            描述你想要的画面，AI 将为你绘制作品。{isAuthed ? "" : "该功能需登录后使用。"}
          </p>
        </div>

        {!isAuthed && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
            <span>🔒 图片生成需要登录，登录后即可无限创作。</span>
            <Link href="/login" className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700">
              去登录
            </Link>
          </div>
        )}

        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 md:p-6 dark:border-gray-800 dark:bg-gray-900">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="例如：一座漂浮在云海之上的未来城市，赛博朋克风格，霓虹灯光…"
            rows={4}
            maxLength={2000}
            className="w-full resize-none rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-900 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            {presetPrompts.map((p, i) => (
              <button
                key={i}
                onClick={() => setPrompt(p)}
                className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600 hover:border-blue-500 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300"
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
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
              >
                {modelOptions.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>

              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
              >
                {sizeOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <button
              onClick={handleGenerate}
              disabled={loading || !isAuthed}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300 dark:disabled:bg-gray-700"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  绘制中…
                </>
              ) : (
                <>🎨 开始绘制</>
              )}
            </button>
          </div>
        </div>

        {isAuthed && (
          <div className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">我的作品</h2>
              {results.length > 0 && (
                <span className="text-xs text-gray-400">共 {results.length} 张 · 已自动保存</span>
              )}
            </div>

            {histLoading ? (
              <div className="flex items-center gap-2 py-10 text-sm text-gray-400">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
                正在加载历史作品…
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 py-12 text-center text-sm text-gray-400">
                还没有作品，输入描述开始你的第一张创作吧 🎨
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {results.map((img) => (
                  <div
                    key={img.id}
                    className="group overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt={img.prompt} className="w-full object-cover" />
                      <div className="absolute right-3 top-3 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                        <a
                          href={img.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur"
                        >
                          查看原图 ↗
                        </a>
                        <button
                          onClick={() => handleDelete(img.id)}
                          className="rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-red-600"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-xs text-gray-600 dark:text-gray-400">{img.prompt}</p>
                      <p className="mt-1 text-[11px] text-gray-400">{img.size} · {img.model}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}