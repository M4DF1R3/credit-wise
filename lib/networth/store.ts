import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText, dedupHash, encryptText, type Sealed } from "@/lib/crypto";
import { dedupDescription } from "@/lib/categorize/merchant";
import { getDataKey } from "@/lib/transactions/keys";
import { occurrenceIndexes } from "@/lib/transactions/validate";
import { isAccountKind, kindInfo, type AccountDetails, type AccountUpload, type BalanceEntry } from "./accounts";
import type { AccountHistory } from "./compute";

/**
 * Reads and writes the net worth tables. `supabase` must always be the user's
 * own client: RLS limits everything here to their rows.
 */

const PAGE = 1000; // PostgREST's default max rows per request
const INSERT_CHUNK = 500;

export type StoredBalance = BalanceEntry & { id: string };
export type StoredAccount = Omit<AccountHistory, "balances"> & { balances: StoredBalance[] };
export type StoredTransaction = { id: string; date: string; amount: number; description: string };
export type WriteResult = { ok: true } | { ok: false; error: string };
export type CreateResult = { ok: true; id: string } | { ok: false; error: string };
export type UploadResult = { ok: true; inserted: number; duplicates: number } | { ok: false; error: string };

type Row = Record<string, unknown>;

const sealedFrom = (row: Row, prefix: string): Sealed => ({
  ct: String(row[`${prefix}_ct`]),
  iv: String(row[`${prefix}_iv`]),
  tag: String(row[`${prefix}_tag`]),
});

const columns = (sealed: Sealed, prefix: string) => ({
  [`${prefix}_ct`]: sealed.ct,
  [`${prefix}_iv`]: sealed.iv,
  [`${prefix}_tag`]: sealed.tag,
});

/** Today in Canada's westernmost time zone, so the chart never shows a day that hasn't started for the user. */
export function canadaToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Vancouver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Every page of a query, or an error. `page` must give a stable order. */
async function readAll(
  page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { code?: string; message?: string } | null }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(`${error.code ?? ""} ${error.message ?? ""}`.trim());
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export type LoadedNetWorth = {
  accounts: StoredAccount[];
  /** The latest day to count: today, or a balance's date when the user's clock is ahead of Vancouver's. */
  today: string;
};

/**
 * All the user's accounts with their balances and transactions, oldest account
 * first. null when anything can't be read or decrypted: a missing account would
 * make the total wrong without saying so.
 */
export async function loadNetWorth(supabase: SupabaseClient, userId: string): Promise<LoadedNetWorth | null> {
  try {
    const [accountRows, balanceRows] = await Promise.all([
      readAll((a, b) =>
        supabase.from("accounts").select("id, kind, name_ct, name_iv, name_tag").order("created_at").order("id").range(a, b),
      ),
      readAll((a, b) =>
        supabase
          .from("account_balances")
          .select("id, account_id, as_of, balance_ct, balance_iv, balance_tag")
          .order("as_of", { ascending: false })
          .order("id")
          .range(a, b),
      ),
    ]);
    if (accountRows.length === 0) return { accounts: [], today: canadaToday() };

    const transactionRows = await readAll((a, b) =>
      supabase.from("account_transactions").select("account_id, posted_on, amount").order("posted_on").order("id").range(a, b),
    );
    const dek = await getDataKey(supabase, userId, { create: false });
    if (!dek) throw new Error("No encryption key");

    const accounts = accountRows.map((row): StoredAccount => {
      if (!isAccountKind(row.kind)) throw new Error("Unknown account kind");
      const { csv } = kindInfo(row.kind);
      return {
        id: String(row.id),
        kind: row.kind,
        name: decryptText(dek, sealedFrom(row, "name"), userId),
        balances: balanceRows
          .filter((b) => b.account_id === row.id)
          .map((b) => {
            const balance = Number(decryptText(dek, sealedFrom(b, "balance"), userId));
            if (!Number.isFinite(balance)) throw new Error("Malformed balance");
            return { id: String(b.id), date: String(b.as_of), balance };
          }),
        // If a chequing account is changed to, say, a debt, its old transactions stop counting.
        transactions: transactionRows
          .filter((t) => t.account_id === row.id && csv)
          .map((t) => ({ date: String(t.posted_on), amount: Number(t.amount) })),
      };
    });
    const latest = balanceRows.length > 0 ? String(balanceRows[0].as_of) : "";
    const today = canadaToday();
    return { accounts, today: latest > today ? latest : today };
  } catch (error) {
    console.error("net worth: loading failed:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

/** An account's latest transactions, decrypted. null when they can't be loaded. */
export async function loadAccountTransactions(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
  limit: number,
): Promise<StoredTransaction[] | null> {
  const { data, error } = await supabase
    .from("account_transactions")
    .select("id, posted_on, amount, description_ct, description_iv, description_tag")
    .eq("account_id", accountId)
    .order("posted_on", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) {
    console.error("net worth: loading transactions failed:", error.code, error.message);
    return null;
  }
  if (data.length === 0) return [];
  const dek = await getDataKey(supabase, userId, { create: false });
  return data.map((row: Row) => {
    let description = "(can't decrypt)";
    try {
      if (dek) description = decryptText(dek, sealedFrom(row, "description"), userId);
    } catch {
      // Leave the placeholder: a row that fails authentication is shown, not trusted.
    }
    return { id: String(row.id), date: String(row.posted_on), amount: Number(row.amount), description };
  });
}

function failed(step: string, error: { code?: string; message?: string }): { ok: false; error: string } {
  console.error(`net worth: ${step} failed:`, error.code, error.message);
  return { ok: false, error: "We couldn't save that. Please try again." };
}

const MISSING = { ok: false as const, error: "That account doesn't exist." };

/** Save an account's value on a day, replacing one already saved for that day. */
export async function saveBalance(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
  entry: BalanceEntry,
): Promise<WriteResult> {
  const dek = await getDataKey(supabase, userId, { create: true });
  if (!dek) return failed("reading the key", {});
  const sealed = encryptText(dek, entry.balance.toFixed(2), userId);
  const { error } = await supabase
    .from("account_balances")
    .upsert(
      { user_id: userId, account_id: accountId, as_of: entry.date, ...columns(sealed, "balance") },
      { onConflict: "account_id,as_of" },
    );
  return error ? failed("saving a balance", error) : { ok: true };
}

/** Add an account with its first balance. */
export async function createAccount(
  supabase: SupabaseClient,
  userId: string,
  details: AccountDetails,
  first: BalanceEntry,
): Promise<CreateResult> {
  const dek = await getDataKey(supabase, userId, { create: true });
  if (!dek) return failed("reading the key", {});
  const { data, error } = await supabase
    .from("accounts")
    .insert({ user_id: userId, kind: details.kind, ...columns(encryptText(dek, details.name, userId), "name") })
    .select("id")
    .single();
  if (error) return failed("adding an account", error);
  const id = String(data.id);
  const saved = await saveBalance(supabase, userId, id, first);
  if (!saved.ok) {
    // An account without a balance would count for nothing, so don't leave one behind.
    await supabase.from("accounts").delete().eq("id", id);
    return saved;
  }
  return { ok: true, id };
}

export async function renameAccount(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
  details: AccountDetails,
): Promise<WriteResult> {
  const dek = await getDataKey(supabase, userId, { create: false });
  if (!dek) return MISSING;
  const { data, error } = await supabase
    .from("accounts")
    .update({ kind: details.kind, ...columns(encryptText(dek, details.name, userId), "name") })
    .eq("id", accountId)
    .select("id");
  if (error) return failed("editing an account", error);
  return data.length > 0 ? { ok: true } : MISSING;
}

/** Delete an account with its balances and transactions, or a single balance or transaction. */
export async function deleteRow(
  supabase: SupabaseClient,
  table: "accounts" | "account_balances" | "account_transactions",
  id: string,
): Promise<WriteResult> {
  const { error } = await supabase.from(table).delete().eq("id", id);
  return error ? failed(`deleting from ${table}`, error) : { ok: true };
}

/** Delete a saved balance, unless it's the account's only one. */
export async function deleteBalance(supabase: SupabaseClient, accountId: string, balanceId: string): Promise<WriteResult> {
  const { data, error } = await supabase.from("account_balances").select("id").eq("account_id", accountId).limit(2);
  if (error) return failed("checking balances", error);
  if (data.length < 2) return { ok: false, error: "This is the account's only balance. Update it instead." };
  return deleteRow(supabase, "account_balances", balanceId);
}

/** Save an uploaded file's transactions, skipping ones already saved, then its closing balance if given. */
export async function saveAccountUpload(
  supabase: SupabaseClient,
  userId: string,
  upload: AccountUpload,
): Promise<UploadResult> {
  const { accountId, bankId, rows, closing } = upload;
  const { data: account, error: accountError } = await supabase.from("accounts").select("id").eq("id", accountId).maybeSingle();
  if (accountError) return failed("checking the account", accountError);
  if (!account) return MISSING;

  // Shares the card statements' limit of 20 saves an hour (enforced by this table's insert policy).
  const { error: batchError } = await supabase
    .from("import_batches")
    .insert({ user_id: userId, bank: bankId, row_count: rows.length });
  if (batchError?.code === "42501") {
    return { ok: false, error: "You've saved a lot of files in the last hour. Please wait a bit and try again." };
  }
  if (batchError) return failed("recording an upload", batchError);

  const dek = await getDataKey(supabase, userId, { create: true });
  if (!dek) return failed("reading the key", {});
  const keys = rows.map((r) => [r.date, r.amount.toFixed(2), dedupDescription(r.description)].join("|"));
  const occurrence = occurrenceIndexes(keys);
  const inserts = rows.map((r, i) => ({
    user_id: userId,
    account_id: accountId,
    posted_on: r.date,
    amount: r.amount,
    ...columns(encryptText(dek, r.description, userId), "description"),
    dedup_hash: dedupHash(dek, ["account", accountId, keys[i], occurrence[i]]),
  }));

  let inserted = 0;
  for (let i = 0; i < inserts.length; i += INSERT_CHUNK) {
    const { data, error } = await supabase
      .from("account_transactions")
      .upsert(inserts.slice(i, i + INSERT_CHUNK), { onConflict: "user_id,dedup_hash", ignoreDuplicates: true })
      .select("id");
    if (error) {
      failed("saving transactions", error);
      return { ok: false, error: "We couldn't save all of these transactions. Upload the same file again to finish." };
    }
    inserted += data.length;
  }
  if (closing) {
    const saved = await saveBalance(supabase, userId, accountId, closing);
    if (!saved.ok) {
      return { ok: false, error: "The transactions were saved, but the balance wasn't. Set it with Update balance." };
    }
  }
  return { ok: true, inserted, duplicates: rows.length - inserted };
}
