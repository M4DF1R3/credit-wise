import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * App-level envelope encryption (CLAUDE.md "Security rules" 2).
 *
 * - The master key (KEK) lives only in ENCRYPTION_MASTER_KEY. Keys for separate
 *   jobs (wrapping data keys, hashing merchants) are derived from it with HKDF,
 *   so one key is never used for two purposes.
 * - Each user has a random 256-bit data key (DEK), stored in public.user_keys
 *   wrapped with AES-256-GCM under the KEK. The user id is bound in as
 *   associated data, so a wrapped key copied to another user's row won't open.
 * - Free text (merchant descriptions) is encrypted with the user's DEK, AES-256-GCM,
 *   fresh 96-bit IV per value, user id as associated data. IV and auth tag are
 *   stored next to each ciphertext.
 *
 * Everything below except getMasterKey() is a pure function of its arguments.
 */

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** A ciphertext with its IV and GCM auth tag, each base64. */
export type Sealed = { ct: string; iv: string; tag: string };

/** Decode and check a base64 master key. Throws when it isn't exactly 32 bytes. */
export function parseMasterKey(value: string | undefined): Buffer {
  if (!value) {
    throw new Error("ENCRYPTION_MASTER_KEY is not set. Generate one with `openssl rand -base64 32`. See docs/SETUP.md.");
  }
  const key = Buffer.from(value.trim(), "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error("ENCRYPTION_MASTER_KEY must be 32 random bytes, base64-encoded (`openssl rand -base64 32`).");
  }
  return key;
}

let cachedMasterKey: Buffer | null = null;

/** The master key from the environment. Server-only: never pass it to the client. */
export function getMasterKey(): Buffer {
  cachedMasterKey ??= parseMasterKey(process.env.ENCRYPTION_MASTER_KEY);
  return cachedMasterKey;
}

/** A 32-byte subkey for one purpose, derived from `ikm` with HKDF-SHA256. */
export function deriveKey(ikm: Buffer, purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", ikm, "credit-wise", purpose, KEY_BYTES));
}

export function seal(key: Buffer, plaintext: Buffer | string, aad: string): Sealed {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { ct: ct.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

/** Decrypt and authenticate. Throws if the key, IV, tag, ciphertext or associated data don't match. */
export function open(key: Buffer, sealed: Sealed, aad: string): Buffer {
  const iv = Buffer.from(sealed.iv, "base64");
  const tag = Buffer.from(sealed.tag, "base64");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new Error("Malformed ciphertext");
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(sealed.ct, "base64")), decipher.final()]);
}

/** A fresh random data key for a user. */
export function newDataKey(): Buffer {
  return randomBytes(KEY_BYTES);
}

const wrappingKey = (master: Buffer) => deriveKey(master, "dek-wrap/v1");

export function wrapDataKey(master: Buffer, dek: Buffer, userId: string): Sealed {
  return seal(wrappingKey(master), dek, `dek:${userId}`);
}

export function unwrapDataKey(master: Buffer, wrapped: Sealed, userId: string): Buffer {
  const dek = open(wrappingKey(master), wrapped, `dek:${userId}`);
  if (dek.length !== KEY_BYTES) throw new Error("Malformed data key");
  return dek;
}

export function encryptText(dek: Buffer, text: string, userId: string): Sealed {
  return seal(dek, text, `text:${userId}`);
}

export function decryptText(dek: Buffer, sealed: Sealed, userId: string): string {
  return open(dek, sealed, `text:${userId}`).toString("utf8");
}

function hmac(key: Buffer, data: string): string {
  return createHmac("sha256", key).update(data, "utf8").digest("base64url");
}

/**
 * Keyed hash of a merchant key, for the shared category cache and user
 * overrides. Keyed with a secret derived from the master key, so the database
 * alone can't be used to test guesses of which merchants appear in it.
 */
export function merchantHash(master: Buffer, merchantKey: string): string {
  return hmac(deriveKey(master, "merchant-hash/v1"), merchantKey);
}

/**
 * Per-user keyed hash identifying one transaction, for dedup. Keyed with the
 * user's data key so equal purchases by two users never share a hash.
 */
export function dedupHash(dek: Buffer, parts: readonly (string | number)[]): string {
  return hmac(deriveKey(dek, "dedup/v1"), parts.join("\u001f"));
}
