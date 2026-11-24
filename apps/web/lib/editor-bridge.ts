/** Protocolo postMessage entre a página do editor e o OpenReel dentro do iframe (veja patches/openreel-bridge.patch). */

export type LoadMessage = { type: "alx:load"; project: unknown; media: Record<string, string> };
export type EditorMessage = { type: "alx:ready" } | { type: "alx:change"; project: unknown } | { type: "alx:error"; message: string };

/** Só aceita mensagens do iframe do editor, vindas da origem esperada. */
export function trustedEditorMessage(
  e: { origin: string; source: unknown; data: unknown },
  o: { origin: string; frame: unknown },
): EditorMessage | null {
  if (e.origin !== o.origin || e.source !== o.frame) return null;
  const d = e.data as { type?: unknown } | null;
  if (!d || typeof d !== "object") return null;
  return d.type === "alx:ready" || d.type === "alx:change" || d.type === "alx:error" ? (d as EditorMessage) : null;
}

/** Mapa mediaId -> URL (mesma origem) dos arquivos do projeto. */
export function mediaUrls(assetIds: string[]): Record<string, string> {
  return Object.fromEntries(assetIds.map((id) => [id, `/api/assets/${id}/file`]));
}

export const editorSrc = (hostOrigin: string) => `/editor/index.html?host=${encodeURIComponent(hostOrigin)}#/editor`;
