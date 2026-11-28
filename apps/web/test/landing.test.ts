import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../app/page";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined) }) }));

const SECRET = "s".repeat(40);
beforeEach(() => {
  process.env.SESSION_SECRET = SECRET;
  cookie.value = undefined;
});

const page = async () => renderToStaticMarkup(await Home());

describe("página inicial (/)", () => {
  it("quem está logado vai direto para o app", async () => {
    cookie.value = await sealSession({ userId: "u1", role: "user" }, SECRET);
    await expect(Home()).rejects.toMatchObject({ digest: expect.stringContaining(";/app;") });
  });

  it("sem sessão (ou com cookie inválido) mostra a apresentação com o login da Twitch", async () => {
    expect(await page()).toContain('href="/api/auth/login"');
    cookie.value = `adulterado-${SESSION_COOKIE}`;
    expect(await page()).toContain('href="/api/auth/login"');
  });

  it("não tem link para página que não existe", async () => {
    const html = await page();
    for (const [, href = ""] of html.matchAll(/<a [^>]*href="([^"]*)"/g)) {
      if (href === "/api/auth/login" || href === "/privacidade") continue;
      expect(href).toMatch(/^#./);
      expect(html).toContain(`id="${href.slice(1)}"`);
    }
  });

  it("apresenta o mascote pelo nome", async () => {
    expect(await page()).toContain("Oi, eu sou o Alxinho!");
  });

  it("só promete o que existe: sem preço, sem plano grátis, avisa que não é da Twitch", async () => {
    const html = await page();
    expect(html).not.toMatch(/R\$|plano Free|grátis para sempre/i);
    expect(html).toContain("não é afiliado à Twitch");
    expect(html).toContain("planos pagos em breve");
    expect(html).toContain("liberados pela equipe");
  });
});
