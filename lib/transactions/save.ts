import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { encryptText, dedupHash, getMasterKey, merchantHash } from "@/lib/crypto";
import { isCategoryId, savedCategory, type CategoryId } from "@/lib/categorize/categories";
import { categorizeWithClaude, claudeConfigured } from "@/lib/categorize/claude";
import {
  dedupDescription,
  hasMerchantCategory,
  merchantKey,
  transactionKind,
  type TransactionKind,
} from "@/lib/categorize/merchant";
import { applyAiResults, resolveLocally, type CategorySource } from "@/lib/categorize/pipeline";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDataKey } from "./keys";
import type { SavedTransaction } from "./types";
import { occurrenceIndexes, type ValidSaveRequest } from "./validate";

export type SaveSummary = {
  inserted: number;
  /** Rows already saved from an earlier upload. */
  duplicates: number;
  /** How the inserted rows got their category. "kind" = payments, rewards, fees and interest. */
  bySource: Record<CategorySource | "kind", number>;
  /** False when the Claude API (or the shared cache) isn't configured on the server. */
  aiAvailable: boolean;
  /** The newly saved rows (up to MAX_RETURNED), so the user can fix categories right away. */
  saved: SavedTransaction[];
};

/** Rows sent back to the browser after a save. The rest are on the dashboard. */
export const MAX_RETURNED = 500;

export type SaveResult = { ok: true; summary: SaveSummary } | { ok: false; error: string };

const IN_CHUNK = 100;
const INSERT_CHUNK = 500;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** merchant_hash → category from a table, looked up in chunks to keep URLs short. */
async function lookup(
  client: SupabaseClient,
  table: "merchant_overrides" | "merchant_category_cache",
  hashes: string[],
): Promise<Map<string, CategoryId>> {
  const out = new Map<string, CategoryId>();
  for (const part of chunks(hashes, IN_CHUNK)) {
    const { data, error } = await client.from(table).select("merchant_hash, category_id").in("merchant_hash", part);
    if (error) throw new Error(`Couldn't read ${table}`);
    for (const row of data ?? []) {
      const category = savedCategory(row.category_id);
      if (typeof row.merchant_hash === "string" && isCategoryId(category)) out.set(row.merchant_hash, category);
    }
  }
  return out;
}

/**
 * Save a validated statement for the signed-in user.
 * `supabase` must be the user's own client (RLS applies to every row written).
 */
export async function saveTransactions(
  supabase: SupabaseClient,
  userId: string,
  request: ValidSaveRequest,
): Promise<SaveResult> {
  // The cards must be the user's own. RLS only returns their rows.
  const { data: cards, error: cardsError } = await supabase.from("cards").select("id").in("id", request.cardIds);
  if (cardsError) return { ok: false, error: "We couldn't check your cards. Please try again." };
  if ((cards ?? []).length !== request.cardIds.length) {
    return { ok: false, error: "One of the chosen cards no longer exists. Choose the card again." };
  }

  // One row per save; the insert policy also rate-limits saves per hour.
  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({ user_id: userId, bank: request.bankId, row_count: request.rows.length })
    .select("id")
    .single();
  if (batchError || !batch) {
    if (batchError?.code === "42501") {
      return { ok: false, error: "You've saved a lot of statements in the last hour. Please wait a bit and try again." };
    }
    return { ok: false, error: "We couldn't save this statement. Please try again." };
  }

  const master = getMasterKey();
  const dek = await getDataKey(supabase, userId, { create: true });
  if (!dek) return { ok: false, error: "We couldn't set up encryption for your account. Please try again." };

  // Work out each row's kind and merchant.
  const rows = request.rows.map((r) => {
    const kind: TransactionKind = transactionKind(r.description, r.amount);
    const key = merchantKey(r.description);
    return { ...r, kind, key, hash: key ? merchantHash(master, key) : null };
  });

  // Categorize unique merchants: override → shared cache → rules → Claude.
  const keyByHash = new Map<string, string>();
  for (const r of rows) if (r.hash && hasMerchantCategory(r.kind)) keyByHash.set(r.hash, r.key);
  const hashes = [...keyByHash.keys()];
  const byKey = (m: Map<string, CategoryId>) =>
    new Map([...m].flatMap(([h, c]) => (keyByHash.has(h) ? [[keyByHash.get(h)!, c] as const] : [])));

  const admin = createAdminClient();
  const overrides = byKey(await lookup(supabase, "merchant_overrides", hashes));
  const cache = admin ? byKey(await lookup(admin, "merchant_category_cache", hashes)) : new Map<string, CategoryId>();
  const local = resolveLocally(keyByHash.values(), { overrides, cache });

  // Claude only runs when its results can be cached, so each merchant is sent at most once.
  const aiAvailable = Boolean(admin) && claudeConfigured();
  let resolutions = local.resolved;
  if (aiAvailable && local.unknown.length > 0) {
    const ai = await categorizeWithClaude(local.unknown);
    resolutions = applyAiResults(local.resolved, local.unknown, ai);
    if (admin && ai.size > 0) {
      const cacheRows = [...ai].map(([key, category_id]) => ({
        merchant_hash: merchantHash(master, key),
        category_id,
        source: "ai",
      }));
      const { error } = await admin
        .from("merchant_category_cache")
        .upsert(cacheRows, { onConflict: "merchant_hash", ignoreDuplicates: true });
      if (error) console.error("categorize: couldn't write the category cache");
    }
  } else {
    resolutions = applyAiResults(local.resolved, local.unknown, new Map());
  }

  // Build the rows to insert.
  const dedupKeys = rows.map((r) => [r.date, r.amount.toFixed(2), dedupDescription(r.description)].join("|"));
  const occurrence = occurrenceIndexes(dedupKeys);
  const bySourceAll: Record<string, CategorySource | "kind"> = {};
  const shownByHash = new Map<string, Omit<SavedTransaction, "id">>();
  const inserts = rows.map((r, i) => {
    let category_id: CategoryId | null = null;
    let category_source: CategorySource | "kind" = "kind";
    if (hasMerchantCategory(r.kind)) {
      const res = resolutions.get(r.key) ?? { category: null, source: "none" as const };
      category_id = res.category;
      category_source = res.source;
    } else if (r.kind === "fee" || r.kind === "interest") {
      category_id = "fees_interest";
    }
    const desc = encryptText(dek, r.description, userId);
    const dedup_hash = dedupHash(dek, [dedupKeys[i], occurrence[i]]);
    bySourceAll[dedup_hash] = category_source;
    shownByHash.set(dedup_hash, {
      date: r.date,
      amount: r.amount,
      kind: r.kind,
      categoryId: category_id,
      description: r.description,
    });
    return {
      user_id: userId,
      card_id: r.cardId,
      import_batch_id: batch.id,
      posted_on: r.date,
      amount: r.amount,
      kind: r.kind,
      category_id,
      category_source,
      merchant_hash: r.hash,
      description_ct: desc.ct,
      description_iv: desc.iv,
      description_tag: desc.tag,
      dedup_hash,
    };
  });

  const bySource: SaveSummary["bySource"] = { override: 0, cache: 0, rule: 0, ai: 0, kind: 0, none: 0 };
  let inserted = 0;
  const saved: SavedTransaction[] = [];
  for (const part of chunks(inserts, INSERT_CHUNK)) {
    const { data, error } = await supabase
      .from("transactions")
      .upsert(part, { onConflict: "user_id,dedup_hash", ignoreDuplicates: true })
      .select("id, dedup_hash");
    if (error) {
      console.error(`save: insert failed (${error.code})`);
      return {
        ok: false,
        error:
          inserted > 0
            ? `We saved ${inserted} transactions, then hit an error. Upload the same file again to save the rest.`
            : "We couldn't save these transactions. Please try again.",
      };
    }
    for (const row of data ?? []) {
      inserted++;
      const source = bySourceAll[row.dedup_hash as string];
      if (source) bySource[source]++;
      const shown = shownByHash.get(row.dedup_hash as string);
      if (shown && saved.length < MAX_RETURNED) saved.push({ id: String(row.id), ...shown });
    }
  }

  return { ok: true, summary: { inserted, duplicates: inserts.length - inserted, bySource, aiAvailable, saved } };
}
