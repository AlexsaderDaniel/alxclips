import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage from "../app/privacidade/page";
import { Landing } from "../components/landing";

const html = () => renderToStaticMarkup(createElement(PrivacyPage));

describe("política de privacidade (/privacidade)", () => {
  it("diz quem é o responsável e como falar com ele", () => {
    expect(html()).toContain("Alexsander Daniel Ribeiro Alencastro");
    expect(html()).toContain('href="mailto:contato@alxclips.online"');
  });

  it("conta o prazo dos arquivos quando o plano pago termina", () => {
    expect(html()).toContain("apagados 3 dias depois do fim do plano");
  });

  it("só afirma prazos que o código cumpre e avisa o que não é apagado sozinho", () => {
    for (const t of ["15 minutos", "48 horas", "1 hora", "7 dias", "14 dias", "cópia em qualidade menor", "vídeos exportados são apagados", "ANPD", "não guardamos o texto das mensagens"]) {
      expect(html()).toContain(t);
    }
  });

  it("avisa das cópias de segurança do banco e que o excluído pode continuar nelas", () => {
    expect(html()).toContain("cópia de segurança do banco de dados, guardada por 14 dias no nosso servidor");
    expect(html()).toContain("pode continuar nessas cópias até elas vencerem");
    for (const t of ["computador do responsável", "protegida por senha, para o Google Drive", "30 dias na lixeira", "Google: o Google Drive guarda a cópia de segurança"]) expect(html()).toContain(t);
  });

  it("conta o que o cadastro por e-mail guarda e com quem passa", () => {
    for (const t of ["e-mail", "senha", "termos que você aceitou", "Resend", "Cloudflare", "depois de 1 dia"]) expect(html()).toContain(t);
    expect(html()).not.toMatch(/60 dias/);
  });

  it("conta o que o pagamento guarda, com quem passa e que o cartão não fica conosco", () => {
    for (const t of ["Mercado Pago", "Mercado Livre", "Não guardamos o número do cartão", "e-mail informado no formulário de pagamento", "datas e os valores das cobranças", "pode usar cookies próprios"]) {
      expect(html()).toContain(t);
    }
  });

  it("conta a foto de perfil: de onde vem, quem vê e até quando fica", () => {
    for (const t of ["foto de perfil, se você escolher uma", "enviada por você ou copiada da sua Twitch", "aparece só para você", "até você trocar ou remover"]) expect(html()).toContain(t);
  });

  it("conta o país: é a pessoa que informa, se quiser, e para quê", () => {
    for (const t of ["o país, se você quiser informar", "para saber de onde são as pessoas que usam o site"]) expect(html()).toContain(t);
  });

  it("a página inicial leva até ela", () => {
    expect(renderToStaticMarkup(createElement(Landing))).toContain('href="/privacidade"');
  });
});
