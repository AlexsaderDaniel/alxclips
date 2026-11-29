import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TermsPage from "../app/termos/page";
import { Landing } from "../components/landing";

const html = () => renderToStaticMarkup(createElement(TermsPage));

describe("termos de uso (/termos)", () => {
  it("diz quem é o responsável, como falar com ele e leva à privacidade", () => {
    expect(html()).toContain("Alexsander Daniel Ribeiro Alencastro");
    expect(html()).toContain('href="mailto:contatoalxclips@gmail.com"');
    expect(html()).toContain('href="/privacidade"');
  });

  it("traz as regras combinadas", () => {
    for (const t of ["18 anos", "permissão", "suspender", "1 hora", "48 horas", "7 dias", "em testes", "não é afiliado à Twitch", "não há cobrança", "começa quando você conecta a Twitch", "aceitar estes termos"]) {
      expect(html()).toContain(t);
    }
  });

  it("a página inicial leva até eles", () => {
    expect(renderToStaticMarkup(createElement(Landing))).toContain('href="/termos"');
  });
});
