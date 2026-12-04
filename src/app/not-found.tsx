import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-brand-soft text-brand">
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m17 17 4 4" />
          <path d="M8 11h6" />
        </svg>
      </div>

      <div className="space-y-2">
        <h1 className="text-xl font-bold text-ink">页面不存在</h1>
        <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
          你访问的页面可能已被删除、重命名，或者链接地址有误。
        </p>
        <p className="text-xs font-medium text-ink-subtle">404 Not Found</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition-all hover:brightness-110 active:scale-[0.98]"
        >
          返回首页
        </Link>
        <Link
          href="/chat"
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink-secondary transition-all hover:border-brand/40 hover:text-ink active:scale-[0.98]"
        >
          去对话
        </Link>
      </div>
    </div>
  );
}
