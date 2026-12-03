export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string): boolean => UUID.test(s);

/** Roda o handler e devolve como resposta qualquer Response lançada (401/403 das guardas). */
export async function guard(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Response) return err;
    console.error(err);
    return json(500, { error: "Algo deu errado do nosso lado. Tente de novo." });
  }
}

/** Lê o corpo contando os bytes que chegam (o content-length pode faltar ou mentir); passou de `maxBytes`: lança 413 sem ler o resto. */
async function readCapped(req: Request, maxBytes: number): Promise<string> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw json(413, { error: "Os dados enviados passam do tamanho máximo." });
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Com `maxBytes`, o corpo é limitado antes de virar objeto (rota que recebe um documento grande); sem ele, como sempre. */
export async function readJson(req: Request, maxBytes?: number): Promise<Record<string, unknown> | null> {
  const text = maxBytes === undefined ? null : await readCapped(req, maxBytes);
  try {
    const v = text === null ? await req.json() : JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}