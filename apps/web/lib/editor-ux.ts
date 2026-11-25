/**
 * Jeito de usar do editor (OpenReel) mais simples para quem está começando, feito por fora, como o tema e a tradução: abas do
 * trilho com nome embaixo do ícone, ferramentas avançadas guardadas atrás de um botão "Mais", painel "Detalhes" quando nada está
 * selecionado e destaque das áreas para o passo a passo. Os nomes abaixo são os da interface já traduzida (editor-i18n).
 */
import type { Project } from "@alx/project";

/** Abas do trilho: nome curto (cabe em 53px) e se ficam escondidas atrás de "Mais". Aba que não está aqui aparece com o próprio nome. */
const RAIL: Record<string, { short: string; advanced?: boolean }> = {
  "Mídia": { short: "Mídia" }, "Áudio": { short: "Áudio" }, "Texto e legendas": { short: "Texto" }, "Efeitos": { short: "Efeitos" }, "Transições": { short: "Transição" },
  "Gráficos": { short: "Gráficos" }, "Receitas": { short: "Receitas" }, "Marcadores": { short: "Marcas" }, "Configurações do projeto": { short: "Ajustes" },
  // IA paga, colaboração e telas de produção profissional: não fazem parte do ALXclips
  "Chat do editor com IA": { short: "Chat IA", advanced: true }, "Gerar com IA": { short: "Gerar IA", advanced: true }, "Navegador de mídia": { short: "Navegador", advanced: true },
  "Metadados": { short: "Dados", advanced: true }, "Comentários": { short: "Notas", advanced: true }, "Versões": { short: "Versões", advanced: true },
};

/** Chave no localStorage do editor: o patch (EffectPreviewRuntime) lê a mesma. */
export const PREVIEW_SAMPLE_KEY = "alx-preview-sample";

export function railButton(label: string): { short: string; advanced: boolean } {
  const r = Object.hasOwn(RAIL, label) ? RAIL[label]! : undefined;
  return { short: r?.short ?? label, advanced: !!r?.advanced };
}

/** Ferramentas da linha do tempo que ficam atrás de "Avançado" (o dia a dia é: selecionar, cortar, mão, encaixe, marcador, dividir, excluir, trilha). */
const TOOLBAR_ADVANCED = ["Aparar e fechar espaço", "Deslocar conteúdo", "Edição de rolagem", "Deslizar", "Esticar velocidade", "Selecionar trilha", "Ferramenta zoom", "Áudio ao arrastar", "Seleção vinculada"];
export const toolbarAdvanced = (label: string): boolean => TOOLBAR_ADVANCED.some((p) => label.startsWith(p));

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}

const ASPECTS: [number, string][] = [[9 / 16, "9:16 Vertical"], [16 / 9, "16:9 Horizontal"], [1, "1:1 Quadrado"], [4 / 5, "4:5 Retrato"], [4 / 3, "4:3 Padrão"]];
export function aspectLabel(width: number, height: number): string {
  const r = width / height;
  return ASPECTS.find(([a]) => Math.abs(a - r) < 0.01)?.[1] ?? "Personalizada";
}

/** Linhas do painel "Detalhes" (o que o CapCut mostra quando nada está selecionado). */
export function projectDetails(p: Project, name: string): [string, string][] {
  const clips = p.tracks.flatMap((t) => t.clips);
  // mesma conta de clipEndMs (@alx/project), sem trazer o validador (ajv) para o navegador
  const end = Math.max(0, ...clips.map((c) => (c.type === "media" ? c.startMs + Math.round((c.outMs - c.inMs) / (c.speed ?? 1)) : c.startMs + c.durationMs)));
  const { width, height, fps } = p.format;
  return [
    ["Nome", name], ["Proporção", aspectLabel(width, height)], ["Resolução", `${width} × ${height}`], ["Taxa de quadros", `${fps} fps`],
    ["Duração", formatDuration(end)], ["Clipes", String(clips.length)],
  ];
}

export function uxCss(): string {
  return `
/* trilho: ícone com o nome embaixo (a coluna continua com 53px: o editor calcula o arrasto dos painéis com essa largura) */
.workspace-rail button[data-alx-label] { width: 49px !important; height: 48px !important; flex-direction: column !important; gap: 4px !important; padding: 4px 0 !important; border-radius: 9px !important; }
.workspace-rail button[data-alx-label]::after { content: attr(data-alx-label); font-size: 9.5px; font-weight: 600; line-height: 1; letter-spacing: -0.01em; color: var(--fg-3); white-space: nowrap; }
.workspace-rail button[data-alx-label][aria-pressed="true"]::after, .workspace-rail button[data-alx-label]:hover::after { color: var(--fg); }
.workspace-rail button[data-alx-label].alx-more { color: var(--fg-3); font-size: 18px; line-height: 1; }
/* sem a barra de menus (Arquivo, Editar, Clipe...): as abas do trilho cobrem o que se usa, e o salvamento e a exportação são do ALXclips */
.workspace-menu, .workspace-compact-menu { display: none !important; }
/* o que é avançado fica escondido até apertar "Mais" / "Avançado" */
[data-alx-adv="1"] { display: none !important; }
[data-alx-open="1"] [data-alx-adv="1"], [data-alx-open="1"][data-alx-adv="1"] { display: inline-flex !important; }
.workspace-timeline-toolbar .alx-more { flex: none !important; width: auto !important; min-width: 0 !important; margin: 0 8px !important; padding: 0 10px !important; height: 26px !important; white-space: nowrap; font-size: 11.5px; font-weight: 600; border: 1px solid var(--border); border-radius: 8px; color: var(--fg-2); }
.workspace-timeline-toolbar .alx-more:hover { background: var(--bg-3); color: var(--fg); }
/* Detalhes do projeto */
.alx-details { margin: 14px 14px 4px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-2); text-align: left; }
.alx-details h3 { margin: 0 0 8px; font-size: 13px; font-weight: 700; color: var(--fg); }
.alx-details dl { display: grid; grid-template-columns: auto 1fr; gap: 7px 14px; margin: 0; font-size: 12px; }
.alx-details dt { color: var(--fg-3); white-space: nowrap; }
.alx-details dd { margin: 0; color: var(--fg); text-align: right; overflow-wrap: anywhere; }
/* selo "Amostra" das miniaturas: a imagem de exemplo é proposital, não precisa avisar */
[data-preview-badge="sample"] { display: none !important; }
/* chave "Prévia com exemplo" do painel de efeitos */
.alx-preview-toggle { display: flex; align-items: center; gap: 8px; margin: 2px 12px 8px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-2); color: var(--fg-2); font-size: 12px; font-weight: 600; cursor: pointer; width: calc(100% - 24px); text-align: left; }
.alx-preview-toggle:hover { color: var(--fg); background: var(--bg-3); }
.alx-preview-toggle i { flex: none; width: 26px; height: 15px; border-radius: 99px; background: var(--border-strong); position: relative; transition: background .15s; }
.alx-preview-toggle i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 11px; height: 11px; border-radius: 50%; background: var(--fg); transition: transform .15s; }
.alx-preview-toggle[aria-pressed="true"] i { background: var(--accent); }
.alx-preview-toggle[aria-pressed="true"] i::after { transform: translateX(11px); }
/* a prévia se ajusta sozinha e a qualidade é automática: sem "Ajustar" (zoom) nem "Resolução total" (qualidade da reprodução); a resolução do vídeo está no botão Resolução */
[aria-label="Zoom da prévia"], [aria-label="Preview Zoom"], [aria-label="Qualidade da reprodução"], [aria-label="Playback quality"] { display: none !important; }
/* projeto novo e vazio: o cartão "Comece seu projeto" do editor é dispensável (o formato se escolhe no botão Resolução e a mídia se importa pela biblioteca) */
.workspace-empty-project { display: none !important; }
/* botão "Resolução" da barra do player */
.alx-format-slot { flex: none; display: block; margin-right: 6px; }
.alx-format-btn { display: inline-flex; align-items: center; gap: 6px; width: auto !important; min-width: 0 !important; height: 28px; padding: 0 10px; white-space: nowrap; font-size: 12px; font-weight: 700; color: var(--fg); background: var(--bg-2); border: 1px solid var(--border); border-radius: 8px; cursor: pointer; }
.alx-format-btn::before { content: "▭"; color: var(--accent); }
.alx-format-btn:hover { background: var(--bg-3); }
.alx-format-btn[aria-expanded="true"] { border-color: var(--accent); }
/* passo a passo: área destacada */
.alx-tour-hi { outline: 3px solid var(--accent) !important; outline-offset: -3px; box-shadow: inset 0 0 0 9999px color-mix(in srgb, var(--accent) 7%, transparent) !important; }
`;
}

type Rows = () => [string, string][];

/** Aplica o jeito simples no documento do editor e continua aplicando ao que ele redesenha. `refresh` atualiza o painel Detalhes. */
export function attachUx(doc: Document, getRows: Rows, onFormat?: () => void): { stop: () => void; refresh: () => void } {
  const style = doc.createElement("style");
  style.id = "alx-ux";
  style.textContent = uxCss();
  doc.head.appendChild(style);

  const toggle = (host: Element, label: [string, string], attr: "rail" | "bar") => {
    if (host.querySelector(":scope > .alx-more")) return;
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "alx-more inline-flex items-center justify-center rounded-md";
    const set = (open: boolean) => {
      b.textContent = attr === "rail" ? "⋯" : open ? "Menos" : "Avançado";
      b.dataset.alxLabel = open ? label[1] : label[0];
      b.setAttribute("aria-label", attr === "rail" ? (open ? "Mostrar menos abas" : "Mostrar mais abas") : open ? "Esconder ferramentas avançadas" : "Mostrar ferramentas avançadas");
    };
    set(false);
    b.addEventListener("click", () => {
      const open = host.getAttribute("data-alx-open") !== "1";
      host.setAttribute("data-alx-open", open ? "1" : "0");
      set(open);
    });
    // na barra, o botão vem antes do "Mais ferramentas" do próprio editor (o fim da barra some em telas estreitas)
    const more = attr === "bar" ? host.querySelector('[aria-label^="Mais ferramentas"]') : null;
    host.insertBefore(b, more);
  };

  const renderDetails = (box: Element) => {
    const rows = getRows();
    box.replaceChildren();
    const h = doc.createElement("h3");
    h.textContent = "Detalhes";
    const dl = doc.createElement("dl");
    for (const [k, v] of rows) {
      const dt = doc.createElement("dt");
      dt.textContent = k;
      const dd = doc.createElement("dd");
      dd.textContent = v;
      dl.append(dt, dd);
    }
    box.append(h, dl);
  };

  const apply = () => {
    const scroll = doc.querySelector(".workspace-rail-scroll");
    if (scroll) {
      for (const b of Array.from((doc.querySelector(".workspace-rail") ?? scroll).querySelectorAll("button:not(.alx-more)"))) {
        const label = b.getAttribute("aria-label");
        if (!label) continue;
        const { short, advanced } = railButton(label);
        if ((b as HTMLElement).dataset.alxLabel !== short) (b as HTMLElement).dataset.alxLabel = short;
        if (advanced && b.getAttribute("data-alx-adv") !== "1") b.setAttribute("data-alx-adv", "1");
      }
      toggle(scroll, ["Mais", "Menos"], "rail");
    }
    const bar = doc.querySelector(".workspace-timeline-toolbar");
    if (bar) {
      for (const b of Array.from(bar.querySelectorAll("button:not(.alx-more)"))) {
        const label = b.getAttribute("aria-label") ?? b.getAttribute("title") ?? "";
        if (toolbarAdvanced(label) && b.getAttribute("data-alx-adv") !== "1") b.setAttribute("data-alx-adv", "1");
      }
      toggle(bar, ["", ""], "bar");
    }
    // painel de efeitos: chave para ver as miniaturas na cena de exemplo (colorida) em vez do vídeo (cortes escuros ficam todos iguais)
    const lib = doc.querySelector(".workspace-effect-library");
    if (lib && !lib.querySelector(":scope > .alx-preview-toggle")) {
      const on = () => {
        try {
          return localStorage.getItem(PREVIEW_SAMPLE_KEY) !== "0"; // ligada por padrão, como no patch
        } catch {
          return true;
        }
      };
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "alx-preview-toggle";
      b.title = "Mostra as miniaturas dos efeitos em uma imagem colorida de exemplo, em vez do seu vídeo";
      b.append("Miniaturas com imagem de exemplo", doc.createElement("i"));
      b.setAttribute("aria-pressed", String(on()));
      b.addEventListener("click", () => {
        const next = !on();
        try {
          localStorage.setItem(PREVIEW_SAMPLE_KEY, next ? "1" : "0");
        } catch {
          /* sem armazenamento: vale só até recarregar */
        }
        b.setAttribute("aria-pressed", String(next));
        doc.defaultView?.dispatchEvent(new Event("alx:preview-source")); // o editor (patch) refaz as miniaturas
      });
      lib.querySelector(":scope > .workspace-panel-heading")?.after(b) ?? lib.prepend(b);
    }
    // botão "Resolução" no espaço vazio da barra de controles do player (dentro do editor, para andar junto com o layout sem atraso); o painel é da página
    const icons = onFormat ? doc.querySelector(".workspace-preview-controls > div:last-child")?.lastElementChild : null; // a última linha (a primeira é a barra de posição)
    if (icons && !icons.querySelector(":scope > .alx-format-slot")) {
      const slot = doc.createElement("span");
      slot.className = "alx-format-slot";
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "alx-format-btn";
      b.textContent = "Resolução";
      b.title = "Resolução, proporção, fps e qualidade";
      b.setAttribute("aria-label", "Formato do vídeo");
      b.setAttribute("aria-expanded", "false");
      b.addEventListener("click", () => onFormat?.());
      slot.append(b);
      icons.prepend(slot);
    }
    const empty = doc.querySelector(".workspace-inspector-empty");
    if (empty && !empty.querySelector(":scope > .alx-details")) {
      const box = doc.createElement("div");
      box.className = "alx-details";
      renderDetails(box);
      empty.prepend(box);
    }
  };

  let queued = false;
  const obs = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      apply();
    });
  });
  apply();
  obs.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label"] });

  return {
    stop: () => {
      obs.disconnect();
      style.remove();
    },
    refresh: () => {
      const box = doc.querySelector(".workspace-inspector-empty > .alx-details");
      if (box) renderDetails(box);
    },
  };
}

/** Destaca uma área do editor (ou nenhuma) para o passo a passo. */
export function highlight(doc: Document, selector: string | null): void {
  doc.querySelectorAll(".alx-tour-hi").forEach((e) => e.classList.remove("alx-tour-hi"));
  if (selector) doc.querySelector(selector)?.classList.add("alx-tour-hi");
}
