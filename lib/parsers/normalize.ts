/** Shared value parsers used by bank adapters. Pure functions. */

export type DateOrder = "MDY" | "DMY" | "YMD";

/**
 * Parse a date in a known field order into ISO yyyy-mm-dd. Accepts "/", "-",
 * "." or space separators and 2- or 4-digit years, and ignores a time after the
 * date. Returns null when the value isn't a real calendar date. The order must
 * be explicit because 03/04/2024 is ambiguous and banks disagree.
 */
export function parseDate(value: string, order: DateOrder): string | null {
  const day = value.trim().replace(/[T ]\d{1,2}:\d{2}.*$/, "");
  const parts = day.split(/[\/\-. ]+/);
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) return null;

  const nums = parts.map(Number);
  let y: number, m: number, d: number;
  if (order === "MDY") [m, d, y] = nums;
  else if (order === "DMY") [d, m, y] = nums;
  else [y, m, d] = nums;

  const yearPart = order === "YMD" ? parts[0] : parts[2];
  if (yearPart.length === 2) y += 2000;
  else if (yearPart.length !== 4) return null;

  if (m < 1 || m > 12 || d < 1) return null;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > daysInMonth) return null;

  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Parse a money string into a number. Handles "$", "CAD", thousands
 * separators, a leading or trailing minus, accounting parentheses, and
 * French-Canadian formatting ("1 234,56 $"). Returns null for empty or
 * unparseable input.
 */
export function parseAmount(value: string): number | null {
  let s = value.trim();
  if (s === "") return null;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[$\s  ]|CAD|USD/gi, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }

  // Decide the decimal separator: whichever of , or . appears last with 1–2 digits after it.
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot && /,\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  // Round to cents to avoid float noise like 0.1 + 0.2.
  const cents = Math.round(n * 100) / 100;
  return negative ? -cents : cents;
}

/** Collapse whitespace in merchant text without otherwise changing it. */
export function cleanDescription(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
