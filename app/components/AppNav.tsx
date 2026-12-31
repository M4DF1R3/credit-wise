"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { breadcrumbsFor, isActiveSection } from "@/lib/breadcrumbs";
import type { Theme } from "@/lib/theme";
import { DashLink } from "@/app/dashboard/navigate";
import { Icon, type IconName } from "./Icon";
import { SignOutButton } from "./SignOutButton";
import { ThemeToggle } from "./ThemeToggle";
import { TransactionSearchBox, TransactionSearchProvider } from "./TransactionSearch";

export type NavUser = { name: string | null; email: string | null; isAdmin: boolean };

type NavItem = { href: string; label: string; icon: IconName; active: boolean };

/** Below this the sidebar is a drawer. Matches the media query in globals.css. */
const NARROW = "(max-width: 960px)";

function useNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(NARROW);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

/**
 * The frame around every page. Signed in: a sidebar (section links, account)
 * and a top bar (breadcrumbs, search). Signed out: a plain header.
 */
export function AppNav({
  user,
  theme,
  children,
}: {
  user: NavUser | null;
  /** The saved light/dark choice, if any. */
  theme: Theme | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  return user ? (
    <SignedIn user={user} pathname={pathname} theme={theme}>
      {children}
    </SignedIn>
  ) : (
    <div className="shell-public">
      <header className="public-header">
        <Logo href="/" />
        <nav aria-label="Main" className="public-nav">
          <ThemeToggle saved={theme} />
          <Link href="/upload" className="secondary small" aria-current={pathname === "/upload" ? "page" : undefined}>
            Preview a statement
          </Link>
        </nav>
      </header>
      <div className="public-crumbs">
        <Trail pathname={pathname} signedIn={false} />
      </div>
      {children}
    </div>
  );
}

function Logo({ href, onClick }: { href: string; onClick?: () => void }) {
  return (
    <DashLink href={href} top className="logo" onClick={onClick}>
      <span className="logo-mark" aria-hidden="true">
        <Icon name="card" size={18} />
      </span>
      Credit Wise
    </DashLink>
  );
}

function Trail({ pathname, signedIn }: { pathname: string; signedIn: boolean }) {
  const crumbs = breadcrumbsFor(pathname, signedIn);
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="breadcrumbs">
      <ol>
        {crumbs.map((c, i) =>
          i === crumbs.length - 1 ? (
            <li key={c.href} aria-current="page">
              {c.label}
            </li>
          ) : (
            <li key={c.href}>
              <Link href={c.href}>{c.label}</Link>
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

function SignedIn({
  user,
  pathname,
  theme,
  children,
}: {
  user: NavUser;
  pathname: string;
  theme: Theme | null;
  children: React.ReactNode;
}) {
  const params = useSearchParams();
  // Two states because the sidebar starts shown on a wide screen and hidden on a small one.
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const narrow = useNarrow();
  const drawer = narrow && drawerOpen;
  const sidebar = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  // While the drawer is open the page behind it is inert, so move focus in, and back to the button on close.
  useEffect(() => {
    if (!drawer) return;
    const button = menuButton.current;
    sidebar.current?.querySelector("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [drawer]);

  const onDashboard = pathname === "/dashboard";
  const yearly = onDashboard && params.get("view") === "year";
  const card = onDashboard ? params.get("card") : null;
  const dashboardHref = (view?: "year") => {
    const p = new URLSearchParams();
    if (view) p.set("view", view);
    if (card) p.set("card", card);
    return p.size > 0 ? `/dashboard?${p}` : "/dashboard";
  };
  // On the monthly view, stay on the month being looked at.
  const monthQuery = onDashboard && !yearly && params.size > 0 ? `?${params}` : "";

  const main: NavItem[] = [
    { href: dashboardHref(), label: "Dashboard", icon: "grid", active: onDashboard && !yearly },
    { href: `/dashboard${monthQuery}#transactions`, label: "Transactions", icon: "swap", active: false },
    { href: dashboardHref("year"), label: "Yearly view", icon: "chart", active: yearly },
    { href: "/net-worth", label: "Net worth", icon: "bank", active: isActiveSection(pathname, "/net-worth") },
  ];
  const manage: NavItem[] = [
    { href: "/cards", label: "Cards", icon: "card", active: isActiveSection(pathname, "/cards") },
    { href: "/upload", label: "Upload", icon: "upload", active: isActiveSection(pathname, "/upload") },
    ...(user.isAdmin
      ? [{ href: "/admin", label: "Admin", icon: "shield" as const, active: isActiveSection(pathname, "/admin") }]
      : []),
  ];
  const displayName = user.name ?? user.email ?? "Your account";

  const group = (title: string, items: NavItem[]) => (
    <div className="side-group">
      <p className="side-title">{title}</p>
      <ul>
        {items.map((l) => (
          <li key={l.label}>
            <DashLink
              href={l.href}
              top
              className={`side-link${l.active ? " side-link-active" : ""}`}
              aria-current={l.active ? "page" : undefined}
              onClick={() => setDrawerOpen(false)}
            >
              <Icon name={l.icon} /> {l.label}
            </DashLink>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <TransactionSearchProvider>
      <div className={`shell${collapsed ? " shell-collapsed" : ""}${drawer ? " shell-drawer-open" : ""}`}>
        <aside className="sidebar" id="sidebar" ref={sidebar}>
          <Logo href="/dashboard" onClick={() => setDrawerOpen(false)} />
          <nav aria-label="Main">
            {group("Main menu", main)}
            {group("Manage", manage)}
          </nav>
          <div className="side-foot">
            <div className="side-note">
              <span className="tile-icon tone-violet">
                <Icon name="lock" size={16} />
              </span>
              <p className="strong">Private by design</p>
              <p>Merchant names are encrypted and your CSV files are never stored.</p>
            </div>
            <div className="side-user">
              <span className="avatar" aria-hidden="true">
                {displayName.charAt(0).toUpperCase()}
              </span>
              <div>
                <p className="strong">{displayName}</p>
                {user.name && user.email && <p className="muted side-email">{user.email}</p>}
                <SignOutButton />
              </div>
            </div>
          </div>
        </aside>
        <button type="button" className="backdrop" aria-label="Close menu" onClick={() => setDrawerOpen(false)} />

        <div className="shell-main" inert={drawer}>
          <header className="topbar">
            <button
              ref={menuButton}
              type="button"
              className="icon-button"
              aria-label="Menu"
              aria-expanded={narrow ? drawer : !collapsed}
              aria-controls="sidebar"
              onClick={() => {
                if (narrow) setDrawerOpen(true);
                else setCollapsed((c) => !c);
              }}
            >
              <Icon name="panel" />
            </button>
            <div className="topbar-title">
              {onDashboard ? "Dashboard" : <Trail pathname={pathname} signedIn />}
            </div>
            <TransactionSearchBox />
            <div className="topbar-end">
              <ThemeToggle saved={theme} />
              <div className="topbar-user">
                <span className="avatar" aria-hidden="true">
                  {displayName.charAt(0).toUpperCase()}
                </span>
                <div>
                  <p className="strong">{displayName}</p>
                  {user.name && user.email && <p className="muted">{user.email}</p>}
                </div>
            </div>
            </div>
          </header>
          {children}
        </div>
      </div>
    </TransactionSearchProvider>
  );
}
