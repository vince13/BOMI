import Link from "next/link";

export default function StorefrontNotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f3ec] px-4 py-16 text-[#18201d]">
      <section className="w-full max-w-lg rounded-[1.5rem] border border-[#e4ddd2] bg-[#fffdf9] p-8 text-center shadow-sm">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-[#d5cabd] text-lg">
          ◇
        </span>
        <p className="mt-5 text-[0.67rem] font-semibold uppercase tracking-[0.18em] text-[#6c675f]">
          Storefront
        </p>
        <h1 className="sf-display mt-2 text-4xl">Storefront not found.</h1>
        <p className="mt-4 text-sm leading-relaxed text-[#6c675f]">
          Check the storefront address, or preview the reusable template with sample content.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/store/demo" className="sf-btn sf-btn-primary">
            Open design preview
          </Link>
          <Link href="/storefront" className="sf-btn sf-btn-light">
            Storefront setup
          </Link>
        </div>
      </section>
    </main>
  );
}
