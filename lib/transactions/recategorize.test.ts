import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { recategorize } from "./recategorize";

type Call = { table: string; op: string; args: unknown[] };

/**
 * A minimal stand-in for the Supabase query builder: records each call chain
 * and answers from `answers[table:op]`.
 */
function fakeSupabase(answers: Record<string, { data?: unknown; error?: unknown }>) {
  const calls: Call[][] = [];
  const client = {
    from(table: string) {
      const chain: Call[] = [];
      calls.push(chain);
      let op = "select";
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "update", "upsert", "eq", "in", "maybeSingle"]) {
        builder[method] = (...args: unknown[]) => {
          if (method === "update" || method === "upsert") op = method;
          chain.push({ table, op: method, args });
          return builder;
        };
      }
      builder.then = (resolve: (v: unknown) => void) =>
        resolve({ data: null, error: null, ...answers[`${table}:${op}`] });
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const user = "00000000-0000-4000-8000-00000000000a";
const txId = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";

describe("recategorize", () => {
  it("saves an override for the merchant and updates its purchases and refunds", async () => {
    const { client, calls } = fakeSupabase({
      "transactions:select": { data: { id: txId, kind: "purchase", merchant_hash: "h1" } },
      "transactions:update": { data: [{ id: txId }, { id: "other" }] },
    });
    const res = await recategorize(client, user, txId, "groceries");
    expect(res).toEqual({ ok: true, categoryId: "groceries", updatedIds: [txId, "other"], merchantWide: true });

    const upsert = calls.flat().find((c) => c.op === "upsert");
    expect(upsert?.table).toBe("merchant_overrides");
    expect(upsert?.args[0]).toMatchObject({ user_id: user, merchant_hash: "h1", category_id: "groceries" });

    const update = calls.find((chain) => chain.some((c) => c.op === "update"))!;
    expect(update.find((c) => c.op === "update")?.args[0]).toEqual({
      category_id: "groceries",
      category_source: "override",
    });
    expect(update.find((c) => c.op === "eq")?.args).toEqual(["merchant_hash", "h1"]);
    expect(update.find((c) => c.op === "in")?.args).toEqual(["kind", ["purchase", "refund"]]);
  });

  it("updates only that row when the merchant name was empty", async () => {
    const { client, calls } = fakeSupabase({
      "transactions:select": { data: { id: txId, kind: "refund", merchant_hash: null } },
    });
    const res = await recategorize(client, user, txId, "health");
    expect(res).toEqual({ ok: true, categoryId: "health", updatedIds: [txId], merchantWide: false });
    expect(calls.flat().some((c) => c.op === "upsert")).toBe(false);
    const update = calls.find((chain) => chain.some((c) => c.op === "update"))!;
    expect(update.find((c) => c.op === "eq")?.args).toEqual(["id", txId]);
  });

  it("refuses payments and missing rows", async () => {
    const payment = fakeSupabase({ "transactions:select": { data: { id: txId, kind: "payment", merchant_hash: "h" } } });
    expect((await recategorize(payment.client, user, txId, "groceries")).ok).toBe(false);
    expect(payment.calls.flat().some((c) => c.op === "update" || c.op === "upsert")).toBe(false);

    const missing = fakeSupabase({});
    expect(await recategorize(missing.client, user, txId, "groceries")).toEqual({
      ok: false,
      error: "That transaction no longer exists.",
    });
  });

  it("reports a failed override without updating transactions", async () => {
    const { client, calls } = fakeSupabase({
      "transactions:select": { data: { id: txId, kind: "purchase", merchant_hash: "h1" } },
      "merchant_overrides:upsert": { error: { code: "42501" } },
    });
    expect((await recategorize(client, user, txId, "groceries")).ok).toBe(false);
    expect(calls.flat().some((c) => c.op === "update")).toBe(false);
  });
});
