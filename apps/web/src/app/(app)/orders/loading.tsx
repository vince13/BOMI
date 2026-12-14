export default function OrdersLoading() {
  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-7xl animate-pulse">
        <div className="h-56 rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9]" />
        <div className="mt-6 h-40 rounded-[1.2rem] border border-[var(--bs-line)] bg-[#fffdf9]" />
        <div className="mt-6 grid gap-3">
          <div className="h-28 rounded-[1.2rem] border border-[var(--bs-line)] bg-[#fffdf9]" />
          <div className="h-28 rounded-[1.2rem] border border-[var(--bs-line)] bg-[#fffdf9]" />
          <div className="h-28 rounded-[1.2rem] border border-[var(--bs-line)] bg-[#fffdf9]" />
        </div>
      </div>
    </main>
  );
}
