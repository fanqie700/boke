import changelog from "@/data/changelog.json";

type Item = { hash: string; type: string; label: string; text: string };
type Release = { date: string; items: Item[]; counts: Record<string, number> };

const STYLES: Record<string, { dot: string; badge: string }> = {
  feature: { dot: "bg-blue-500", badge: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300" },
  fix: { dot: "bg-green-500", badge: "bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-300" },
  perf: { dot: "bg-purple-500", badge: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300" },
  refactor: { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" },
  style: { dot: "bg-pink-500", badge: "bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300" },
  docs: { dot: "bg-gray-500", badge: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300" },
  chore: { dot: "bg-gray-400", badge: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400" },
  test: { dot: "bg-teal-500", badge: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300" },
};

function fmtDate(d: string) {
  const [y, m, day] = d.split("-");
  return `${y} 年 ${Number(m)} 月 ${Number(day)} 日`;
}

function relDate(d: string) {
  const now = new Date();
  const target = new Date(`${d}T00:00:00`);
  const diff = Math.floor((now.getTime() - target.getTime()) / 86400000);
  if (diff <= 0) return "今天";
  if (diff === 1) return "昨天";
  if (diff < 7) return `${diff} 天前`;
  if (diff < 30) return `${Math.floor(diff / 7)} 周前`;
  if (diff < 365) return `${Math.floor(diff / 30)} 个月前`;
  return `${Math.floor(diff / 365)} 年前`;
}

const releases = changelog.releases as Release[];

export default function ChangelogPage() {
  return (
    <div className="h-full w-full overflow-y-auto bg-white dark:bg-gray-950">
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <header className="mb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
            </span>
            持续更新中
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-white md:text-3xl">
            更新公告板
          </h1>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            这里记录了每一次功能迭代与问题修复，共 {releases.length} 个版本更新。
          </p>
        </header>

        {releases.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-gray-50 p-8 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
            暂无更新记录
          </div>
        ) : (
          <div className="relative">
            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-gray-200 dark:bg-gray-800 md:left-[11px]" />
            <div className="space-y-8">
              {releases.map((r, idx) => (
                <section key={r.date} className="relative pl-8 md:pl-10">
                  <div className={`absolute left-0 top-1.5 h-4 w-4 rounded-full border-2 border-white dark:border-gray-950 md:h-5 md:w-5 ${idx === 0 ? "bg-blue-500 ring-2 ring-blue-200 dark:ring-blue-900" : "bg-gray-300 dark:bg-gray-700"}`} />
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <time className="text-sm font-semibold text-gray-900 dark:text-white">{fmtDate(r.date)}</time>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                      {relDate(r.date)}
                    </span>
                    {idx === 0 && (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white">最新</span>
                    )}
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 md:p-5">
                    <ul className="space-y-2.5">
                      {r.items.map((it) => {
                        const st = STYLES[it.type] ?? STYLES.chore;
                        return (
                          <li key={it.hash} className="flex items-start gap-2.5">
                            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${st.badge}`}>{it.label}</span>
                                <span className="text-sm text-gray-700 dark:text-gray-300">{it.text}</span>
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

        <footer className="mt-10 border-t border-gray-100 pt-6 text-center text-xs text-gray-400 dark:border-gray-800">
          最后更新于 {new Date(changelog.generatedAt).toLocaleDateString("zh-CN")}
        </footer>
      </div>
    </div>
  );
}
