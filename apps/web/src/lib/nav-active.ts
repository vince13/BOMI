/**
 * Pick the single most specific navigation item for a pathname.
 * `/management/people` matches both `/management` and `/management/people`;
 * only the longer href is current, so a hub link never stays active next to
 * the page that is actually open.
 */
export function pickActiveNavHref(pathname: string, hrefs: readonly string[]): string | null {
  const matches = hrefs.filter((href) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`),
  );
  if (matches.length === 0) return null;
  return matches.reduce((best, href) => (href.length > best.length ? href : best));
}
