import { describe, expect, it } from "vitest";
import { defineCsvAdapter } from "./generic";

const rec = (o: Record<string, string>) => o;

describe("defineCsvAdapter", () => {
  const adapter = defineCsvAdapter({
    id: "x",
    name: "Example Bank",
    layout: { type: "header", required: ["Date", "Memo", "Debit", "Credit"] },
    date: "Date",
    dateOrder: "DMY",
    description: ["Memo", "Payee"],
    amount: { kind: "debitCredit", debit: "Debit", credit: "Credit" },
    card: "Card",
    skipRow: (get) => (get("Memo") === "OPENING BALANCE" ? "Balance row" : null),
  });

  it("matches headers case- and space-insensitively", () => {
    expect(adapter.detect([" date ", "MEMO", "debit", "Credit", "Other"], [])).toBe(true);
    expect(adapter.detect(["Date", "Memo", "Debit"], [])).toBe(false);
    expect(adapter.headerless).toBe(false);
  });

  it("reads by header name regardless of case in the file", () => {
    const tx = adapter.parse([rec({ DATE: "31/01/2026", memo: "SHOP", DEBIT: "5.00", credit: "", CARD: "****1234" })]);
    expect(tx).toEqual([{ date: "2026-01-31", amount: 5, description: "SHOP", bank: "Example Bank", cardLast4: "1234" }]);
  });

  it("treats credit as money back whatever its sign", () => {
    const tx = adapter.parse([
      rec({ Date: "1/1/2026", Memo: "A", Debit: "", Credit: "10" }),
      rec({ Date: "1/1/2026", Memo: "B", Debit: "", Credit: "-10" }),
    ]);
    expect(tx.map((t) => t.amount)).toEqual([-10, -10]);
  });

  it("uses skipRow and falls back across description columns", () => {
    const reasons: string[] = [];
    const tx = adapter.parse(
      [
        rec({ Date: "1/1/2026", Memo: "OPENING BALANCE", Debit: "1", Credit: "", Payee: "" }),
        rec({ Date: "1/1/2026", Memo: "", Debit: "1", Credit: "", Payee: "FALLBACK" }),
      ],
      { skip: (_r, reason) => reasons.push(reason) },
    );
    expect(reasons).toEqual(["Balance row"]);
    expect(tx[0].description).toBe("FALLBACK");
  });

  it("applies adjustAmount and never returns -0", () => {
    const a = defineCsvAdapter({
      id: "y",
      name: "Y",
      layout: { type: "header", required: ["d"] },
      date: "d",
      dateOrder: "YMD",
      description: "m",
      amount: { kind: "signed", column: "a", spendIs: "negative" },
      adjustAmount: (n, get) => (get("t") === "REFUND" ? -Math.abs(n) : n),
    });
    const tx = a.parse([rec({ d: "2026-01-01", m: "X", a: "-4", t: "REFUND" }), rec({ d: "2026-01-01", m: "X", a: "0", t: "" })]);
    expect(tx[0].amount).toBe(-4);
    expect(Object.is(tx[1].amount, 0)).toBe(true);
  });

  it("headerless detect needs the first row and most samples to match", () => {
    const h = defineCsvAdapter({
      id: "h",
      name: "H",
      layout: { type: "headerless", matches: (c) => c[0] === "ok" },
      date: 0,
      dateOrder: "YMD",
      description: 1,
      amount: { kind: "signed", column: 2, spendIs: "positive" },
    });
    expect(h.headerless).toBe(true);
    expect(h.detect(["ok"], [["ok"], ["junk"]])).toBe(true);
    expect(h.detect(["ok"], [["junk"], ["junk"], ["ok"]])).toBe(false);
    expect(h.detect(["no"], [["ok"]])).toBe(false);
  });
});
