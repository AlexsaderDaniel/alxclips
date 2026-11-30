import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// a seta das listas é do globals.css: um ícone por cima desenharia a segunda
describe("listas suspensas", () => {
  it("não desenham outra seta além da do estilo global", () => {
    expect(readFileSync(new URL("../app/globals.css", import.meta.url), "utf8")).toContain("background-position: right 13px center");
    for (const file of ["../app/app/monitores-panel.tsx", "../app/app/cortes/cortes-panel.tsx"]) {
      expect(readFileSync(new URL(file, import.meta.url), "utf8"), file).not.toMatch(/<\/select>\s*<ChevronDown/);
    }
  });
});
