import { describe, expect, it } from "vitest";
import { AI_TOOLS, resultMessage } from "../lib/editor-ai-tools";

describe("AI_TOOLS (Cortar com IA: atalhos para as ferramentas locais do editor)", () => {
  it("cada ferramenta tem título, explicação e um lugar no inspetor; nenhuma repetida", () => {
    expect(AI_TOOLS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(AI_TOOLS.map((t) => t.id)).size).toBe(AI_TOOLS.length);
    for (const t of AI_TOOLS) {
      expect(t.title.length, t.id).toBeGreaterThan(3);
      expect(t.text.length, t.id).toBeGreaterThan(15);
      expect(["audio", "ai"], t.id).toContain(t.tab);
      expect(t.section, t.id).toMatch(/^[a-z-]+$/);
    }
  });

  it("não oferece nada que use IA paga", () => {
    const all = AI_TOOLS.map((t) => `${t.title} ${t.text}`).join(" ").toLowerCase();
    for (const w of ["kieai", "openai", "api key", "chave de api"]) expect(all).not.toContain(w);
  });
});

describe("resultMessage", () => {
  it("só avisa quando não deu para abrir", () => {
    expect(resultMessage("ok")).toBeNull();
    expect(resultMessage("sem-clipe")).toMatch(/clipe/i);
    expect(resultMessage("nao-achei")).toMatch(/não consegui/i);
  });
});
