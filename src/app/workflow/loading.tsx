export default function WorkflowLoading() {
  return (
    <div className="flex h-full w-full overflow-hidden">
      <div className="w-72 border-r border-line p-4 space-y-3">
        <div className="h-10 w-full rounded-lg bg-surface-muted animate-pulse" />
        <div className="h-3 w-1/3 rounded bg-surface-muted animate-pulse" />
        <div className="h-16 w-full rounded-lg bg-surface-muted animate-pulse" />
        <div className="h-16 w-full rounded-lg bg-surface-muted animate-pulse" />
        <div className="h-16 w-full rounded-lg bg-surface-muted animate-pulse" />
      </div>
      <div className="flex-1 p-6 space-y-4">
        <div className="h-8 w-48 rounded bg-surface-muted animate-pulse" />
        <div className="h-4 w-2/3 rounded bg-surface-muted animate-pulse" />
        <div className="grid grid-cols-3 gap-4">
          <div className="h-32 rounded-xl bg-surface-muted animate-pulse" />
          <div className="h-32 rounded-xl bg-surface-muted animate-pulse" />
          <div className="h-32 rounded-xl bg-surface-muted animate-pulse" />
        </div>
        <div className="h-4 w-1/2 rounded bg-surface-muted animate-pulse" />
        <div className="h-4 w-2/5 rounded bg-surface-muted animate-pulse" />
      </div>
    </div>
  );
}