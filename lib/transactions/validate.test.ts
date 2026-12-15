import { describe, expect, it } from "vitest";
import { MAX_NOTE, MAX_ROWS, occurrenceIndexes, validateCategoryChange, validateNoteChange, validateSaveRequest, validateTransactionId } from "./validate";

const card = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const other = "9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d";
const tx = { date: "2024-03-01", amount: 4.25, description: "TIM HORTONS #12", cardLast4: "1234" };

describe("validateSaveRequest", () => {
  it("accepts a valid statement and maps rows to cards", () => {
    const res = validateSaveRequest({
      bankId: "rbc",
      cardByLast4: { "1234": card, "5678": other },
      transactions: [tx, { ...tx, cardLast4: "5678", amount: -10.005 }],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.rows.map((r) => r.cardId)).toEqual([card, other]);
    expect(res.value.rows[1].amount).toBe(-10.01);
    expect(res.value.cardIds).toEqual([card, other]);
  });

  it("uses the '' card for rows without a card number", () => {
    const res = validateSaveRequest({
      bankId: "td",
      cardByLast4: { "": card },
      transactions: [{ date: "2024-03-01", amount: 1, description: "X" }],
    });
    expect(res.ok && res.value.rows[0].cardId).toBe(card);
  });

  it.each([
    ["unknown bank", { bankId: "nope" }],
    ["no card chosen", { cardByLast4: {} }],
    ["bad card id", { cardByLast4: { "1234": "not-a-uuid" } }],
    ["bad date", { transactions: [{ ...tx, date: "2024-02-30" }] }],
    ["date format", { transactions: [{ ...tx, date: "03/01/2024" }] }],
    ["NaN amount", { transactions: [{ ...tx, amount: Number.NaN }] }],
    ["huge amount", { transactions: [{ ...tx, amount: 5e6 }] }],
    ["string amount", { transactions: [{ ...tx, amount: "4.25" }] }],
    ["empty description", { transactions: [{ ...tx, description: "   " }] }],
    ["full card number", { transactions: [{ ...tx, cardLast4: "4500123412341234" }] }],
    ["no rows", { transactions: [] }],
    ["too many rows", { transactions: Array(MAX_ROWS + 1).fill(tx) }],
  ])("refuses %s", (_, patch) => {
    expect(validateSaveRequest({ bankId: "rbc", cardByLast4: { "1234": card }, transactions: [tx], ...patch }).ok).toBe(
      false,
    );
  });

  it("refuses non-objects", () => {
    expect(validateSaveRequest(null).ok).toBe(false);
    expect(validateSaveRequest("x").ok).toBe(false);
  });

  it("trims long descriptions", () => {
    const res = validateSaveRequest({
      bankId: "rbc",
      cardByLast4: { "1234": card },
      transactions: [{ ...tx, description: "A".repeat(1000) }],
    });
    expect(res.ok && res.value.rows[0].description.length).toBe(300);
  });
});

describe("occurrenceIndexes", () => {
  it("numbers repeats of the same key", () => {
    expect(occurrenceIndexes(["a", "b", "a", "a", "b"])).toEqual([0, 0, 1, 2, 1]);
  });
});

describe("validateCategoryChange", () => {
  it("accepts a transaction id and a known category", () => {
    expect(validateCategoryChange({ transactionId: card, categoryId: "groceries" })).toEqual({
      ok: true,
      value: { transactionId: card, categoryId: "groceries" },
    });
  });
  it.each([
    ["no input", null],
    ["bad id", { transactionId: "1; drop table", categoryId: "groceries" }],
    ["unknown category", { transactionId: card, categoryId: "casino" }],
    ["missing category", { transactionId: card }],
  ])("refuses %s", (_, input) => {
    expect(validateCategoryChange(input).ok).toBe(false);
  });
});

describe("validateNoteChange", () => {
  const id = "0b7e7a52-5f0e-4a49-9d3a-2a4f2c9f9b11";
  it("trims and keeps newlines", () => {
    expect(validateNoteChange({ transactionId: id, note: "  split with Sam\r\nowes $20  " })).toEqual({
      ok: true,
      value: { transactionId: id, note: "split with Sam\nowes $20" },
    });
  });
  it("allows an empty note (clears it)", () => {
    expect(validateNoteChange({ transactionId: id, note: "   " })).toEqual({ ok: true, value: { transactionId: id, note: "" } });
  });
  it("strips control characters", () => {
    const r = validateNoteChange({ transactionId: id, note: "a\u0000b\u0007c" });
    expect(r.ok && r.value.note).toBe("abc");
  });
  it("rejects long notes, bad ids and non-strings", () => {
    expect(validateNoteChange({ transactionId: id, note: "x".repeat(MAX_NOTE + 1) }).ok).toBe(false);
    expect(validateNoteChange({ transactionId: "nope", note: "hi" }).ok).toBe(false);
    expect(validateNoteChange({ transactionId: id, note: 5 }).ok).toBe(false);
  });
});

describe("validateTransactionId", () => {
  it("accepts a UUID and rejects anything else", () => {
    const id = "0b7e7a52-5f0e-4a49-9d3a-2a4f2c9f9b11";
    expect(validateTransactionId({ transactionId: id })).toEqual({ ok: true, value: id });
    expect(validateTransactionId({ transactionId: "1; drop table" }).ok).toBe(false);
    expect(validateTransactionId(null).ok).toBe(false);
  });
});
