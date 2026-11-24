"use client";

import { useCallback, useEffect, useState } from "react";

type Monitor = { id: string; channelLogin: string; status: string; captureMode: string; minutesMonitored: number; moments: number; errorMessage: string | null };

const STATUS: Record<string, string> = {
  pending: "Iniciando",
  waiting_live: "Aguardando entrar no ar",
  running: "Monitorando",
  paused: "Pausado",
  stopped: "Parado",
  error: "Erro de conexão",
};

const HELP: Record<"chat" | "audio" | "both", string> = {
  chat: "O monitor marca o momento quando as pessoas reagem no chat de uma vez (muitas mensagens, risadas, emotes). Funciona quando o chat da live tem gente reagindo; se o chat quase não anda, nada é marcado.",
  audio: "O monitor marca o momento quando o som da live sobe de repente (grito, risada, reação forte). Não depende do chat. Funciona melhor quando a voz do streamer é o som principal; música ou jogo muito alto o tempo todo atrapalham.",
  both: "O monitor usa os dois sinais: marca quando o chat dispara e também quando o som da live sobe. Gera mais cortes, e alguns podem ser descartados na revisão.",
};

export function MonitoresPanel() {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [link, setLink] = useState("");
  const [detection, setDetection] = useState<"chat" | "audio" | "both">("chat");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/monitors");
    if (r.ok) setMonitors(await r.json());
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const r = await fetch("/api/monitors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link, detection }) });
    const body = await r.json();
    if (!r.ok) setMsg(body.error);
    else setLink("");
    load();
  }

  async function clipNow(id: string) {
    setMsg(null);
    const r = await fetch(`/api/monitors/${id}/clip-now`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const body = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Corte pedido: ele aparece em Cortes em cerca de 20 segundos." : (body.error ?? "Não foi possível cortar agora."));
  }

  async function resume(id: string) {
    setMsg(null);
    const r = await fetch(`/api/monitors/${id}/resume`, { method: "POST" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) setMsg(body.error ?? "Não foi possível retomar.");
    load();
  }

  async function remove(id: string, channel: string) {
    if (!window.confirm(`Excluir ${channel} da lista? Os cortes já aprovados continuam disponíveis.`)) return;
    setMsg(null);
    const r = await fetch(`/api/monitors/${id}`, { method: "DELETE" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) setMsg(body.error ?? "Não foi possível excluir.");
    load();
  }

  async function stop(id: string) {
    await fetch(`/api/monitors/${id}/stop`, { method: "POST" });
    load();
  }

  return (
    <section>
      <form onSubmit={start}>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Cole o link da live" size={50} />
        <select value={detection} onChange={(e) => setDetection(e.target.value as "chat" | "audio" | "both")} aria-label="Como detectar os momentos">
          <option value="chat">Pelo chat</option>
          <option value="audio">Pelo volume da live</option>
          <option value="both">Pelo chat e pelo volume</option>
        </select>
        <button type="submit">Monitorar</button>
      </form>
      <p>{HELP[detection]}</p>
      <details>
        <summary>Como usar o monitor</summary>
        <ul>
          <li>O monitor assiste à live por você e separa os melhores momentos em <strong>Cortes</strong>. Você revisa, aprova e edita.</li>
          <li>Nos primeiros 1 a 2 minutos ele só está aprendendo o ritmo normal da live: ainda não gera cortes.</li>
          <li>Quanto mais ele observa, mais certeiro fica. Para o resultado melhorar, aprove e descarte os cortes que aparecem.</li>
          <li>Quando a live acaba, o monitor fica em "Aguardando entrar no ar" e volta a monitorar sozinho quando o canal abrir de novo. Para encerrar de vez, clique em <strong>Parar</strong>.</li>
          <li>Seu plano gera até 10 cortes automáticos por hora em cada live, para a lista de revisão não encher. O <strong>Cortar agora</strong> não conta nesse limite.</li>
          <li>Aconteceu algo e o monitor não marcou? Clique em <strong>Cortar agora</strong> logo depois: ele guarda os últimos 45 segundos.</li>
          <li>O vídeo fica guardado poucos minutos. Cortes não aprovados em 48 horas são apagados.</li>
        </ul>
      </details>
      {msg && <p role="alert">{msg}</p>}
      <ul>
        {monitors.map((m) => (
          <li key={m.id}>
            {m.channelLogin} — {STATUS[m.status] ?? m.status} — {m.moments} cortes
            {m.status === "running" && m.captureMode === "buffer" && <button onClick={() => clipNow(m.id)}>Cortar agora (últimos 45 s)</button>}
            {["pending", "waiting_live", "running", "paused"].includes(m.status) && <button onClick={() => stop(m.id)}>Parar</button>}
            {(m.status === "stopped" || m.status === "error") && (
              <>
                <button onClick={() => resume(m.id)}>Retomar</button>
                <button onClick={() => remove(m.id, m.channelLogin)}>Excluir</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}