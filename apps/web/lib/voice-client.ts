/** Texto em voz no navegador: pedir o áudio ao servidor e levá-lo para um projeto novo. */
import { assetFromUpload } from "./editor-import";

/** "6,4 s". */
export const formatSeconds = (ms: number): string => `${String(Math.round(ms / 100) / 10).replace(".", ",")} s`;

/** Nome do arquivo com a hora: voz-ia-090507.wav. */
export function voiceFileName(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `voz-ia-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.wav`;
}

async function failure(r: Response, fallback: string): Promise<Error> {
  return new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? fallback);
}

/** Gera o áudio (WAV) de um texto com uma voz. O erro tem a mensagem do servidor, pronta para mostrar. */
export async function requestVoice(text: string, voice: string, fetchFn: typeof fetch = fetch): Promise<{ blob: Blob; durationMs: number }> {
  const r = await fetchFn("/api/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, voice }) });
  if (!r.ok) throw await failure(r, "Não foi possível gerar a voz.");
  return { blob: await r.blob(), durationMs: Number(r.headers.get("x-duration-ms") ?? 0) };
}

/**
 * Cria um projeto em branco, sobe o áudio e o registra no projeto (aparece no Banco de mídia do editor, pronto para arrastar para a linha do tempo).
 * Devolve o id do projeto para abrir no editor.
 */
export async function createProjectWithVoice(
  blob: Blob,
  durationMs: number,
  name: string,
  fetchFn: typeof fetch = fetch,
  newId: () => string = () => crypto.randomUUID(),
): Promise<string> {
  const created = await fetchFn("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aspect: "9:16" }) });
  if (!created.ok) throw await failure(created, "Não foi possível criar o projeto.");
  const { id } = (await created.json()) as { id: string };
  const assetId = newId();
  const q = new URLSearchParams({ id: assetId, name, durationMs: String(Math.round(durationMs)) });
  const up = await fetchFn(`/api/projects/${id}/assets?${q}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: blob });
  if (!up.ok) throw await failure(up, "Não foi possível enviar o áudio.");
  const { storageKey } = (await up.json()) as { storageKey: string };
  const cur = await fetchFn(`/api/projects/${id}`);
  if (!cur.ok) throw await failure(cur, "Não foi possível abrir o projeto.");
  const { doc, revision } = (await cur.json()) as { doc: { assets: unknown[] } & Record<string, unknown>; revision: number };
  const asset = assetFromUpload({ id: assetId, name, type: "audio", fileSize: blob.size, duration: durationMs / 1000, width: 0, height: 0, hasAudio: true }, storageKey);
  const put = await fetchFn(`/api/projects/${id}`, {
    method: "PUT",
    headers: { "content-type": "application/json", "if-match": String(revision) },
    body: JSON.stringify({ ...doc, assets: [...doc.assets, asset], revision }),
  });
  if (!put.ok) throw await failure(put, "Não foi possível guardar o áudio no projeto.");
  return id;
}
