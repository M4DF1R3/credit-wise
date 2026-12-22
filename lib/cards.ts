/**
 * A user's credit cards, as shown in the upload card picker.
 *
 * Only the issuer, the network and the last 4 digits are ever stored. Never
 * accept or keep a full card number. The table is `public.cards`
 * (supabase/migrations/0002_cards.sql), own-rows-only under RLS.
 */

/** Canadian card issuers. Ids of banks we have a CSV adapter for match the adapter id. */
export const ISSUERS = [
  { id: "amex", name: "American Express" },
  { id: "bmo", name: "BMO" },
  { id: "ctfs", name: "Canadian Tire Triangle" },
  { id: "cibc", name: "CIBC" },
  { id: "desjardins", name: "Desjardins" },
  { id: "mbna", name: "MBNA" },
  { id: "national-bank", name: "National Bank" },
  { id: "neo", name: "Neo Financial" },
  { id: "pc-financial", name: "PC Financial" },
  { id: "rbc", name: "RBC Royal Bank" },
  { id: "rogers", name: "Rogers Bank" },
  { id: "scotiabank", name: "Scotiabank" },
  { id: "simplii", name: "Simplii Financial" },
  { id: "tangerine", name: "Tangerine" },
  { id: "td", name: "TD" },
  { id: "other", name: "Other" },
] as const;

export const NETWORKS = [
  { id: "visa", name: "Visa" },
  { id: "mastercard", name: "Mastercard" },
  { id: "amex", name: "American Express" },
] as const;

export type IssuerId = (typeof ISSUERS)[number]["id"];
export type NetworkId = (typeof NETWORKS)[number]["id"];

export type NewCard = { issuer: IssuerId; network: NetworkId; last4: string };
export type UserCard = NewCard & { id: string };

const issuerNames = new Map<string, string>(ISSUERS.map((i) => [i.id, i.name]));
const networkNames = new Map<string, string>(NETWORKS.map((n) => [n.id, n.name]));

export function isIssuerId(value: unknown): value is IssuerId {
  return typeof value === "string" && issuerNames.has(value);
}

export function isNetworkId(value: unknown): value is NetworkId {
  return typeof value === "string" && networkNames.has(value);
}

/** A card row id (Postgres uuid). */
export function isCardId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** Exactly four digits. */
export function isLast4(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{4}$/.test(value);
}

/** "TD" from "td". */
export function issuerName(id: string): string {
  return issuerNames.get(id) ?? id;
}

/** "Visa" from "visa". */
export function networkName(id: string): string {
  return networkNames.get(id) ?? id;
}

/** "TD Visa •••• 1234", or "American Express •••• 1234" when issuer and network say the same thing. */
export function cardLabel(card: NewCard): string {
  const issuer = issuerName(card.issuer);
  const network = networkName(card.network);
  const name = card.issuer === "other" ? network : issuer === network ? issuer : `${issuer} ${network}`;
  return `${name} •••• ${card.last4}`;
}

/** Cards in the picker's order: by issuer name, then network, then last 4. */
export function sortCards<T extends NewCard>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => cardLabel(a).localeCompare(cardLabel(b), "en-CA"));
}

/**
 * Check a new card from the form. The last 4 must be exactly four digits: a
 * longer number is refused rather than trimmed, so a full card number never
 * gets past this point by accident.
 */
export function validateNewCard(input: unknown): { ok: true; card: NewCard } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "Missing card details." };
  const { issuer, network, last4 } = input as Record<string, unknown>;
  if (!isIssuerId(issuer)) return { ok: false, error: "Choose the bank that issued the card." };
  if (!isNetworkId(network)) return { ok: false, error: "Choose Visa, Mastercard or American Express." };
  const digits = typeof last4 === "string" ? last4.trim() : "";
  if (!isLast4(digits)) return { ok: false, error: "Enter only the last 4 digits of the card." };
  return { ok: true, card: { issuer, network, last4: digits } };
}

/** Turn a database row into a UserCard, or null if it doesn't look like one. */
export function toUserCard(row: unknown): UserCard | null {
  if (typeof row !== "object" || row === null) return null;
  const { id } = row as Record<string, unknown>;
  const checked = validateNewCard(row);
  if (typeof id !== "string" || !checked.ok) return null;
  return { id, ...checked.card };
}

/** What the statement tells us about its card. */
export type CardHint = { bankId: string; last4?: string };

/**
 * The card to preselect for a statement (or one group of its rows), and a
 * draft for the "add a new card" form.
 *
 * - With a last 4 from the file: the user's card from the same issuer with
 *   those digits. Nothing is guessed when there's no such card.
 * - Without one (TD, MBNA, …): the user's only card from that issuer, if they
 *   have exactly one.
 */
export function suggestCard(
  cards: readonly UserCard[],
  hint: CardHint,
): { cardId: string | null; draft: { issuer: IssuerId | ""; last4: string } } {
  const sameIssuer = cards.filter((c) => c.issuer === hint.bankId);
  let match: UserCard | undefined;
  if (hint.last4) match = sameIssuer.find((c) => c.last4 === hint.last4);
  else if (sameIssuer.length === 1) match = sameIssuer[0];

  return {
    cardId: match?.id ?? null,
    draft: { issuer: isIssuerId(hint.bankId) ? hint.bankId : "", last4: hint.last4 ?? "" },
  };
}

/**
 * Split a statement's rows by the last 4 digits the file gives, so a file
 * holding several cards (RBC exports can) gets one picker per card. Rows with
 * no card number form a single group with last4 undefined. Groups keep the
 * order they first appear in.
 */
export function groupByCard<T extends { cardLast4?: string }>(
  transactions: readonly T[],
): { key: string; last4?: string; count: number }[] {
  const groups = new Map<string, { key: string; last4?: string; count: number }>();
  for (const t of transactions) {
    const key = t.cardLast4 ?? "";
    const g = groups.get(key);
    if (g) g.count++;
    else groups.set(key, { key, last4: t.cardLast4, count: 1 });
  }
  return [...groups.values()];
}
