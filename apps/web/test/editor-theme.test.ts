import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { editorThemeCss, hexToHsl, PALETTE } from "../lib/editor-theme";

describe("hexToHsl (o editor usa HSL sem vírgulas nas variáveis do shadcn)", () => {
  it("converte cores conhecidas", () => {
    expect(hexToHsl("#ffffff")).toBe("0 0% 100%");
    expect(hexToHsl("#000000")).toBe("0 0% 0%");
    expect(hexToHsl("#2f5bff")).toBe("227.3 100% 59.2%");
    expect(hexToHsl("#ff6464")).toBe("0 100% 69.6%");
  });
});

describe("editorThemeCss (paleta do site no editor)", () => {
  const css = editorThemeCss();

  it("troca o destaque verde do editor pelo azul do site, nas duas famílias de variáveis", () => {
    expect(css).toContain(`--accent: ${PALETTE.accent} !important`);
    expect(css).toContain(`--primary: ${hexToHsl(PALETTE.accent)} !important`);
    expect(css).toContain(`--ring: ${hexToHsl(PALETTE.accent)} !important`);
    expect(css).not.toMatch(/#10b981|#2bd49a/i); // o verde do OpenReel não pode sobrar
  });

  it("usa fundo, painéis, bordas e textos do site", () => {
    for (const k of ["bg", "surface", "surface2", "surface3", "line", "line2", "text", "text2", "text3"] as const) {
      expect(css.toLowerCase()).toContain(PALETTE[k].toLowerCase());
    }
  });

  it("só vale no tema escuro (o que o ALXclips usa) e com !important, para ganhar do estilo do editor", () => {
    expect(css).toContain('html[data-theme="dark"]');
    const decls = css.split("\n").filter((l) => /^\s*--[\w-]+:/.test(l));
    expect(decls.length).toBeGreaterThan(20);
    for (const l of decls) expect(l, l).toContain("!important");
  });

  it("a paleta é a mesma do globals.css do site (se o site mudar de cor, o teste avisa)", () => {
    const g = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const site = (name: string) => new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(g)?.[1]?.toLowerCase();
    expect(site("bg")).toBe(PALETTE.bg);
    expect(site("surface")).toBe(PALETTE.surface);
    expect(site("surface-2")).toBe(PALETTE.surface2);
    expect(site("surface-3")).toBe(PALETTE.surface3);
    expect(site("line")).toBe(PALETTE.line);
    expect(site("line-2")).toBe(PALETTE.line2);
    expect(site("text")).toBe(PALETTE.text);
    expect(site("text-2")).toBe(PALETTE.text2);
    expect(site("text-3")).toBe(PALETTE.text3);
    expect(site("accent")).toBe(PALETTE.accent);
    expect(site("accent-hover")).toBe(PALETTE.accentHover);
    expect(site("accent-soft")).toBe(PALETTE.accentSoft);
  });
});
