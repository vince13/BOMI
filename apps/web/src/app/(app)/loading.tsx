export default function AppLoading() {
  return (
    <div className="animate-pulse space-y-6" role="status" aria-label="Loading workspace">
      <div className="h-9 w-64 rounded-md bg-[var(--bomi-surface)]" />
      <div className="h-4 max-w-2xl rounded-md bg-[var(--bomi-surface)]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 rounded-xl bg-[var(--bomi-surface)]" />
        <div className="h-24 rounded-xl bg-[var(--bomi-surface)]" />
        <div className="h-24 rounded-xl bg-[var(--bomi-surface)]" />
        <div className="h-24 rounded-xl bg-[var(--bomi-surface)]" />
      </div>
      <div className="h-48 w-full rounded-xl bg-[var(--bomi-surface)]" />
    </div>
  );
}