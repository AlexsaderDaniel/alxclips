/**
 * "Cortar com IA": atalhos para as ferramentas locais do editor (rodam no computador, sem API paga). Elas já existem no inspetor,
 * mas espalhadas em abas e seções; aqui o clipador escolhe o que quer e o editor abre a ferramenta certa, com um clipe selecionado.
 * Os nomes de aba/seção são os identificadores do OpenReel (data-section-id e id das abas do inspetor).
 */
export type AiTool = { id: string; title: string; text: string; tab: "audio" | "ai"; section: string; sub?: string[] };

export const AI_TOOLS: AiTool[] = [
  { id: "silencio", title: "Cortar silêncio", text: "Tira as pausas e os trechos sem fala do clipe. Bom para lives com muito tempo parado.", tab: "audio", section: "advanced-audio", sub: ["Cortar silêncio automaticamente", "Auto Cut Silence"] },
  { id: "cenas", title: "Achar cortes de cena", text: "Encontra as trocas de plano e divide o clipe ou coloca marcadores em cada uma.", tab: "ai", section: "scene-edit-detection" },
  { id: "destaques", title: "Achar destaques", text: "Sugere os trechos mais fortes do clipe para você ficar só com o melhor.", tab: "ai", section: "ai-highlights" },
  { id: "legendas", title: "Gerar legendas", text: "Transcreve a fala e cria as legendas na linha do tempo. Roda no seu computador.", tab: "ai", section: "auto-captions" },
];

export type OpenResult = "ok" | "sem-clipe" | "nao-achei";

export const resultMessage = (r: OpenResult): string | null =>
  r === "sem-clipe" ? "Não há nenhum clipe na linha do tempo. Adicione um clipe e tente de novo." : r === "nao-achei" ? "Não consegui abrir essa ferramenta no editor. Procure por ela na aba IA ou Áudio do painel da direita." : null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** O OpenReel (Radix) só reage a esta sequência de eventos do mouse. */
function press(doc: Document, el: Element) {
  const w = doc.defaultView!;
  for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const Ev = t.startsWith("pointer") ? w.PointerEvent : w.MouseEvent;
    el.dispatchEvent(new Ev(t, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" } as PointerEventInit));
  }
}

/** Abre a ferramenta no inspetor: seleciona um clipe (se não houver), vai para a aba, abre a seção e rola até ela. */
export async function openAiTool(doc: Document, tool: AiTool): Promise<OpenResult> {
  const inspector = () => doc.querySelector("#editor-panel-inspector");
  if (!inspector()?.querySelector('[role="tab"]')) {
    const clip = doc.querySelector("#editor-panel-timeline .workspace-clip-label");
    if (!clip) return "sem-clipe";
    press(doc, clip);
    await sleep(500);
  }
  const tab = doc.getElementById(`workspace-inspector-sections-tab-${tool.tab}`);
  if (!tab) return "sem-clipe";
  press(doc, tab);
  await sleep(500);
  const section = doc.querySelector(`[data-section-id="${tool.section}"]`);
  const header = section?.querySelector("[data-slot=inspector-section-header] button");
  if (!section || !header) return "nao-achei";
  if (section.getAttribute("data-state") !== "open") {
    press(doc, header);
    await sleep(350);
  }
  if (tool.sub) {
    const btn = Array.from(section.querySelectorAll("button")).find((b) => tool.sub!.includes(b.textContent?.trim() ?? ""));
    if (btn && btn.getAttribute("aria-expanded") !== "true") {
      press(doc, btn);
      await sleep(250);
    }
  }
  await sleep(250); // o conteúdo das seções abertas ainda está se ajustando; rolar antes disso para no meio do caminho
  section.scrollIntoView({ block: "start" });
  section.classList.add("alx-tour-hi");
  setTimeout(() => section.classList.remove("alx-tour-hi"), 2500);
  return "ok";
}
