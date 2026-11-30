import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { linkEmail, mailer } from "../lib/mail";

const link = "https://alxclips.test/senha?token=abc_-123";

describe("e-mail do link", () => {
  const m = linkEmail(link);

  it("tem a versão em texto com o link, o prazo e o aviso", () => {
    expect(m.subject).toBe("Seu link do ALXclips");
    for (const part of [link, "1 hora", "uma vez", "ignore este e-mail"]) expect(m.text).toContain(part);
  });

  it("tem a versão visual com botão, o link por extenso, o prazo e o aviso", () => {
    expect(m.html.split(`href="${link}"`).length - 1).toBe(2); // botão e link por extenso
    for (const part of ["Escolher minha senha", "1 hora", "uma vez", "ignore este e-mail"]) expect(m.html).toContain(part);
  });

  it("usa só imagem do próprio site, e ela existe", () => {
    const images = [...m.html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((i) => new URL(i[1]!));
    expect(images.length).toBeGreaterThan(0);
    for (const url of images) {
      expect(url.origin).toBe("https://alxclips.test");
      expect(existsSync(new URL(`../public${url.pathname}`, import.meta.url))).toBe(true);
      expect(url.pathname).toMatch(/\.png$/); // SVG e WEBP não abrem em todo leitor de e-mail
    }
  });

  it("vai para o Resend com as duas versões", async () => {
    let body: unknown;
    const send = mailer({ siteKey: "s", secretKey: "k", from: "ALXclips <a@b.test>", resendKey: "re_x" }, async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return new Response("{}");
    });
    await send("ana@exemplo.com", m.subject, m.text, m.html);
    expect(body).toEqual({ from: "ALXclips <a@b.test>", to: ["ana@exemplo.com"], subject: m.subject, text: m.text, html: m.html });
  });

  it("leva o anexo em base64 (o relatório do vigia)", async () => {
    let body: { attachments?: unknown } = {};
    const send = mailer({ siteKey: "", secretKey: "", from: "a@b.test", resendKey: "re_x" }, async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return new Response("{}");
    });
    await send("dono@exemplo.com", "aviso", "texto", undefined, [{ filename: "relatorio.md", content: "# ação" }]);
    expect(body.attachments).toEqual([{ filename: "relatorio.md", content: Buffer.from("# ação", "utf8").toString("base64") }]);
  });
});
