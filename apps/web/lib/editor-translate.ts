import { translate } from "./editor-i18n";

const ATTRS = ["placeholder", "title", "aria-label", "alt"];
// texto que o usuário digita ou que é código: nunca mexe. Só seletores por atributo: ler isContentEditable força o navegador
// a recalcular o layout a cada texto (no meio das trocas), o que trava o editor.
const SKIP = "script,style,textarea,input,code,pre,[contenteditable]:not([contenteditable='false'])";

const skip = (el: Element | null) => !!el?.closest(SKIP);

function fixText(n: Text) {
  if (skip(n.parentElement)) return;
  const t = translate(n.data);
  if (t !== null) n.data = t;
}

function fixAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const t = translate(v);
    if (t !== null) el.setAttribute(a, t);
  }
}

/** `checked`: o elemento de cima já foi conferido com `skip`; dentro dele basta olhar cada filho. */
function walk(root: Node, checked = false) {
  if (root.nodeType === Node.TEXT_NODE) return checked ? fixTextUnchecked(root as Text) : fixText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  fixAttrs(el); // dicas e títulos valem também em campos de texto; só o conteúdo digitado é intocável
  if (checked ? el.matches(SKIP) : skip(el)) return;
  for (const c of Array.from(el.childNodes)) walk(c, true);
}

function fixTextUnchecked(n: Text) {
  const t = translate(n.data);
  if (t !== null) n.data = t;
}

/**
 * Traduz o editor que está no iframe (mesma origem) e continua traduzindo o que ele desenhar depois. O texto em português
 * não tem tradução de volta (veja o teste de idempotência), então as alterações que fazemos não geram laço.
 * Devolve a função que para de observar.
 */
export function attachTranslator(doc: Document): () => void {
  walk(doc.body);
  // freio de segurança: se algo no editor brigar com a tradução (trocas sem parar), para de traduzir em vez de travar a página
  let windowStart = Date.now();
  let calls = 0;
  const obs = new MutationObserver((records) => {
    if (Date.now() - windowStart > 1000) [windowStart, calls] = [Date.now(), 0];
    calls += records.length;
    if (calls > 20_000) {
      obs.disconnect();
      const r = records[0];
      console.error("[editor-translate] desligado: trocas demais por segundo", r?.type, r?.target?.nodeName, (r?.target as Text)?.data ?? (r?.target as Element)?.getAttribute?.(r?.attributeName ?? ""));
      return;
    }
    for (const r of records) {
      if (r.type === "characterData") fixText(r.target as Text);
      else if (r.type === "attributes") fixAttrs(r.target as Element);
      else r.addedNodes.forEach((n) => walk(n));
    }
  });
  obs.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  return () => obs.disconnect();
}
