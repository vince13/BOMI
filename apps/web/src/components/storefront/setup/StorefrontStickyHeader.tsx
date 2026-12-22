"use client";

import { useEffect, useState } from "react";

export function StorefrontStickyHeader({ children }: { children: React.ReactNode }) {
  const [top, setTop] = useState(0);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-app-header]");
    if (!header) return;
    const measure = () => setTop(header.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div
      className="sticky z-20 -mx-4 border-b border-[var(--bs-line)] bg-[#f7f3ec]/95 px-4 pb-3 pt-5 shadow-[0_8px_24px_-16px_rgba(35,24,18,0.35)] backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      style={{ top }}
    >
      {children}
    </div>
  );
}