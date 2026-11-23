import type { S3Like } from "./types";

/** S3 em memória, para testes. */
export class MemoryS3 implements S3Like {
  private objects = new Map<string, Buffer>();

  async put(key: string, body: Buffer | string): Promise<void> {
    this.objects.set(key, Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body, "utf8"));
  }
  async get(key: string): Promise<Buffer> {
    const b = this.objects.get(key);
    if (!b) throw new Error(`objeto ${key} não existe`);
    return Buffer.from(b);
  }
  async remove(key: string): Promise<void> {
    this.objects.delete(key);
  }
  async signedGetUrl(key: string, ttlSec: number): Promise<string> {
    return `memory://${key}?ttl=${ttlSec}`;
  }
  keys(): string[] {
    return [...this.objects.keys()].sort();
  }
  has(key: string): boolean {
    return this.objects.has(key);
  }
}