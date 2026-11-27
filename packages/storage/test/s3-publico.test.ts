import { describe, expect, it } from "vitest";
import { createS3, s3ConfigFromEnv } from "../src/s3";

describe("link assinado", () => {
  it("usa o endereço público quando há um (o navegador não alcança o localhost do servidor)", async () => {
    const s3 = createS3(s3ConfigFromEnv({ S3_ENDPOINT: "http://localhost:9000", S3_PUBLIC_ENDPOINT: "https://exemplo.test" }));
    const u = new URL(await s3.signedGetUrl("cortes/a.mp4", 60));
    expect(u.origin).toBe("https://exemplo.test");
    expect(u.pathname).toBe("/alxclips/cortes/a.mp4");
  });
  it("sem endereço público, usa o mesmo do servidor", async () => {
    const s3 = createS3(s3ConfigFromEnv({ S3_ENDPOINT: "http://localhost:9000" }));
    expect(new URL(await s3.signedGetUrl("a", 60)).origin).toBe("http://localhost:9000");
  });
});
