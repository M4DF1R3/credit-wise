/** Light or dark. The visitor's choice lives in a cookie so the server can render the right one with no flash. */
export type Theme = "light" | "dark";

export const THEME_COOKIE = "theme";

/** The saved choice, or null to follow the device's setting. */
export function toTheme(value: unknown): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}
