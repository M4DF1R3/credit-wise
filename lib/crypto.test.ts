import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptText,
  dedupHash,
  encryptText,
  merchantHash,
  newDataKey,
  parseMasterKey,
  unwrapDataKey,
  wrapDataKey,
} from "./crypto";

const master = randomBytes(32);
const alice = "00000000-0000-4000-8000-00000000000a";
const bob = "00000000-0000-4000-8000-00000000000b";

describe("parseMasterKey", () => {
  it("accepts 32 base64 bytes", () => {
    expect(parseMasterKey(master.toString("base64")).equals(master)).toBe(true);
  });
  it("refuses a missing or short key", () => {
    expect(() => parseMasterKey(undefined)).toThrow(/not set/);
    expect(() => parseMasterKey(randomBytes(16).toString("base64"))).toThrow(/32 random bytes/);
  });
});

describe("envelope encryption", () => {
  it("wraps and unwraps a data key for its user only", () => {
    const dek = newDataKey();
    const wrapped = wrapDataKey(master, dek, alice);
    expect(unwrapDataKey(master, wrapped, alice).equals(dek)).toBe(true);
    expect(() => unwrapDataKey(master, wrapped, bob)).toThrow();
    expect(() => unwrapDataKey(randomBytes(32), wrapped, alice)).toThrow();
  });

  it("round-trips text, with a fresh IV each time", () => {
    const dek = newDataKey();
    const a = encryptText(dek, "TIM HORTONS #1234 TORONTO ON", alice);
    const b = encryptText(dek, "TIM HORTONS #1234 TORONTO ON", alice);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ct).not.toBe(b.ct);
    expect(Buffer.from(a.ct, "base64").toString("utf8")).not.toContain("TIM");
    expect(decryptText(dek, a, alice)).toBe("TIM HORTONS #1234 TORONTO ON");
  });

  it("detects tampering and a wrong user", () => {
    const dek = newDataKey();
    const sealed = encryptText(dek, "Épicerie Côté", alice);
    expect(decryptText(dek, sealed, alice)).toBe("Épicerie Côté");
    expect(() => decryptText(dek, sealed, bob)).toThrow();
    const ct = Buffer.from(sealed.ct, "base64");
    ct[0] ^= 1;
    expect(() => decryptText(dek, { ...sealed, ct: ct.toString("base64") }, alice)).toThrow();
    expect(() => decryptText(newDataKey(), sealed, alice)).toThrow();
  });
});

describe("keyed hashes", () => {
  it("merchant hashes are stable for one master key and differ across keys", () => {
    expect(merchantHash(master, "NETFLIX COM")).toBe(merchantHash(master, "NETFLIX COM"));
    expect(merchantHash(master, "NETFLIX COM")).not.toBe(merchantHash(master, "SPOTIFY"));
    expect(merchantHash(master, "NETFLIX COM")).not.toBe(merchantHash(randomBytes(32), "NETFLIX COM"));
  });

  it("dedup hashes differ between users for the same purchase", () => {
    const parts = ["2024-03-01", "4.25", "TIM HORTONS", 0];
    const a = newDataKey();
    expect(dedupHash(a, parts)).toBe(dedupHash(a, parts));
    expect(dedupHash(a, parts)).not.toBe(dedupHash(newDataKey(), parts));
    expect(dedupHash(a, parts)).not.toBe(dedupHash(a, [...parts.slice(0, 3), 1]));
  });
});
