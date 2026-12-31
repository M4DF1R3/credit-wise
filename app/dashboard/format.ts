/**
 * Money and dates on the dashboard. Month names are written out rather than taken
 * from Intl: the server and the browser can disagree on them ("Sep" or "Sept").
 */
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
export const wholeMoney = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

/** "December", from "2026-12" or "2026-12-27". */
export const monthName = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];
/** "Dec" */
export const monthShort = (date: string) => monthName(date).slice(0, 3);
/** "December 2026" */
export const monthYear = (date: string) => `${monthName(date)} ${date.slice(0, 4)}`;
/** "Dec 27" */
export const dayShort = (date: string) => `${monthShort(date)} ${Number(date.slice(8, 10))}`;
