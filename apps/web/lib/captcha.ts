/** Confere no servidor o captcha do Cloudflare Turnstile. Sem resposta da Cloudflare, recusa. */
export async function verifyCaptcha(token: unknown, ip: string, secret: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const res = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok && ((await res.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}
