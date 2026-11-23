"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Moment = { id: string; monitorId: string; score: number; reason: string; state: string; startTs: number; endTs: number; assetId?: string; channelLogin?: string };
type Tab = "pending" | "approved" | "discarded";

const TAB_LABEL: Record<Tab, string> = { pending: "Pendentes", approved: "Aprovados", discarded: "Descartados" };
const REASON: Record<string, string> = { chat_spike: "Pico de chat", laughter: "Risada", scream: "Grito", hype: "Hype", manual: "Manual" };
const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "ws://localhost:3001/ws";

function ago(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `há ${s} s`;
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  return `há ${Math.round(s / 3600)} h`;
}

export function CortesPanel() {
  const [tab, setTab] = useState<Tab>("pending");
  const [moments, setMoments] = useState<Moment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fresh, setFresh] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [startAdj, setStartAdj] = useState(0);
  const [endAdj, setEndAdj] = useState(0);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const latestId = useRef<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const load = useCallback(async (t: Tab) => {
    const r = await fetch(`/api/moments?state=${t}`);
    if (!r.ok) return;
    const list: Moment[] = await r.json();
    setMoments(list);
    setFresh(0);
    setSelectedId((cur) => (cur && list.some((m) => m.id === cur) ? cur : (list[0]?.id ?? null)));
    if (t === "pending" && list[0]) latestId.current = list[0].id;
  }, []);

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  // tempo real, com reconexão e reposição dos cortes perdidos
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    const open = () => {
      const q = latestId.current ? `?since=${latestId.current}` : "";
      ws = new WebSocket(REALTIME_URL + q);
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.type !== "moment") return;
        const m: Moment = data.moment;
        if (m.state === "pending") latestId.current = m.id;
        setMoments((cur) => {
          if (m.state !== tabRef.current) return cur.filter((x) => x.id !== m.id);
          const i = cur.findIndex((x) => x.id === m.id);
          if (i >= 0) return cur.map((x) => (x.id === m.id ? m : x));
          setFresh((n) => n + 1);
          return [m, ...cur];
        });
      };
      ws.onclose = () => {
        if (!closed) retry = setTimeout(open, 3000);
      };
    };
    open();
    const poll = setInterval(() => load(tabRef.current), 30_000); // plano B se o tempo real cair
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(poll);
      ws?.close();
    };
  }, [load]);

  const selected = moments.find((m) => m.id === selectedId) ?? null;

  useEffect(() => {
    setVideoUrl(null);
    setStartAdj(0);
    setEndAdj(0);
    if (!selected?.assetId) return;
    let alive = true;
    fetch(`/api/assets/${selected.assetId}/url`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => alive && b && setVideoUrl(b.url));
    return () => {
      alive = false;
    };
  }, [selected?.id, selected?.assetId]);

  const move = useCallback(
    (delta: number) => {
      setSelectedId((cur) => {
        const i = moments.findIndex((m) => m.id === cur);
        return moments[Math.min(moments.length - 1, Math.max(0, i + delta))]?.id ?? cur;
      });
    },
    [moments],
  );

  const decide = useCallback(
    async (kind: "approve" | "discard", openEditor = false) => {
      if (!selected) return;
      setMsg(null);
      const r = await fetch(`/api/moments/${selected.id}/${kind}`, { method: "POST" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg(body.error ?? "Não foi possível concluir.");
      if (openEditor && body.projectId) {
        window.location.href = `/app/editor/${body.projectId}`;
        return;
      }
      const i = moments.findIndex((m) => m.id === selected.id);
      const next = moments[i + 1] ?? moments[i - 1] ?? null;
      setMoments((cur) => cur.filter((m) => m.id !== selected.id));
      setSelectedId(next?.id ?? null);
    },
    [selected, moments],
  );

  const applyAdjust = useCallback(async () => {
    if (!selected) return;
    const r = await fetch(`/api/moments/${selected.id}/adjust`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ startAdjustMs: Math.round(startAdj * 1000), endAdjustMs: Math.round(endAdj * 1000) }),
    });
    const b = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Ajuste aplicado." : (b.error ?? "Não foi possível ajustar."));
    if (r.ok) videoRef.current?.load();
  }, [selected, startAdj, endAdj]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if (k === "a") decide("approve");
      else if (k === "d") decide("discard");
      else if (k === "j") move(1);
      else if (k === "k") move(-1);
      else if (k === " ") {
        e.preventDefault();
        const v = videoRef.current;
        if (v) (v.paused ? v.play() : v.pause());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, move]);

  return (
    <section>
      <nav aria-label="Estado dos cortes">
        {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}>
            {TAB_LABEL[t]}
          </button>
        ))}
        {fresh > 0 && <span> · {fresh} novos</span>}
      </nav>
      {msg && <p role="status">{msg}</p>}
      {moments.length === 0 ? (
        <p>Nada por aqui ainda. Estamos de olho no chat.</p>
      ) : (
        <div style={{ display: "flex", gap: 16 }}>
          <ul style={{ listStyle: "none", padding: 0, width: 280 }}>
            {moments.map((m) => (
              <li key={m.id}>
                <button onClick={() => setSelectedId(m.id)} aria-current={m.id === selectedId}>
                  {m.channelLogin} · {REASON[m.reason] ?? m.reason} · {Math.round(m.score * 100)} · {ago(m.startTs)}
                  {m.assetId ? "" : " (cortando…)"}
                </button>
              </li>
            ))}
          </ul>
          <div>
            {selected?.state === "expired" ? (
              <p>Esse trecho já saiu do buffer.</p>
            ) : videoUrl ? (
              <video ref={videoRef} src={videoUrl} controls style={{ maxHeight: 420 }} />
            ) : (
              <p>{selected?.assetId ? "Carregando o vídeo…" : "Estamos cortando esse trecho…"}</p>
            )}
            {selected && selected.assetId && (
              <div>
                <label>
                  Início (s, −5 a 5): <input type="number" min={-5} max={5} step={0.5} value={startAdj} onChange={(e) => setStartAdj(Number(e.target.value))} />
                </label>
                <label>
                  Fim (s, −5 a 5): <input type="number" min={-5} max={5} step={0.5} value={endAdj} onChange={(e) => setEndAdj(Number(e.target.value))} />
                </label>
                <button onClick={applyAdjust}>Aplicar ajuste</button>
              </div>
            )}
            {selected && tab === "pending" && (
              <div>
                <button onClick={() => decide("approve")}>Aprovar (A)</button>
                <button onClick={() => decide("discard")}>Descartar (D)</button>
                <button onClick={() => decide("approve", true)}>Abrir no editor</button>
              </div>
            )}
            <p>Atalhos: A aprovar · D descartar · J próximo · K anterior · Espaço reproduzir</p>
          </div>
        </div>
      )}
    </section>
  );
}