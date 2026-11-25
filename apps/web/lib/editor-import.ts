import type { Asset } from "@alx/project";
import { editorAccepts, normalizeFile } from "./media-sniff";

/** O que o ALXclips precisa saber de uma mídia que a pessoa importou no editor. */
export type NewItem = { id: string; name: string; type: "video" | "audio" | "image"; fileSize: number; duration: number; width: number; height: number; hasAudio: boolean };

type OrItem = { id?: string; name?: string; type?: string; metadata?: { duration?: number; width?: number; height?: number; fileSize?: number; hasAudio?: boolean } };

/** Itens da biblioteca do editor que o projeto ainda não conhece (só áudio, vídeo e imagem; legendas e outros ficam de fora). */
export function newMediaItems(items: OrItem[], known: Set<string>): NewItem[] {
  const out: NewItem[] = [];
  for (const i of items) {
    if (!i.id || known.has(i.id) || (i.type !== "video" && i.type !== "audio" && i.type !== "image")) continue;
    const m = i.metadata ?? {};
    out.push({ id: i.id, name: i.name ?? "", type: i.type, fileSize: m.fileSize ?? 0, duration: m.duration ?? 0, width: m.width ?? 0, height: m.height ?? 0, hasAudio: m.hasAudio ?? true });
  }
  return out;
}

/**
 * O editor guarda o arquivo importado só em memória e não o entrega a ninguém. Quem entrega é a página (ela vê o arquivo escolhido).
 * Casa o item novo com o arquivo pelo nome e, quando o item informa o tamanho, também pelo tamanho; o arquivo sai da lista.
 */
export function takePick<T extends { name: string; size: number; type?: string }>(picks: T[], item: NewItem): T | undefined {
  // o tipo tem de bater (vídeo com vídeo, áudio com áudio...): senão a miniatura JPEG de um vídeo, que tem o mesmo nome, seria enviada no lugar dele
  const sameKind = (f: T) => !f.type || f.type.split("/")[0] === item.type;
  const k = picks.findIndex((f) => f.name === item.name && sameKind(f) && (item.fileSize === 0 || f.size === item.fileSize));
  return k < 0 ? undefined : picks.splice(k, 1)[0];
}

/**
 * Mídia que a pessoa excluiu da biblioteca do editor: estava nela na leitura anterior, já não está, e nenhum clipe usa.
 * O projeto (JSON) guarda a lista de arquivos e recria a biblioteca a cada abertura; sem tirar a mídia dessa lista, o item excluído volta sozinho.
 */
export function deletedMedia(prev: Set<string>, items: { id?: string }[], clips: { mediaId?: string }[]): string[] {
  const now = new Set(items.map((i) => i.id));
  const used = new Set(clips.map((c) => c.mediaId));
  return [...prev].filter((id) => !now.has(id) && !used.has(id));
}

/** Asset de upload para entrar no JSON do projeto (a chave de armazenamento vem do servidor). */
export function assetFromUpload(item: NewItem, storageKey: string): Asset {
  return {
    id: item.id,
    kind: item.type,
    origin: "upload",
    storageKey,
    ...(item.type !== "image" && item.duration > 0 ? { durationMs: Math.round(item.duration * 1000) } : {}),
    ...(item.type === "video" && item.width && item.height ? { width: item.width, height: item.height } : {}),
    hasAudio: item.type === "audio" ? true : item.type === "image" ? false : item.hasAudio,
    createdBy: { kind: "user", actor: "user" },
  };
}

/**
 * Escuta, dentro do editor (iframe da mesma origem), os arquivos que a pessoa escolhe ou solta para importar.
 * Fase de captura: roda antes do editor, que limpa o campo logo depois de ler.
 * - Arquivo que o editor aceita passa direto (e é entregue à página em `onFiles`, para subir ao servidor).
 * - Arquivo com tipo errado ou vazio (um MP3 chamado .mpeg, um .m4a...) é corrigido pelo conteúdo e só então entregue ao editor,
 *   que de outro modo o recusaria em silêncio.
 * - Formato que o editor não decodifica vai para `onRejected`, para a pessoa ser avisada.
 * Devolve a função que para de escutar.
 */
export function capturePicks(doc: Document, onFiles: (files: File[]) => void, onRejected: (names: string[]) => void = () => undefined): () => void {
  const win = doc.defaultView!;
  const reissued = new WeakSet<Event>(); // eventos que nós mesmos refizemos com os arquivos corrigidos
  const input = () => doc.querySelector<HTMLInputElement>("input[type=file]");

  async function fixAndFeed(files: File[], into: HTMLInputElement) {
    const done = await Promise.all(files.map((f) => normalizeFile(f, win.File)));
    const ok = done.flatMap((r) => (r.ok ? [r.file] : []));
    const bad = done.flatMap((r) => (r.ok ? [] : [r.name]));
    if (bad.length) onRejected(bad);
    if (!ok.length) return;
    const dt = new win.DataTransfer();
    ok.forEach((f) => dt.items.add(f));
    into.files = dt.files;
    const ev = new win.Event("change", { bubbles: true });
    reissued.add(ev);
    into.dispatchEvent(ev);
  }

  const onChange = (e: Event) => {
    const t = e.target as HTMLInputElement | null;
    if (t?.tagName !== "INPUT" || t.type !== "file" || !t.files?.length) return;
    const files = Array.from(t.files);
    if (reissued.has(e) || files.every((f) => editorAccepts(f.type))) return onFiles(files); // nada a corrigir: segue para o editor
    e.stopPropagation();
    e.stopImmediatePropagation();
    void fixAndFeed(files, t);
  };
  // Arrastar um item da biblioteca para a linha do tempo: o Chrome entrega a miniatura (JPEG de 160x90) como se fosse um arquivo solto,
  // e o editor a importa como IMAGEM (o "vídeo que vira imagem"). Arrasto que começou dentro do editor nunca é importação de arquivo:
  // o "soltar" é refeito sem os arquivos, e o editor usa o próprio item da biblioteca.
  let internalDrag = false;
  const reissuedDrops = new WeakSet<Event>();
  const onDragStart = () => (internalDrag = true);
  const onDragEnd = () => (internalDrag = false);
  const onDrop = (e: DragEvent) => {
    if (reissuedDrops.has(e)) return;
    const dt = e.dataTransfer;
    if (internalDrag) {
      internalDrag = false;
      if (!dt?.files?.length) return; // arrasto interno sem arquivo: segue normal
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const clean = new win.DataTransfer();
      for (const t of Array.from(dt.types)) {
        if (t === "Files") continue;
        try {
          clean.setData(t, dt.getData(t));
        } catch {
          /* tipo que não dá para copiar: o editor não precisa dele */
        }
      }
      const ev = new win.DragEvent("drop", { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, dataTransfer: clean });
      reissuedDrops.add(ev);
      (e.target as Element).dispatchEvent(ev);
      return;
    }
    const files = Array.from(dt?.files ?? []);
    if (!files.length) return;
    const into = input();
    if (!into || files.every((f) => editorAccepts(f.type))) return onFiles(files);
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    void fixAndFeed(files, into); // o que foi solto entra pelo mesmo caminho da escolha de arquivo
  };
  doc.addEventListener("change", onChange, true);
  doc.addEventListener("drop", onDrop, true);
  doc.addEventListener("dragstart", onDragStart, true);
  doc.addEventListener("dragend", onDragEnd, true);
  return () => {
    doc.removeEventListener("change", onChange, true);
    doc.removeEventListener("drop", onDrop, true);
    doc.removeEventListener("dragstart", onDragStart, true);
    doc.removeEventListener("dragend", onDragEnd, true);
  };
}
