import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LoginPage from "../app/login/page";
import PrivacyPage from "../app/privacidade/page";
import { Landing } from "../components/landing";

const html = () => renderToStaticMarkup(createElement(PrivacyPage));

describe("política de privacidade (/privacidade)", () => {
  it("diz quem é o responsável e como falar com ele", () => {
    expect(html()).toContain("Alexsander Daniel Ribeiro Alencastro");
    expect(html()).toContain('href="mailto:contatoalxclips@gmail.com"');
  });

  it("só afirma prazos que o código cumpre e avisa o que não é apagado sozinho", () => {
    for (const t of ["15 minutos", "48 horas", "7 dias", "14 dias", "cópia em qualidade menor", "ANPD", "não guardamos o texto das mensagens"]) {
      expect(html()).toContain(t);
    }
  });

  it("a página inicial e o login levam até ela", async () => {
    expect(renderToStaticMarkup(createElement(Landing))).toContain('href="/privacidade"');
    expect(renderToStaticMarkup(await LoginPage({ searchParams: Promise.resolve({}) }))).toContain('href="/privacidade"');
  });
});
