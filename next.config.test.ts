import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

describe("next.config security headers", () => {
  it("hides the X-Powered-By header", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("applies the security headers to every route", async () => {
    const rules = await nextConfig.headers!();
    const catchAll = rules.find((r) => r.source === "/:path*");
    expect(catchAll).toBeDefined();

    const headers = Object.fromEntries(catchAll!.headers.map((h) => [h.key, h.value]));
    expect(headers).toMatchObject({
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
  });
});
