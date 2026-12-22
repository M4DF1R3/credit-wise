export type Crumb = { label: string; href: string };

/** Labels for each top-level section. Unknown segments get no crumb. */
const SECTION_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  upload: "Upload a statement",
  cards: "Your cards",
  "net-worth": "Net worth",
  admin: "Admin",
};

/**
 * The trail for a path. Signed-in users start from Dashboard, everyone else
 * from Home. Returns [] when there's nothing above the current page.
 */
export function breadcrumbsFor(pathname: string, signedIn: boolean): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const root: Crumb = signedIn ? { label: "Dashboard", href: "/dashboard" } : { label: "Home", href: "/" };

  const trail: Crumb[] = [root];
  let href = "";
  for (const segment of segments) {
    href += `/${segment}`;
    const label = SECTION_LABELS[segment];
    if (!label) break;
    if (href === root.href) continue;
    trail.push({ label, href });
  }
  return trail.length > 1 ? trail : [];
}

/** Whether a nav link should show as the current section. */
export function isActiveSection(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
