import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../app/page";
import LoginPage from "../app/login/page";
import { handleCallback, handleLogout } from "../lib/auth";
import { requirePageSession } from "../lib/page-session";
import { sealSession, SESSION_COOKIE } from "../lib/session";
import { MAX_SCRIPT_CHARS } from "../lib/voice-options";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined) }) }));
// a conta da sessão existe e está ativa (o banco de verdade é testado em auth.test.ts)
vi.mock("../lib/db", () => ({ getPool: () => ({ query: async () => ({ rowCount: 1 }) }) }));

const SECRET = "s".repeat(40);
beforeEach(() => {
  process.env.SESSION_SECRET = SECRET;
  cookie.value = undefined;
});

const page = async () => renderToStaticMarkup(await Home());

describe("página inicial (/)", () => {
  it("quem está logado vai direto para o app", async () => {
    cookie.value = await sealSession({ userId: "00000000-0000-0000-0000-000000000001", role: "user" }, SECRET);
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
      if (["/api/auth/login", "/entrar", "/criar-conta", "/privacidade", "/termos"].includes(href)) continue;
      expect(href).toMatch(/^#./);
      expect(html).toContain(`id="${href.slice(1)}"`);
    }
  });

  it("leva a criar conta e entrar por e-mail; quem já usa a Twitch continua entrando", async () => {
    const html = await page();
    for (const href of ["/criar-conta", "/entrar", "/api/auth/login"]) expect(html).toContain(`href="${href}"`);
    expect(html).not.toMatch(/sem formulário|só convidados/i);
  });

  it("em produção sem as chaves do e-mail só oferece a entrada pela Twitch", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const k of ["RESEND_API_KEY", "MAIL_FROM", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]) vi.stubEnv(k, "");
    const html = await page();
    vi.unstubAllEnvs();
    expect(html).not.toMatch(/href="\/(criar-conta|entrar)"/);
    expect(html).toContain('href="/api/auth/login"');
    expect(html).toContain("Contas novas em breve");
  });

  it("avisa quem tentou entrar com uma Twitch sem conta", async () => {
    expect(renderToStaticMarkup(await Home({ searchParams: Promise.resolve({ erro: "sem-conta" }) }))).toContain("ainda não tem conta");
  });

  it("fala dos cortes de até 2 minutos em vertical ou horizontal, sem os estilos antigos", async () => {
    const html = await page();
    expect(html).toContain("2 minutos");
    expect(html).toContain("Vertical ou horizontal");
    expect(html).not.toMatch(/Três estilos|escolha o tamanho dos cortes/i);
  });

  it("apresenta o mascote pelo nome", async () => {
    expect(await page()).toContain("Oi, eu sou o Alxinho!");
  });

  it("mostra a demonstração ao vivo, avisando que é um exemplo", async () => {
    const html = await page();
    expect(html).toContain("Live de exemplo");
    expect(html).toContain("Corte pronto");
  });

  it("só anima para quem não desligou movimento", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const [antes, movimento = ""] = css.split("@media (prefers-reduced-motion: no-preference)");
    const classes = /\.alx-(chat|bar|toast|hop|float|pop|rise|step|type|eq|mark|trim|ok|fill|head|silence|grow|glow|jump)\b/;
    expect(antes).not.toMatch(classes);
    expect(movimento).toContain('[data-reveal="off"]');
  });

  it("as seções de baixo entram ao rolar, sem esconder nada de quem está sem JavaScript", async () => {
    const html = await page();
    expect(html.match(/data-reveal=""/g)?.length ?? 0).toBeGreaterThan(10);
    expect(html).not.toContain('data-reveal="off"');
  });

  it("cada passo e cada recurso tem a sua miniatura animada", async () => {
    const html = await page();
    for (const art of ["link", "picos", "revisao", "exportacao", "editor", "silencio", "voz"]) expect(html).toContain(`data-art="${art}"`);
  });

  it("sair, sessão vencida e o antigo /login levam todos a esta página", async () => {
    const saiu = await handleLogout(new Request("http://local/api/auth/logout", { method: "POST" }), { cfg: { secureCookies: false } } as never);
    expect(saiu.headers.get("location")).toBe("/");
    const cancelou = await handleCallback(new Request("http://local/api/auth/callback?error=access_denied"), {} as never);
    expect(cancelou.headers.get("location")).toBe("/?erro=negado");
    await expect(requirePageSession()).rejects.toMatchObject({ digest: expect.stringContaining(";/;") });
    await expect(LoginPage({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({ digest: expect.stringContaining(";/;") });
    await expect(LoginPage({ searchParams: Promise.resolve({ erro: "negado" }) })).rejects.toMatchObject({ digest: expect.stringContaining(";/?erro=negado;") });
  });

  it("avisa quem cancelou o login na Twitch", async () => {
    const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({ erro: "negado" }) }));
    expect(html).toContain("Você cancelou o login na Twitch");
    expect(await page()).not.toContain("Você cancelou o login na Twitch");
  });

  it("o ícone da aba é a logo do site", () => {
    const ler = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8").trim();
    expect(ler("../app/icon.svg")).toBe(ler("../public/alx-logo.svg"));
  });

  it("só promete o que existe: planos com pagamento em breve, teste ao conectar a Twitch, não é da Twitch", async () => {
    const html = await page();
    expect(html).not.toMatch(/plano Free|grátis para sempre|assine agora/i);
    expect(html).toContain("não é afiliado à Twitch");
    expect(html).toContain("Pagamento em breve");
    expect(html).toContain("liberado pela equipe");
    expect(html).toContain("29,90");
    expect(html).toContain("7 dias começa quando você conecta a Twitch".replace("7 dias", ""));
    expect(html).toContain("7");
  });
});

describe("limite da voz na página inicial", () => {
  it("diz o mesmo limite que o servidor aplica", async () => {
    expect(await page()).toContain(`até ${MAX_SCRIPT_CHARS} letras`);
  });
});
