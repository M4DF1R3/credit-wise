/** A saved transaction as shown to its owner (description decrypted). Safe to send to the browser. */
export type SavedTransaction = {
  id: string;
  date: string;
  amount: number;
  kind: string;
  categoryId: string | null;
  description: string;
  /** "TD Visa •••• 1234", set where several cards are shown together. */
  card?: string;
  /** The owner's private note (decrypted), "" when there is none. */
  note?: string;
};

/** Kinds whose category the user can change. Payments, cash back, fees and interest have fixed labels. */
export function canChangeCategory(kind: string): boolean {
  return kind === "purchase" || kind === "refund";
}
