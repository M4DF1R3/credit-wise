"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

/**
 * Moving around the dashboard without asking the server for a page. The
 * dashboard on screen works out its view from the address, so changing the
 * address is enough; reload, back and bookmarks keep working.
 */
let onSwitch: ((search: string) => void) | null = null;
/** Where to scroll once the new view is up: an element's id, or "" for the top. */
let scrollTarget: string | null = null;

/**
 * Go to a dashboard address in place. False when that isn't possible (no
 * dashboard on screen, another page, or the address already shown): navigate normally.
 */
export function navigateInPlace(href: string, { top = false } = {}): boolean {
  const from = window.location;
  const to = new URL(href, from.href);
  if (!onSwitch || to.pathname !== from.pathname || to.search === from.search) return false;
  const viewOf = (search: string) => new URLSearchParams(search).get("view");
  scrollTarget = to.hash ? to.hash.slice(1) : top || viewOf(to.search) !== viewOf(from.search) ? "" : null;
  window.history.pushState(null, "", href);
  onSwitch(to.search);
  return true;
}

const normal = (search: string) => new URLSearchParams(search).toString();

/**
 * The address the dashboard on screen should show, for as long as it's on
 * screen. Next's own search params wait for whatever is being saved, so a switch
 * is shown from here until they catch up.
 */
export function useDashboardParams(): URLSearchParams {
  const routed = useSearchParams().toString();
  const [ahead, setAhead] = useState<string | null>(null);
  // Compared only when Next's params change: switching away and back passes through values it hasn't got to yet.
  const [seen, setSeen] = useState(routed);
  if (seen !== routed) {
    setSeen(routed);
    if (ahead === routed) setAhead(null);
  }

  useEffect(() => {
    const { pathname } = window.location;
    onSwitch = (search) => setAhead(normal(search));
    // Back and forward. Leaving the dashboard is up to Next.
    const onPop = () => setAhead(window.location.pathname === pathname ? normal(window.location.search) : null);
    window.addEventListener("popstate", onPop);
    return () => {
      onSwitch = null;
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  // After every render: the target may only appear once its year has loaded.
  useEffect(() => {
    if (scrollTarget === null) return;
    if (scrollTarget === "") window.scrollTo({ top: 0, behavior: "instant" });
    else {
      const target = document.getElementById(scrollTarget);
      if (!target) return;
      target.scrollIntoView({ block: "start" });
    }
    scrollTarget = null;
  });

  const current = ahead ?? routed;
  return useMemo(() => new URLSearchParams(current), [current]);
}

/** A link to a dashboard address that switches in place when it can. */
export function DashLink({
  href,
  top,
  onClick,
  ...props
}: { href: string; /** Always scroll to the top. */ top?: boolean } & Omit<React.ComponentProps<typeof Link>, "href" | "prefetch">) {
  return (
    <Link
      {...props}
      href={href}
      // Dashboard addresses are worked out in the browser, so there is nothing to fetch ahead.
      prefetch={href.startsWith("/dashboard") ? false : undefined}
      onClick={(e) => {
        onClick?.(e);
        // Leave "open in a new tab" and the like to the browser.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (navigateInPlace(href, { top })) e.preventDefault();
      }}
    />
  );
}
