import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const IV_LEN = 12;
const TAG_LEN = 16;

function keyOf(hex: string): Buffer {
  const key = Buffer.from(hex, "hex");
  if (hex.length !== 64 || key.length !== 32) throw new Error("TOKEN_ENC_KEY deve ter 32 bytes (64 caracteres hex)");
  return key;
}

/** AES-256-GCM. Formato do blob: iv (12) | tag (16) | texto cifrado. */
export function encryptToken(plain: string, keyHex: string): Buffer {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", keyOf(keyHex), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]);
}

export function decryptToken(blob: Buffer, keyHex: string): string {
  const key = keyOf(keyHex);
  if (blob.length < IV_LEN + TAG_LEN) throw new Error("blob cifrado inválido");
  const decipher = createDecipheriv("aes-256-gcm", key, blob.subarray(0, IV_LEN));
  decipher.setAuthTag(blob.subarray(IV_LEN, IV_LEN + TAG_LEN));
  return Buffer.concat([decipher.update(blob.subarray(IV_LEN + TAG_LEN)), decipher.final()]).toString("utf8");
}
