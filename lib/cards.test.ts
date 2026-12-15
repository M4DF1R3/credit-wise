import { describe, expect, it } from "vitest";
import { adapters } from "./parsers/registry";
import {
  ISSUERS,
  cardLabel,
  groupByCard,
  isCardId,
  isIssuerId,
  sortCards,
  suggestCard,
  toUserCard,
  validateNewCard,
  type UserCard,
} from "./cards";

const card = (id: string, issuer: UserCard["issuer"], network: UserCard["network"], last4: string): UserCard => ({
  id,
  issuer,
  network,
  last4,
});

describe("ISSUERS", () => {
  it("includes every bank we can parse, under the adapter's id", () => {
    for (const a of adapters) expect(isIssuerId(a.id), a.id).toBe(true);
  });

  it("has unique ids", () => {
    expect(new Set(ISSUERS.map((i) => i.id)).size).toBe(ISSUERS.length);
  });
});

describe("cardLabel", () => {
  it("joins issuer, network and last 4", () => {
    expect(cardLabel({ issuer: "td", network: "visa", last4: "1234" })).toBe("TD Visa •••• 1234");
  });

  it("doesn't repeat American Express", () => {
    expect(cardLabel({ issuer: "amex", network: "amex", last4: "0005" })).toBe("American Express •••• 0005");
  });

  it("drops the issuer for Other", () => {
    expect(cardLabel({ issuer: "other", network: "mastercard", last4: "9999" })).toBe("Mastercard •••• 9999");
  });
});

describe("sortCards", () => {
  it("orders by label", () => {
    const sorted = sortCards([card("1", "td", "visa", "2222"), card("2", "cibc", "visa", "1111"), card("3", "td", "visa", "0001")]);
    expect(sorted.map((c) => c.id)).toEqual(["2", "3", "1"]);
  });
});

describe("validateNewCard", () => {
  it("accepts a well-formed card and trims the digits", () => {
    expect(validateNewCard({ issuer: "td", network: "visa", last4: " 1234 " })).toEqual({
      ok: true,
      card: { issuer: "td", network: "visa", last4: "1234" },
    });
  });

  it.each([
    ["full card number", { issuer: "td", network: "visa", last4: "4510123412341234" }],
    ["five digits", { issuer: "td", network: "visa", last4: "12345" }],
    ["letters", { issuer: "td", network: "visa", last4: "12a4" }],
    ["masked", { issuer: "td", network: "visa", last4: "**34" }],
    ["unknown issuer", { issuer: "acme", network: "visa", last4: "1234" }],
    ["unknown network", { issuer: "td", network: "discover", last4: "1234" }],
    ["not an object", "td visa 1234"],
    ["null", null],
  ])("refuses %s", (_, input) => {
    expect(validateNewCard(input).ok).toBe(false);
  });
});

describe("toUserCard", () => {
  it("reads a database row", () => {
    expect(toUserCard({ id: "abc", issuer: "rbc", network: "visa", last4: "0001", user_id: "u" })).toEqual(
      card("abc", "rbc", "visa", "0001"),
    );
  });

  it("drops a malformed row", () => {
    expect(toUserCard({ id: "abc", issuer: "rbc", network: "visa", last4: "1" })).toBeNull();
    expect(toUserCard({ issuer: "rbc", network: "visa", last4: "0001" })).toBeNull();
  });
});

describe("suggestCard", () => {
  const cards = [
    card("td1", "td", "visa", "1111"),
    card("cibc1", "cibc", "visa", "0001"),
    card("cibc2", "cibc", "mastercard", "0002"),
    card("rbc1", "rbc", "visa", "0001"),
  ];

  it("matches issuer and last 4 from the file", () => {
    expect(suggestCard(cards, { bankId: "cibc", last4: "0002" }).cardId).toBe("cibc2");
    expect(suggestCard(cards, { bankId: "rbc", last4: "0001" }).cardId).toBe("rbc1");
  });

  it("doesn't guess when the last 4 matches no card from that issuer", () => {
    const s = suggestCard(cards, { bankId: "cibc", last4: "9999" });
    expect(s.cardId).toBeNull();
    expect(s.draft).toEqual({ issuer: "cibc", last4: "9999" });
  });

  it("picks the only card from that issuer when the file has no card number", () => {
    expect(suggestCard(cards, { bankId: "td" }).cardId).toBe("td1");
  });

  it("doesn't guess between several cards from that issuer", () => {
    expect(suggestCard(cards, { bankId: "cibc" }).cardId).toBeNull();
  });

  it("prefills the bank for a new card", () => {
    expect(suggestCard([], { bankId: "mbna" })).toEqual({ cardId: null, draft: { issuer: "mbna", last4: "" } });
  });
});

describe("groupByCard", () => {
  it("groups rows by last 4 in order of appearance", () => {
    const rows = [{ cardLast4: "0002" }, { cardLast4: "0001" }, { cardLast4: "0002" }, {}];
    expect(groupByCard(rows)).toEqual([
      { key: "0002", last4: "0002", count: 2 },
      { key: "0001", last4: "0001", count: 1 },
      { key: "", last4: undefined, count: 1 },
    ]);
  });

  it("puts a file with no card numbers in one group", () => {
    expect(groupByCard([{}, {}])).toEqual([{ key: "", last4: undefined, count: 2 }]);
  });
});

describe("isCardId", () => {
  it("accepts a uuid", () => {
    expect(isCardId("3f2b8c1e-9d4a-4c2b-8e1f-0a1b2c3d4e5f")).toBe(true);
  });

  it.each(["", "1", "3f2b8c1e-9d4a-4c2b-8e1f-0a1b2c3d4e5", "' or 1=1 --", 42, null])("refuses %s", (v) => {
    expect(isCardId(v)).toBe(false);
  });
});
