import type { Asset } from "@alx/project";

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
export function takePick<T extends { name: string; size: number }>(picks: T[], item: NewItem): T | undefined {
  const k = picks.findIndex((f) => f.name === item.name && (item.fileSize === 0 || f.size === item.fileSize));
  return k < 0 ? undefined : picks.splice(k, 1)[0];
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
 * Escuta, dentro do editor (iframe da mesma origem), os arquivos que a pessoa escolhe ou solta para importar, e os entrega à página.
 * Fase de captura: roda antes do editor, que limpa o campo logo depois de ler. Devolve a função que para de escutar.
 */
export function capturePicks(doc: Document, onFiles: (files: File[]) => void): () => void {
  const onChange = (e: Event) => {
    const t = e.target as HTMLInputElement | null;
    if (t?.tagName === "INPUT" && t.type === "file" && t.files?.length) onFiles(Array.from(t.files));
  };
  const onDrop = (e: DragEvent) => {
    if (e.dataTransfer?.files?.length) onFiles(Array.from(e.dataTransfer.files));
  };
  doc.addEventListener("change", onChange, true);
  doc.addEventListener("drop", onDrop, true);
  return () => {
    doc.removeEventListener("change", onChange, true);
    doc.removeEventListener("drop", onDrop, true);
  };
}
