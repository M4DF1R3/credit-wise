"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { validateAccount, validateAccountUpload, validateBalance } from "@/lib/networth/accounts";
import {
  createAccount,
  deleteBalance,
  deleteRow,
  renameAccount,
  saveAccountUpload,
  saveBalance,
  type CreateResult,
  type UploadResult,
  type WriteResult,
} from "@/lib/networth/store";
import { accountBankIds } from "@/lib/parsers/accounts/registry";
import { isUuid } from "@/lib/transactions/validate";

/** Server actions for net worth. Everything the browser sends is re-validated; RLS keeps rows the user's own. */

const UNKNOWN = { ok: false as const, error: "That account doesn't exist." };
/** UTC, so it's never behind the user's own date in Canada. */
const utcToday = () => new Date().toISOString().slice(0, 10);

async function run<T extends { ok: boolean }>(
  work: (supabase: SupabaseClient, userId: string) => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { ok: false, error: "Sign in to track your net worth." };
  try {
    const result = await work(supabase, userId);
    revalidatePath("/net-worth", "layout");
    revalidatePath("/dashboard");
    return result;
  } catch (error) {
    // Never log balances or names; the message names only the step that failed.
    console.error("net worth: failed", error instanceof Error ? error.message : "unknown error");
    return { ok: false, error: "We couldn't save that. Please try again." };
  }
}

export async function addAccount(details: unknown, balance: unknown): Promise<CreateResult> {
  const account = validateAccount(details);
  if (!account.ok) return account;
  const first = validateBalance(balance, utcToday());
  if (!first.ok) return first;
  return run((supabase, userId) => createAccount(supabase, userId, account.value, first.value));
}

export async function editAccount(accountId: unknown, details: unknown): Promise<WriteResult> {
  if (!isUuid(accountId)) return UNKNOWN;
  const account = validateAccount(details);
  if (!account.ok) return account;
  return run((supabase, userId) => renameAccount(supabase, userId, accountId, account.value));
}

export async function removeAccount(accountId: unknown): Promise<WriteResult> {
  if (!isUuid(accountId)) return UNKNOWN;
  return run((supabase) => deleteRow(supabase, "accounts", accountId));
}

export async function updateBalance(accountId: unknown, balance: unknown): Promise<WriteResult> {
  if (!isUuid(accountId)) return UNKNOWN;
  const entry = validateBalance(balance, utcToday());
  if (!entry.ok) return entry;
  return run((supabase, userId) => saveBalance(supabase, userId, accountId, entry.value));
}

export async function removeBalance(accountId: unknown, balanceId: unknown): Promise<WriteResult> {
  if (!isUuid(accountId) || !isUuid(balanceId)) return UNKNOWN;
  return run((supabase) => deleteBalance(supabase, accountId, balanceId));
}

export async function removeAccountTransaction(transactionId: unknown): Promise<WriteResult> {
  if (!isUuid(transactionId)) return { ok: false, error: "That transaction doesn't exist." };
  return run((supabase) => deleteRow(supabase, "account_transactions", transactionId));
}

export async function uploadAccountTransactions(input: unknown): Promise<UploadResult> {
  const upload = validateAccountUpload(input, accountBankIds, utcToday());
  if (!upload.ok) return upload;
  return run((supabase, userId) => saveAccountUpload(supabase, userId, upload.value));
}
