"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo } from "react";
import type { SavedTransaction } from "@/lib/transactions/types";

/** What a page does with its own copy of the transactions after a saved edit. */
export type TransactionEdits = {
  update(ids: ReadonlySet<string>, change: Partial<Pick<SavedTransaction, "categoryId" | "note">>): void;
  remove(id: string): void;
};

/** Lets a page that holds transactions in the browser apply edits to them. */
export const TransactionEditsContext = createContext<TransactionEdits | null>(null);

/** Tell the page about a saved edit. Pages that don't hold transactions reload their server data. */
export function useTransactionEdits(): TransactionEdits {
  const router = useRouter();
  const edits = useContext(TransactionEditsContext);
  return useMemo(() => edits ?? { update: () => router.refresh(), remove: () => router.refresh() }, [edits, router]);
}
