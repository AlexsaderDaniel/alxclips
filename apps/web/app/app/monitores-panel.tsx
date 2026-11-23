"use client";

import { useCallback, useEffect, useState } from "react";

type Monitor = { id: string; channelLogin: string; status: string; minutesMonitored: number; moments: number; errorMessage: string | null };

const STATUS: Record<string, string> = {
  pending: "Iniciando",
  waiting_live: "Aguardando entrar no ar",
  running: "Monitorando",
  paused: "Pausado",
  stopped: "Parado",
  error: "Erro de conexão",
};

export function MonitoresPanel() {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [link, setLink] = useState("");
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
    const r = await fetch("/api/monitors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link }) });
    const body = await r.json();
    if (!r.ok) setMsg(body.error);
    else setLink("");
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
        <button type="submit">Monitorar</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
      <ul>
        {monitors.map((m) => (
          <li key={m.id}>
            {m.channelLogin} — {STATUS[m.status] ?? m.status} — {m.moments} cortes
            {["pending", "waiting_live", "running", "paused"].includes(m.status) && <button onClick={() => stop(m.id)}>Parar</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}