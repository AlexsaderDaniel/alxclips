import { describe, expect, it } from "vitest";
import { PT, translate } from "../lib/editor-i18n";
import { TEMPLATES } from "../lib/editor-i18n-templates";

describe("translate (editor em português)", () => {
  it("traduz textos do menu e dos painéis", () => {
    expect(translate("File")).toBe("Arquivo");
    expect(translate("Split at playhead")).toBe("Dividir na posição atual");
    expect(translate("Nothing selected")).toBe("Nada selecionado");
  });

  it("frases com pedaço variável: traduz em volta e mantém o nome; nenhuma volta a ser traduzida", () => {
    expect(translate("Move Trilha 1 up")).toBe("Mover Trilha 1 para cima");
    expect(translate("Media actions for corte.mp4")).toBe("Ações da mídia corte.mp4");
    expect(translate("Patch the Source monitor's video to this track")).toBe("Conectar vídeo do monitor de origem a esta trilha");
    for (const en of Object.keys(TEMPLATES)) {
      const out = translate(en.replaceAll("•", "corte.mp4"));
      if (out === null) continue; // igual ao original (ex.: "ACES · •")
      expect(translate(out), `"${en}" → "${out}" voltou a ser traduzido`).toBeNull();
    }
  });

  it("devolve null para o que não conhece: nome de arquivo, texto do usuário, números, atalhos", () => {
    for (const s of ["f898970f-2795-46fa-b011-6d26d5d1ecca.mp4", "Meu clipe épico", "00:00:20:00", "⌘Z", "1080", "", "   "]) {
      expect(translate(s)).toBeNull();
    }
  });

  it("mantém os espaços de antes e de depois", () => {
    expect(translate("  File ")).toBe("  Arquivo ");
  });

  it("textos com número ou nome de arquivo: plural e nome preservados", () => {
    expect(translate("1 clips")).toBe("1 clipe");
    expect(translate("2 clips")).toBe("2 clipes");
    expect(translate("3 items")).toBe("3 itens");
    expect(translate("1 item · 27.6 MB")).toBe("1 item · 27,6 MB");
    expect(translate("1 background task")).toBe("1 tarefa em segundo plano");
    expect(translate("4 background tasks")).toBe("4 tarefas em segundo plano");
    expect(translate("Effects · 0")).toBe("Efeitos · 0");
    expect(translate("Select clip corte.mp4")).toBe("Selecionar clipe corte.mp4");
    expect(translate("From selected clip · corte.mp4")).toBe("Do clipe selecionado · corte.mp4");
  });

  it("resultado igual ao texto original conta como sem tradução (escrever o mesmo texto de volta no editor dispara outra mudança, sem fim)", () => {
    expect(translate("1 item")).toBeNull();
    expect(translate("  1 item ")).toBeNull();
    expect(translate("Effects · 0")).toBe("Efeitos · 0");
  });

  it("é idempotente: nenhum texto traduzido é traduzido de novo (senão o observador entraria em laço)", () => {
    for (const [en, pt] of Object.entries(PT)) {
      expect(translate(pt), `"${en}" → "${pt}" voltou a ser traduzido`).toBeNull();
    }
  });

  it("todo texto do dicionário muda de verdade e não tem espaço sobrando", () => {
    for (const [en, pt] of Object.entries(PT)) {
      expect(pt, en).not.toBe(en);
      expect(en, en).toBe(en.trim());
      expect(pt, en).toBe(pt.trim());
      expect(pt.length, en).toBeGreaterThan(0);
    }
  });
});
