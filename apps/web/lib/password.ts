import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 32768, R = 8, P = 3, BYTES = 32;

const derive = (password: string, salt: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, BYTES, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))));

/** `scrypt$N$r$p$sal$hash`: os parâmetros vão junto para poderem aumentar depois. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${(await derive(password, salt, N, R, P)).toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, n, r, p, salt = "", hash = ""] = stored.split("$");
  const want = Buffer.from(hash, "base64url");
  if (want.length !== BYTES) return false;
  return timingSafeEqual(await derive(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p)), want);
}

let dummy: Promise<string> | undefined;
/** Hash qualquer, para o login levar o mesmo tempo quando a conta não existe. */
export const dummyHash = () => (dummy ??= hashPassword(randomBytes(16).toString("hex")));
