import { describe, expect, it } from "vitest";
import type { Project } from "@alx/project";
import { readFileSync } from "node:fs";
import { aspectLabel, formatDuration, PREVIEW_SAMPLE_KEY, projectDetails, railButton, toolbarAdvanced, uxCss } from "../lib/editor-ux";

const project = (over: Partial<Project> = {}): Project =>
  ({
    format: { fps: 30, width: 1080, height: 1920, aspect: "9:16" },
    tracks: [
      { id: "a", kind: "video", name: "Vídeo", muted: false, locked: false, clips: [{ id: "c1", type: "media", assetId: "x", startMs: 0, inMs: 4500, outMs: 22233 }, { id: "c2", type: "media", assetId: "y", startMs: 17733, inMs: 0, outMs: 17878 }] },
      { id: "b", kind: "video", name: "Legenda", muted: false, locked: false, clips: [] },
    ],
    ...over,
  }) as unknown as Project;

describe("formatDuration", () => {
  it("mostra minutos e segundos; só mostra hora quando passa de uma", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(38_000)).toBe("0:38");
    expect(formatDuration(125_900)).toBe("2:05");
    expect(formatDuration(3_725_000)).toBe("1:02:05");
  });
});

describe("aspectLabel", () => {
  it("dá nome às proporções comuns e cai no número quando é diferente", () => {
    expect(aspectLabel(1080, 1920)).toBe("9:16 Vertical");
    expect(aspectLabel(1920, 1080)).toBe("16:9 Horizontal");
    expect(aspectLabel(1080, 1080)).toBe("1:1 Quadrado");
    expect(aspectLabel(1080, 1350)).toBe("4:5 Retrato");
    expect(aspectLabel(1000, 700)).toBe("Personalizada");
  });
});

describe("projectDetails (painel Detalhes do editor)", () => {
  it("lista nome, proporção, resolução, taxa de quadros, duração e clipes", () => {
    expect(projectDetails(project(), "Corte de exemplo")).toEqual([
      ["Nome", "Corte de exemplo"],
      ["Proporção", "9:16 Vertical"],
      ["Resolução", "1080 × 1920"],
      ["Taxa de quadros", "30 fps"],
      ["Duração", "0:35"],
      ["Clipes", "2"],
    ]);
  });

  it("projeto sem clipes tem duração zero", () => {
    const p = project({ tracks: [] });
    expect(projectDetails(p, "x").find(([k]) => k === "Duração")?.[1]).toBe("0:00");
    expect(projectDetails(p, "x").find(([k]) => k === "Clipes")?.[1]).toBe("0");
  });
});

describe("railButton (trilho de abas à esquerda)", () => {
  it("dá nome curto às abas principais e esconde as avançadas", () => {
    expect(railButton("Mídia")).toEqual({ short: "Mídia", advanced: false });
    expect(railButton("Texto e legendas")).toEqual({ short: "Texto", advanced: false });
    expect(railButton("Configurações do projeto")).toEqual({ short: "Ajustes", advanced: false });
    for (const l of ["Chat do editor com IA", "Gerar com IA", "Navegador de mídia", "Metadados", "Comentários", "Versões"]) expect(railButton(l).advanced, l).toBe(true);
  });

  it("aba desconhecida (de uma versão nova do editor) aparece, com o próprio nome", () => {
    expect(railButton("Coisa nova")).toEqual({ short: "Coisa nova", advanced: false });
  });
});

describe("toolbarAdvanced (barra da linha do tempo)", () => {
  it("esconde as ferramentas de edição avançada e mantém as do dia a dia", () => {
    for (const l of ["Aparar e fechar espaço (R)", "Deslizar (U)", "Esticar velocidade (Shift+R)", "Selecionar trilha adiante (A)", "Ferramenta zoom (Z)", "Áudio ao arrastar ligado", "Seleção vinculada"]) expect(toolbarAdvanced(l), l).toBe(true);
    for (const l of ["Ferramenta de seleção (V)", "Ferramenta de corte (B)", "Encaixe ligado (N)", "Adicionar marcador (M)", "Dividir (S)", "Excluir (Del)", "Trilha", "Mais ferramentas da linha do tempo"]) expect(toolbarAdvanced(l), l).toBe(false);
  });
});

describe("uxCss", () => {
  it("o trilho mantém 53px (o editor calcula o arrasto dos painéis com essa largura) e só esconde o avançado quando fechado", () => {
    const css = uxCss();
    expect(css).not.toMatch(/\.editor-rail[^{]*\{[^}]*width/);
    expect(css).toContain('[data-alx-adv="1"]');
  });

  it("a chave das miniaturas de exemplo usa o mesmo nome que o patch do editor lê", () => {
    expect(PREVIEW_SAMPLE_KEY).toBe("alx-preview-sample");
    expect(readFileSync(new URL("../../../patches/openreel-bridge.patch", import.meta.url), "utf8")).toContain(`getItem("${PREVIEW_SAMPLE_KEY}") !== "0"`);
    expect(uxCss()).toContain(".alx-preview-toggle");
  });

  it("esconde o selo Amostra das miniaturas dos efeitos", () => {
    expect(uxCss()).toMatch(/\[data-preview-badge="sample"\]\s*\{\s*display:\s*none\s*!important/);
  });

  it("esconde a barra de menus (Arquivo, Editar...) e o botão de menu compacto: as abas do trilho já cobrem o que se usa", () => {
    expect(uxCss()).toMatch(/\.workspace-menu\b[^{]*\{[^}]*display:\s*none\s*!important/);
    expect(uxCss()).toMatch(/\.workspace-compact-menu\b[^{]*\{[^}]*display:\s*none\s*!important/);
  });
});
