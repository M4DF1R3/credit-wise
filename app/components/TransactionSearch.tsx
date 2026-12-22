"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * Search box in the top bar, filtering the transaction table on the page.
 * It runs in the browser on rows already loaded: merchant names never go in a
 * URL or to the server.
 */
type Search = { query: string; setQuery(q: string): void; register(): () => void; available: boolean };

const SearchContext = createContext<Search>({ query: "", setQuery() {}, register: () => () => {}, available: false });

export function TransactionSearchProvider({ children }: { children: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const [tables, setTables] = useState(0);
  const register = useCallback(() => {
    setTables((n) => n + 1);
    return () => setTables((n) => n - 1);
  }, []);
  const value = useMemo(() => ({ query, setQuery, register, available: tables > 0 }), [query, register, tables]);
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

/** What to filter by, for a table that wants the top bar's search box ("" when it doesn't). */
export function useTransactionSearch(enabled: boolean): string {
  const { query, register } = useContext(SearchContext);
  useEffect(() => (enabled ? register() : undefined), [enabled, register]);
  return enabled ? query.trim().toLowerCase() : "";
}

/** The box itself. Hidden on pages with no searchable table. */
export function TransactionSearchBox() {
  const { query, setQuery, available } = useContext(SearchContext);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!available) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [available]);

  if (!available) return null;
  const showTable = () => document.getElementById("transactions")?.scrollIntoView({ block: "start" });
  return (
    <div className="search" role="search">
      <Icon name="search" size={16} />
      <input
        ref={input}
        type="search"
        aria-label="Search transactions"
        placeholder="Search transactions"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          // The table is further down the page: bring it into view when a search starts.
          if (!query && e.target.value) showTable();
          setQuery(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") showTable();
          if (e.key === "Escape") setQuery("");
        }}
      />
      <kbd>Ctrl K</kbd>
    </div>
  );
}
