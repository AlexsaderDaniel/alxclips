/** Interpreta o retorno do OAuth (`/callback?...`). Valida o state antes de qualquer outra coisa. */
export function parseCallback(requestUrl: string, expectedState: string): { code: string } | { error: string } {
  const params = new URL(requestUrl, "http://localhost").searchParams;
  if (params.get("state") !== expectedState) return { error: "state inválido" };
  const err = params.get("error");
  if (err) return { error: params.get("error_description") ?? err };
  const code = params.get("code");
  if (!code) return { error: "código ausente" };
  return { code };
}
