import changelog from "@/data/changelog.json";
import { Megaphone, GitCommitHorizontal, Sparkles } from "lucide-react";

type Item = { hash: string; type: string; label: string; text: string };
type Release = { date: string; dateLabel: string; rel: string; items: Item[]; counts: Record<string, number> };

const STYLES: Record<string, { dot: string; badge: string }> = {
  feature: { dot: "bg-blue-500", badge: "bg-blue-500/10 text-blue-600 dark:text-blue-300" },
  fix: { dot: "bg-emerald-500", badge: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" },
  perf: { dot: "bg-violet-500", badge: "bg-violet-500/10 text-violet-600 dark:text-violet-300" },
  refactor: { dot: "bg-amber-500", badge: "bg-amber-500/10 text-amber-600 dark:text-amber-300" },
  style: { dot: "bg-pink-500", badge: "bg-pink-500/10 text-pink-600 dark:text-pink-300" },
  docs: { dot: "bg-gray-500", badge: "bg-gray-500/10 text-ink-secondary" },
  chore: { dot: "bg-gray-400", badge: "bg-gray-500/10 text-ink-muted" },
  test: { dot: "bg-teal-500", badge: "bg-teal-500/10 text-teal-600 dark:text-teal-300" },
};

const releases = changelog.releases as Release[];

export default function ChangelogPage() {
  return (
    <div className="w-full h-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-3xl px-5 py-8 md:px-8 md:py-12">
        <header className="relative mb-10 animate-fade-up">
          <div className="page-aurora" />
          <div className="relative inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand-soft/60 px-3 py-1 text-xs font-medium text-brand-soft-text backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand/70" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-brand" />
            </span>
            持续更新中
          </div>
          <h1 className="relative mt-3 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-ink md:text-3xl">
            <Megaphone className="h-7 w-7 text-brand" />
            更新公告板
          </h1>
          <p className="relative mt-2 text-sm text-ink-muted">
            这里记录了每一次功能迭代与问题修复，共 {releases.length} 个版本更新。
          </p>
        </header>

        {releases.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface-muted p-8 text-center text-sm text-ink-subtle">
            暂无更新记录
          </div>
        ) : (
          <div className="relative">
            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-line md:left-[11px]" />
            <div className="space-y-8 stagger">
              {releases.map((r, idx) => (
                <section key={r.date} className="relative pl-8 md:pl-10">
                  <div
                    className={`absolute left-0 top-1.5 h-4 w-4 rounded-full border-2 border-bg md:h-5 md:w-5 ${
                      idx === 0
                        ? "bg-brand ring-4 ring-brand/20 shadow-[0_0_12px_2px] shadow-brand/40"
                        : "bg-ink-subtle/60"
                    }`}
                  />
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <time className="text-sm font-semibold text-ink">{r.dateLabel}</time>
                    <span className="rounded-full border border-line bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                      {r.rel}
                    </span>
                    {idx === 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm shadow-brand/30">
                        <Sparkles className="h-3 w-3" />
                        最新
                      </span>
                    )}
                  </div>
                  <div className="glow-card rounded-2xl border border-line bg-surface p-4 md:p-5">
                    <ul className="space-y-2.5">
                      {r.items.map((it) => {
                        const st = STYLES[it.type] ?? STYLES.chore;
                        return (
                          <li key={it.hash} className="flex items-start gap-2.5">
                            <GitCommitHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${st.badge}`}>
                                  {it.label}
                                </span>
                                <span className="text-sm text-ink-secondary">{it.text}</span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </section>
              ))}
            </div>
          </div>
        )}

        <footer className="mt-10 border-t border-line pt-6 text-center text-xs text-ink-subtle">
          最后更新于 {changelog.generatedAtLabel}
        </footer>
      </div>
    </div>
  );
}
