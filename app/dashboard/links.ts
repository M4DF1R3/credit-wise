/** Dashboard URLs. The card param is kept across views so switching doesn't lose the filter. */

export function monthHref(month: string, cardId: string | null): string {
  const p = new URLSearchParams({ month });
  if (cardId) p.set("card", cardId);
  return `/dashboard?${p}`;
}

export function yearHref(year: number | string, cardId: string | null): string {
  const p = new URLSearchParams({ view: "year", year: String(year) });
  if (cardId) p.set("card", cardId);
  return `/dashboard?${p}`;
}
