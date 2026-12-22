const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const long = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const utc = (day: string) => new Date(`${day}T00:00:00Z`);

export const money = (n: number) => cad.format(n);
/** "+$120.00", "−$35.10", "$0.00". */
export const signedMoney = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${cad.format(Math.abs(n))}`;
/** "Dec 21, 2026" from "2026-12-21". */
export const dayLong = (day: string) => long.format(utc(day));
/** "Dec 21". */
export const dayShort = (day: string) => short.format(utc(day));
