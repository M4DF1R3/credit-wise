"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext } from "react";

/** Lets a page provide its own way to reload its server data. */
export const RefreshContext = createContext<(() => void) | null>(null);

/** Reload the page's server data after an edit. */
export function useRefresh(): () => void {
  const router = useRouter();
  return useContext(RefreshContext) ?? router.refresh;
}
