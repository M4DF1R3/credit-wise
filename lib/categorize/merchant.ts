/**
 * Merchant text helpers. Pure functions.
 *
 * Statement descriptions carry noise that changes between visits to the same
 * merchant ("TIM HORTONS #1234 TORONTO ON"). merchantKey() strips that noise so
 * the category cache, user overrides and the Claude API all see one string per
 * merchant, and so fewer details about the purchase leave the server.
 */

const PROVINCES = new Set(["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"]);

/** Uppercase, accents removed, whitespace collapsed. */
function fold(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The cache key for a merchant: uppercase, no accents, no store or reference
 * numbers, no trailing province code, no punctuation other than & and '.
 * Returns "" when nothing is left (a description that was only numbers).
 */
export function merchantKey(description: string): string {
  let s = fold(description);
  s = s.replace(/\*/g, " "); // "AMZN MKTP CA*2K4XX" → "AMZN MKTP CA 2K4XX"
  s = s.replace(/#\s*\d+/g, " "); // store numbers "#1234"
  s = s.replace(/\b[A-Z]*\d[A-Z\d-]*\b/g, " "); // tokens holding digits: refs, phone numbers, postal codes
  s = s.replace(/[^A-Z&' ]+/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  const words = s.split(" ");
  if (words.length > 1 && PROVINCES.has(words[words.length - 1])) words.pop();
  return words.join(" ").trim();
}

/**
 * The description as used in the dedup hash: uppercase and whitespace-collapsed,
 * but otherwise unchanged, so two different stores of a chain on the same day
 * stay two transactions.
 */
export function dedupDescription(description: string): string {
  return fold(description);
}

export type TransactionKind = "purchase" | "refund" | "payment" | "fee" | "interest" | "reward";

const PAYMENT =
  /\b(PAYMENT|PAIEMENT|PYMT|PMT|THANK YOU|MERCI|AUTOPAY|PRE-?AUTHORI[SZ]ED|PREAUTORISE|VERSEMENT)\b/;
const INTEREST = /\b(INTEREST|INTERETS?|PURCHASE INTEREST|CASH INTEREST)\b/;
const FEE = /\b(ANNUAL FEE|FEE|FRAIS|CHARGE ANNUELLE|OVERLIMIT|LATE CHARGE|NSF)\b/;
const REWARD = /\b(CASH ?BACK|REWARDS?|REDEMPTION|REMISE|RECOMPENSES?|POINTS)\b/;

/**
 * What kind of line this is. Payments to the card and cash-back credits are not
 * spending, refunds are negative spending in the merchant's category.
 *
 * - Negative amounts: a payment if the text says so, a reward if it's
 *   cash back / points, otherwise a refund from a merchant.
 * - Positive amounts: interest and card fees, otherwise a purchase.
 */
export function transactionKind(description: string, amount: number): TransactionKind {
  const s = fold(description);
  if (amount < 0) {
    if (PAYMENT.test(s) && !/\bREFUND|REMBOURSEMENT|RETURN\b/.test(s)) return "payment";
    if (REWARD.test(s)) return "reward";
    return "refund";
  }
  if (INTEREST.test(s)) return "interest";
  if (FEE.test(s)) return "fee";
  return "purchase";
}

/** Kinds that carry a merchant category. Payments and rewards don't. */
export function hasMerchantCategory(kind: TransactionKind): boolean {
  return kind === "purchase" || kind === "refund";
}
