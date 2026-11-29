import type { EmailConfig } from "./config";

export type Send = (to: string, subject: string, text: string) => Promise<void>;

/** E-mails pelo Resend; trocar de serviço é trocar só esta função. Sem chave (só no PC), o texto sai no terminal. */
export function mailer(cfg: EmailConfig, fetchFn: typeof fetch = fetch): Send {
  return async (to, subject, text) => {
    if (!cfg.resendKey) {
      console.log(`[e-mail para ${to}] ${subject}\n${text}`);
      return;
    }
    const res = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.resendKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: cfg.from, to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend respondeu ${res.status}`);
  };
}
