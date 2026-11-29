/** Resultado da volta da Twitch (`/app?twitch=…`, ver handleCallback). */
const RESULT: Record<string, { ok?: boolean; text: string }> = {
  ok: { ok: true, text: "Twitch conectada. Já dá para ligar um monitor." },
  nova: { text: "Sua conta da Twitch é muito nova para ser conectada. Tente de novo mais tarde." },
  ocupada: { text: "Essa Twitch já está ligada a outra conta." },
  outra: { text: "Sua conta já está ligada a outra Twitch." },
};

/** Aviso do topo de Monitores para quem criou a conta por e-mail. */
export function TwitchConnect({ connected, result }: { connected: boolean | null; result?: string }) {
  const msg = result ? RESULT[result] : undefined;
  return (
    <>
      {msg && (msg.ok ? connected !== false : connected !== true) && (
        <p role={msg.ok ? "status" : "alert"} className={`mb-4 rounded-xl border px-4 py-3 ${msg.ok ? "border-success/35 bg-success/10 text-success-text" : "border-warning/35 bg-warning/10 text-warning-text"}`}>{msg.text}</p>
      )}
      {connected === false && (
        <div className="mb-5 flex items-center gap-4 rounded-[18px] border-[1.5px] border-accent bg-[#141a30] px-[22px] py-5">
          <div className="flex-1">
            <h2 className="font-display text-xl font-bold">Conecte sua Twitch</h2>
            <p className="text-text-2">Ela é necessária para ligar monitores. O teste grátis de 7 dias começa na hora em que você conecta.</p>
          </div>
          <a href="/api/auth/conectar-twitch" className="flex-none rounded-control bg-accent px-5 py-3 font-bold text-white hover:bg-accent-hover hover:text-white">Conectar Twitch</a>
        </div>
      )}
    </>
  );
}
