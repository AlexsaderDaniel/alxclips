import { describe, expect, it } from "vitest";
import { createS3, MemoryS3, s3ConfigFromEnv } from "../src/index";

describe("MemoryS3", () => {
  it("guarda, lê e remove", async () => {
    const s3 = new MemoryS3();
    await s3.put("a/b.txt", "olá");
    expect((await s3.get("a/b.txt")).toString()).toBe("olá");
    expect(s3.keys()).toEqual(["a/b.txt"]);
    await s3.remove("a/b.txt");
    expect(s3.keys()).toEqual([]);
    await expect(s3.get("a/b.txt")).rejects.toThrow(/não existe/);
  });

  it("remover o que não existe não falha", async () => {
    await expect(new MemoryS3().remove("x")).resolves.toBeUndefined();
  });

  it("link assinado de teste carrega a chave e a validade", async () => {
    const url = await new MemoryS3().signedGetUrl("k/v.mp4", 600);
    expect(url).toBe("memory://k/v.mp4?ttl=600");
  });
});

describe("createS3 contra o S3 local (docker compose up -d s3)", () => {
  const cfg = { ...s3ConfigFromEnv({}), bucket: `teste-${Date.now()}` };

  it("put/get/remove e link assinado funcionam de verdade", async () => {
    const s3 = createS3(cfg);
    await s3.ensureBucket();
    const key = `t/${Date.now()}.bin`;
    const body = Buffer.from([1, 2, 3, 250, 251]);
    await s3.put(key, body);
    expect((await s3.get(key)).equals(body)).toBe(true);
    const url = await s3.signedGetUrl(key, 60);
    expect(url).toMatch(/X-Amz-Expires=60/);
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).equals(body)).toBe(true);
    await s3.remove(key);
    await expect(s3.get(key)).rejects.toThrow();
  });
});