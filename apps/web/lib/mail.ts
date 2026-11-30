import type { EmailConfig } from "./config";

export type Attachment = { filename: string; content: string };
export type Send = (to: string, subject: string, text: string, html?: string, attachments?: Attachment[]) => Promise<void>;

/**
 * O e-mail de criar conta e de trocar a senha. HTML de e-mail: só tabelas e estilo na própria marca (os leitores
 * ignoram folhas de estilo), cores do globals.css e imagem em PNG. O link é nosso, sem texto digitado por ninguém.
 */
export function linkEmail(link: string): { subject: string; text: string; html: string } {
  const origin = new URL(link).origin;
  const font = "font-family:'Hanken Grotesk',Segoe UI,Helvetica,Arial,sans-serif";
  return {
    subject: "Seu link do ALXclips",
    text: `Abra o link para escolher a sua senha no ALXclips:\n\n${link}\n\nEle vale por 1 hora e funciona uma vez. Se não foi você que pediu, ignore este e-mail.`,
    html: `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>Seu link do ALXclips</title></head>
<body style="margin:0;padding:0;background:#0a0a0b">
<div style="display:none;max-height:0;overflow:hidden">Escolha a sua senha. O link vale por 1 hora.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0a0a0b"><tr><td align="center" style="padding:32px 16px;${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td align="center" style="padding-bottom:20px;font-size:24px;font-weight:800;color:#f5f6f8">ALX<span style="color:#8fa8ff">clips</span></td></tr>
<tr><td align="center" bgcolor="#141416" style="background:#141416;border:1px solid #2c2c32;border-top:4px solid #2f5bff;border-radius:18px;padding:32px 28px">
<img src="${origin}/email/alxinho.png" width="120" height="140" alt="Alxinho, o mascote do ALXclips" style="display:block;border:0">
<h1 style="margin:20px 0 8px;font-size:24px;line-height:1.3;color:#f5f6f8">Falta só a sua senha</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#b4b6bf">Clique no botão para escolher a sua senha e entrar no ALXclips.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#2f5bff" style="background:#2f5bff;border-radius:12px"><a href="${link}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">Escolher minha senha</a></td></tr></table>
<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#b4b6bf">O link vale por <strong style="color:#f5f6f8">1 hora</strong> e funciona uma vez.</p>
<p style="margin:20px 0 0;border-top:1px solid #2c2c32;padding-top:16px;font-size:12px;line-height:1.6;color:#8f929d">Se o botão não abrir, copie este endereço no navegador:<br><a href="${link}" style="color:#8fa8ff;word-break:break-all">${link}</a></p>
</td></tr>
<tr><td align="center" style="padding-top:20px;font-size:12px;line-height:1.6;color:#8f929d">Se não foi você que pediu, ignore este e-mail.<br>ALXclips · cortes das suas lives</td></tr>
</table>
</td></tr></table>
</body>
</html>`,
  };
}

/** E-mails pelo Resend; trocar de serviço é trocar só esta função. Sem chave (só no PC), o texto sai no terminal. */
export function mailer(cfg: EmailConfig, fetchFn: typeof fetch = fetch): Send {
  return async (to, subject, text, html, attachments) => {
    if (!cfg.resendKey) {
      console.log(`[e-mail para ${to}] ${subject}\n${text}`);
      return;
    }
    const res = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.resendKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: cfg.from, to: [to], subject, text, html,
        attachments: attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "utf8").toString("base64") })),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend respondeu ${res.status}`);
  };
}
