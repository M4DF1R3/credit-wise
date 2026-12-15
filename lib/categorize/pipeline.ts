import type { CategoryId } from "./categories";
import { ruleCategory } from "./rules";

/** Where a transaction's category came from (stored in transactions.category_source). */
export type CategorySource = "override" | "cache" | "rule" | "ai" | "none";

export type Resolution = { category: CategoryId | null; source: CategorySource };

/**
 * Resolve categories for unique merchant keys, in the order CLAUDE.md sets:
 * 1. the user's own override, 2. the shared cache, 3. keyword rules.
 * What's left is returned as `unknown`, for the Claude API. Pure.
 */
export function resolveLocally(
  keys: Iterable<string>,
  lookups: { overrides: ReadonlyMap<string, CategoryId>; cache: ReadonlyMap<string, CategoryId> },
): { resolved: Map<string, Resolution>; unknown: string[] } {
  const resolved = new Map<string, Resolution>();
  const unknown: string[] = [];
  for (const key of new Set(keys)) {
    const override = lookups.overrides.get(key);
    const cached = lookups.cache.get(key);
    const rule = ruleCategory(key);
    if (override) resolved.set(key, { category: override, source: "override" });
    else if (cached) resolved.set(key, { category: cached, source: "cache" });
    else if (rule) resolved.set(key, { category: rule, source: "rule" });
    else if (key === "") resolved.set(key, { category: null, source: "none" });
    else unknown.push(key);
  }
  return { resolved, unknown };
}

/** Fill in the Claude API's answers; anything it didn't answer stays uncategorized. */
export function applyAiResults(
  resolved: Map<string, Resolution>,
  unknown: readonly string[],
  ai: ReadonlyMap<string, CategoryId>,
): Map<string, Resolution> {
  const out = new Map(resolved);
  for (const key of unknown) {
    const category = ai.get(key);
    out.set(key, category ? { category, source: "ai" } : { category: null, source: "none" });
  }
  return out;
}
