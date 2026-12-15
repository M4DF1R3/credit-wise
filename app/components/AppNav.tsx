"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { breadcrumbsFor, isActiveSection } from "@/lib/breadcrumbs";
import { SignOutButton } from "./SignOutButton";

export type NavUser = { email: string | null; isAdmin: boolean };

/** Shared header (logo, section links, sign out) plus a breadcrumb trail. */
export function AppNav({ user }: { user: NavUser | null }) {
  const pathname = usePathname() ?? "/";
  const links = user
    ? [
        { href: "/dashboard", label: "Dashboard" },
        { href: "/upload", label: "Upload" },
        { href: "/cards", label: "Cards" },
        ...(user.isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
      ]
    : [{ href: "/upload", label: "Preview a statement" }];
  const crumbs = breadcrumbsFor(pathname, user !== null);

  return (
    <div className="app-header">
      <header className="nav nav-row">
        <Link href={user ? "/dashboard" : "/"} className="logo">
          <span className="logo-mark" aria-hidden="true">◆</span> Credit Wise
        </Link>
        <nav aria-label="Main" className="nav-actions">
          {links.map((l) => {
            const active = isActiveSection(pathname, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`nav-link${active ? " nav-link-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {l.label}
              </Link>
            );
          })}
          {user && (
            <>
              {user.email && <span className="muted nav-email">{user.email}</span>}
              <SignOutButton />
            </>
          )}
        </nav>
      </header>

      {crumbs.length > 0 && (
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
      )}
    </div>
  );
}
