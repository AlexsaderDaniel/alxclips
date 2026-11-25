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

/** Mapa mediaId -> URL (mesma origem) dos arquivos do projeto, na versão leve (proxy) quando existe: só a prévia usa; o render usa o original. */
export function mediaUrls(assetIds: string[]): Record<string, string> {
  return Object.fromEntries(assetIds.map((id) => [id, `/api/assets/${id}/file?proxy=1`]));
}

export const editorSrc = (hostOrigin: string) => `/editor/index.html?host=${encodeURIComponent(hostOrigin)}#/editor`;

/** JSON com chaves em ordem fixa: compara documentos sem depender da ordem das propriedades (o jsonb do Postgres a reordena). */
export function canonicalJson(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : val,
  );
}
