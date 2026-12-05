export default function Loading() {
  return (
    <main aria-busy="true">
      <p role="status">Loading operational records…</p>
      <div className="mt-4 h-32 animate-pulse rounded-xl border border-[var(--bomi-line)] bg-white/50" />
    </main>
  );
}
