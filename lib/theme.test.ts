import { describe, expect, it } from "vitest";
import { toTheme } from "./theme";

describe("toTheme", () => {
  it("accepts only the two themes, so a tampered cookie falls back to the device's setting", () => {
    expect(toTheme("light")).toBe("light");
    expect(toTheme("dark")).toBe("dark");
    expect(toTheme(undefined)).toBeNull();
    expect(toTheme('dark" onload="x')).toBeNull();
  });
});
