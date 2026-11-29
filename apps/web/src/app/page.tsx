export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="text-sm uppercase tracking-[0.18em] text-[var(--bomi-copper)]">
        TechMaloo Analytica Ltd.
      </p>
      <h1 className="mt-4 text-5xl font-normal tracking-tight">BOMI</h1>
      <p className="mt-6 text-2xl leading-snug">
        You own the business. BOMI provides the management infrastructure to operate it.
      </p>
      <p className="mt-8 max-w-xl text-lg leading-relaxed text-[var(--bomi-muted)]">
        This is the engineering foundation. It is not a live client environment, and it does not
        show operating figures for any business.
      </p>
      <dl className="mt-10 grid gap-4 border-t border-[var(--bomi-line)] pt-6 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-[var(--bomi-muted)]">Package</dt>
          <dd className="mt-1">BOMI-IMPL-001</dd>
        </div>
        <div>
          <dt className="text-[var(--bomi-muted)]">Frontend</dt>
          <dd className="mt-1">Next.js on Vercel</dd>
        </div>
        <div>
          <dt className="text-[var(--bomi-muted)]">Status</dt>
          <dd className="mt-1">Foundation, not accepted</dd>
        </div>
      </dl>
    </main>
  );
}
