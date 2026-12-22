"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useMemo, useTransition } from "react";
import { RefreshContext } from "@/app/components/refresh";

export type CardView = {
  /** Null for all cards together. */
  cardId: string | null;
  /** The view's own address, for the address bar, new tabs and the back button. */
  href: string;
  content: React.ReactNode;
};

/** Switch to a card's view. False when it isn't one of the loaded views. */
const SwitchContext = createContext<(cardId: string | null) => boolean>(() => false);

/**
 * The dashboard once per card, plus once for all cards. The server renders them
 * all from one load, so picking a card only swaps what's shown, with no request.
 * The address changes along with it, so reload, back and bookmarks still work.
 */
export default function CardViews({ views, selected }: { views: readonly CardView[]; selected: string | null }) {
  const params = useSearchParams();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const picked = params.get("card") || null;
  const view = views.find((v) => v.cardId === picked) ?? views.find((v) => v.cardId === selected);

  const refresh = useMemo(() => () => startRefresh(() => router.refresh()), [router]);
  const show = (cardId: string | null) => {
    const next = views.find((v) => v.cardId === cardId);
    if (!next) return false;
    window.history.pushState(null, "", next.href);
    // Changing the address drops a refresh that's still loading (after an edit), so ask again.
    if (refreshing) refresh();
    return true;
  };

  return (
    <SwitchContext value={show}>
      {/* No key: the views share their layout, so the card picker keeps keyboard focus. */}
      <RefreshContext value={refresh}>{view?.content}</RefreshContext>
    </SwitchContext>
  );
}

export function useCardSwitch() {
  return useContext(SwitchContext);
}

/** A link to one card's view (or all cards) that switches in place when it can. */
export function CardLink({
  cardId,
  href,
  ...props
}: { cardId: string | null; href: string } & Omit<React.ComponentProps<typeof Link>, "href" | "onClick" | "prefetch">) {
  const show = useCardSwitch();
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onClick={(e) => {
        // Leave "open in a new tab" and the like to the browser.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (show(cardId)) e.preventDefault();
      }}
    />
  );
}
