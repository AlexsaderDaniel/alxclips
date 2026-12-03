import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TermsPage from "../app/termos/page";
import { Landing } from "../components/landing";

const html = () => renderToStaticMarkup(createElement(TermsPage));

describe("termos de uso (/termos)", () => {
  it("diz quem é o responsável, como falar com ele e leva à privacidade", () => {
    expect(html()).toContain("Alexsander Daniel Ribeiro Alencastro");
    expect(html()).toContain('href="mailto:contato@alxclips.online"');
    expect(html()).toContain('href="/privacidade"');
  });

  it("traz as regras combinadas", () => {
    for (const t of ["18 anos", "permissão", "suspender", "1 hora", "48 horas", "7 dias", "em testes", "não é afiliado à Twitch", "começa quando você conecta a Twitch", "aceitar estes termos"]) {
      expect(html()).toContain(t);
    }
  });

  it("explica a cobrança antes de alguém assinar", () => {
    for (const t of ["Mercado Pago", "renova todo mês", "3 dias", "7 dias", "reembolso total", "cancelar a qualquer momento", "sem desconto", "3 primeiras cobranças", "8 primeiras assinaturas", "contestação", "o valor é devolvido"]) {
      expect(html()).toContain(t);
    }
    expect(html()).not.toMatch(/não há cobrança/i);
  });

  it("avisa que os arquivos do plano pago que terminou são apagados", () => {
    expect(html()).toContain("apagados 3 dias depois do fim do plano");
  });

  it("a página inicial leva até eles", () => {
    expect(renderToStaticMarkup(createElement(Landing))).toContain('href="/termos"');
  });
});
