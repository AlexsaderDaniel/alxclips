/**
 * Tema do editor (OpenReel) na paleta do ALXclips. Como a tradução, é feito por fora: um <style> entra no iframe (mesma origem)
 * e sobrescreve as variáveis de cor do editor, sem alterar o OpenReel. O teste confere que a paleta é a do globals.css do site.
 */
export const PALETTE = {
  bg: "#0a0a0b",
  bgSide: "#0e0e10",
  surface: "#141416",
  surface2: "#1c1c20",
  surface3: "#27272c",
  line: "#2c2c32",
  line2: "#45454d",
  text: "#f5f6f8",
  text2: "#b4b6bf",
  text3: "#8f929d",
  accent: "#2f5bff",
  accentHover: "#4067ff",
  accentSoft: "#8fa8ff",
} as const;

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const round1 = (v: number) => Math.round(v * 10) / 10;

/** "#rrggbb" → "H S% L%" (formato das variáveis HSL do shadcn, sem vírgulas). */
export function hexToHsl(hex: string): string {
  const [r, g, b] = rgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `${round1((h * 60 + 360) % 360)} ${round1(s * 100)}% ${round1(l * 100)}%`;
}

/** Mistura `a` com `b` (t = parte de `a`): serve para o tom azulado escuro de seleção e de destaque suave. */
function mix(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((v, i) => Math.round(v * t + y[i]! * (1 - t)).toString(16).padStart(2, "0")).join("");
}

const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(", ")}, ${a})`;

export function editorThemeCss(): string {
  const P = PALETTE;
  const vars: Record<string, string> = {
    // variáveis do próprio OpenReel
    bg: P.bg, "bg-1": P.bgSide, "bg-2": P.surface, "bg-3": P.surface3, "bg-elev": P.surface2,
    border: P.line, "border-strong": P.line2,
    fg: P.text, "fg-2": P.text2, "fg-3": P.text3, "fg-muted": P.text3,
    hover: P.surface2, selected: mix(P.accent, P.surface, 0.18),
    "track-bg": P.bgSide, "tl-bg": P.bg, "stage-bg": "#060607", "screen-bg": "#060607",
    accent: P.accent, "accent-strong": P.accentHover, "accent-soft": mix(P.accent, P.surface, 0.16), "accent-fg": "#ffffff", "accent-glow": rgba(P.accent, 0.35),
    waveform: rgba(P.accentSoft, 0.85),
    // variáveis HSL (shadcn) usadas pelos botões, janelas e campos
    background: hexToHsl(P.bg), foreground: hexToHsl(P.text), card: hexToHsl(P.surface), "card-foreground": hexToHsl(P.text),
    popover: hexToHsl(P.surface2), "popover-foreground": hexToHsl(P.text), primary: hexToHsl(P.accent), "primary-foreground": hexToHsl("#ffffff"),
    secondary: hexToHsl(P.surface2), "secondary-foreground": hexToHsl(P.text), muted: hexToHsl(P.surface2), "muted-foreground": hexToHsl(P.text3),
    "accent-hsl": hexToHsl(P.surface3), "accent-foreground": hexToHsl(P.text), input: hexToHsl(P.line), ring: hexToHsl(P.accent),
  };
  const decls = Object.entries(vars).map(([k, v]) => `  --${k}: ${v} !important;`).join("\n");
  return [
    `html[data-theme="dark"], html.dark {`,
    decls,
    `}`,
    // a logo do OpenReel dá lugar à do ALXclips
    `.workspace-brand img { content: url(/alx-logo.svg) !important; }`,
  ].join("\n");
}

/** Aplica o tema (e o nome da aba) no documento do editor. Devolve a função que desfaz. */
export function attachTheme(doc: Document): () => void {
  const style = doc.createElement("style");
  style.id = "alx-theme";
  style.textContent = editorThemeCss();
  doc.head.appendChild(style);
  const title = doc.title;
  doc.title = "ALXclips";
  // o nome da marca no editor sai igual ao do site: "ALX" claro e "clips" azul (o texto vem inteiro, e quem o cria é a tradução)
  const brand = new MutationObserver(() => {
    const t = Array.from(doc.querySelector(".workspace-brand")?.childNodes ?? []).find((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue?.trim() === "ALXclips");
    if (!t) return;
    const clips = doc.createElement("span");
    clips.textContent = "clips";
    clips.style.color = PALETTE.accentSoft;
    const word = doc.createElement("span"); // um só elemento: o botão é flex com espaço entre os filhos
    word.append("ALX", clips);
    (t as ChildNode).replaceWith(word);
    brand.disconnect();
  });
  brand.observe(doc.body, { subtree: true, childList: true, characterData: true });
  return () => {
    brand.disconnect();
    style.remove();
    doc.title = title;
  };
}
