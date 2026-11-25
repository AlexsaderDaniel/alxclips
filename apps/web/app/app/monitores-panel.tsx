"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMe } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { StatusChip, type MonitorStatus } from "@/components/ui/chips";
import { useToast } from "@/components/ui/toast";
import { Stepper } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { ADVANCED_LIMITS, STYLE_OPTIONS, type Advanced, type CutStyle } from "@/lib/cut-styles";
import { ChannelAvatar } from "@/components/monitors/channel-avatar";
import { SensitivitySlider } from "@/components/monitors/sensitivity-slider";

type Monitor = {
  id: string; channelLogin: string; status: MonitorStatus; captureMode: string; detectionMode: "chat" | "audio" | "both";
  minutesMonitored: number; startedAt: string; sessionStartedAt: string; sessionMoments: number; errorMessage: string | null; moments: number; sensitivity: number; customSensitivity: boolean; avatarUrl: string | null;
};
type Detection = "chat" | "audio" | "both";
type Err = { kind: "invalid" | "limit" | "other"; text: string } | null;

const ACTIVE: MonitorStatus[] = ["pending", "waiting_live", "running", "paused"];
const DETECTION_LABEL: Record<Detection, string> = { chat: "Detecção pelo chat", audio: "Detecção pelo volume", both: "Detecção pelo chat e pelo volume" };
const HELP: Record<Detection, string> = {
  chat: "Marca o momento quando as pessoas reagem no chat de uma vez (muitas mensagens, risadas, emotes). Se o chat quase não anda, nada é marcado.",
  audio: "Marca o momento quando o som passa bem do volume em que o streamer costuma falar (grito, risada alta, reação forte). Falar algo normal depois de ficar calado não conta. Não depende do chat, mas num streamer que fala sempre baixo quase nunca marca nada: nesse caso use também o chat ou o Cortar agora. Música ou jogo muito alto o tempo todo atrapalham.",
  both: "Usa os dois sinais: marca quando o chat dispara e também quando o som da live sobe. Gera mais cortes, e alguns serão descartados na revisão.",
};

/** "3 min", "1 h 20 min": há quanto tempo começou a sessão atual do monitor. */
function duration(iso: string): string {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "menos de 1 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `há ${m} min`;
  if (m < 60 * 24) return `há ${Math.round(m / 60)} h`;
  return `há ${Math.round(m / 1440)} dias`;
}

export function MonitoresPanel() {
  const { me, refresh } = useMe();
  const say = useToast();
  const [monitors, setMonitors] = useState<Monitor[] | null>(null);
  const [link, setLink] = useState("");
  const [detection, setDetection] = useState<Detection>("chat");
  // estilo do corte (substitui a página de Perfil de corte): curto/padrão/longo, formato e ajuste fino opcional
  const [style, setStyle] = useState<CutStyle>("padrao");
  const [aspect, setAspect] = useState<"9:16" | "16:9">("9:16");
  const [adv, setAdv] = useState<Advanced | null>(null); // null = o do estilo
  const [help, setHelp] = useState(false); // "Como usar o monitor", no canto do cartão
  const [err, setErr] = useState<Err>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // se a lista não carregar, mantém a que já estava na tela e avisa (nunca some em silêncio)
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/monitors");
      if (!r.ok) throw new Error(String(r.status));
      setMonitors(await r.json());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function start(e?: React.FormEvent) {
    e?.preventDefault();
    setErr(null);
    const r = await fetch("/api/monitors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link, detection, style, aspect, ...(adv ? { advanced: adv } : {}) }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErr({ kind: body.code === "link_invalido" || body.code === "canal_inexistente" ? "invalid" : body.code === "limite" ? "limit" : "other", text: body.error ?? "Não foi possível iniciar o monitoramento." });
      return;
    }
    setLink("");
    load();
    refresh();
  }

  async function act(id: string, kind: "stop" | "resume" | "clip" | "remove", channel: string) {
    if (kind === "remove" && !window.confirm(`Excluir @${channel} da lista? Os cortes já aprovados continuam disponíveis.`)) return;
    const url = kind === "stop" ? `/api/monitors/${id}/stop` : kind === "resume" ? `/api/monitors/${id}/resume` : kind === "clip" ? `/api/monitors/${id}/clip-now` : `/api/monitors/${id}`;
    const r = await fetch(url, { method: kind === "remove" ? "DELETE" : "POST", headers: { "content-type": "application/json" }, body: kind === "clip" ? "{}" : undefined });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) setErr({ kind: "other", text: body.error ?? "Não foi possível concluir." });
    else if (kind === "clip") say("Corte pedido: aparece em Cortes em cerca de 20 segundos.");
    else if (kind === "stop") say(`Monitor de @${channel} parado.`);
    load();
    refresh();
  }

  /** Troca a detecção do monitor com ele rodando: a tela muda na hora e o monitor assume em até 10 s. */
  async function saveDetection(id: string, channel: string, detection: Detection) {
    const before = monitors;
    setMonitors((cur) => cur && cur.map((x) => (x.id === id ? { ...x, detectionMode: detection } : x)));
    const r = await fetch(`/api/monitors/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ detection }) });
    if (!r.ok) {
      setMonitors(before);
      say(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Não consegui trocar a detecção de @${channel}.`);
      return;
    }
    say(`@${channel}: ${DETECTION_LABEL[detection].toLowerCase()}. Vale em até 10 segundos.`);
    void load();
  }

  async function saveSensitivity(id: string, channel: string, v: number) {
    const r = await fetch(`/api/monitors/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ sensitivity: v }) });
    if (!r.ok) say(`Não consegui salvar a sensibilidade de @${channel}.`);
    else load();
  }

  const active = (monitors ?? []).filter((m) => ACTIVE.includes(m.status));
  const idle = (monitors ?? []).filter((m) => !ACTIVE.includes(m.status));
  const limit = me?.plan.maxConcurrentMonitors ?? 0;
  const empty = monitors !== null && monitors.length === 0;

  return (
    <div className="mx-auto max-w-[1040px] px-10 pt-11">
      <form onSubmit={start} className="rounded-[22px] border border-line bg-[linear-gradient(180deg,#1c1c20,#141416)] px-[30px] pb-[26px] pt-[30px]">
        <label htmlFor="linkInput" className="mb-4 block font-display text-[26px] font-bold tracking-[-0.02em]">Cole o link da live</label>
        <div className="flex gap-3">
          <input
            id="linkInput" ref={input} value={link} onChange={(e) => (setLink(e.target.value), setErr(null))} placeholder="twitch.tv/nome_do_canal" autoComplete="off"
            aria-invalid={err?.kind === "invalid"}
            className={cn("min-w-0 flex-1 rounded-[14px] border-[1.5px] bg-bg px-[18px] py-4 text-[19px] outline-none focus:border-accent focus:shadow-[0_0_0_4px_rgba(47,91,255,.18)]", err?.kind === "invalid" ? "border-danger" : "border-line-2")}
          />
          <button type="submit" className="rounded-[14px] bg-accent px-7 text-base font-bold text-white hover:bg-accent-hover active:translate-y-px">Monitorar</button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor="det" className="text-[13px] font-semibold text-text-2">Como detectar os momentos</label>
          <div className="relative">
            <select id="det" value={detection} onChange={(e) => setDetection(e.target.value as Detection)}
              className="cursor-pointer appearance-none rounded-[10px] border border-line-2 bg-bg py-2 pl-3 pr-9 text-[13px] font-semibold outline-none transition-colors hover:border-text-3 focus:border-accent">
              <option value="chat">Pelo chat</option>
              <option value="audio">Pelo volume da live</option>
              <option value="both">Pelo chat e pelo volume</option>
            </select>
            <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-text-3" />
          </div>
          <p className="min-w-[260px] flex-1 text-[12.5px] text-text-3">{HELP[detection]}</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-semibold text-text-2">Estilo do corte</span>
          <div role="radiogroup" aria-label="Estilo do corte" className="flex gap-1 rounded-xl bg-bg p-1">
            {STYLE_OPTIONS.map((o) => (
              <button key={o.v} type="button" role="radio" aria-checked={style === o.v} onClick={() => (setStyle(o.v), setAdv(null))}
                className={cn("rounded-[9px] px-4 py-1.5 text-[13px] font-bold", style === o.v ? "bg-accent text-white" : "text-text-2 hover:text-text")}>{o.label}</button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Formato dos cortes" className="flex gap-1 rounded-xl bg-bg p-1">
            {(["9:16", "16:9"] as const).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={aspect === a} onClick={() => setAspect(a)}
                className={cn("rounded-[9px] px-3.5 py-1.5 font-mono text-[13px] font-bold", aspect === a ? "bg-surface-4 text-text" : "text-text-3 hover:text-text")}>{a}</button>
            ))}
          </div>
          <p className="min-w-[200px] flex-1 text-[12.5px] text-text-3">{STYLE_OPTIONS.find((o) => o.v === style)?.sub}. Dá para trocar o formato de novo na hora de exportar.</p>
        </div>
        <details className="group mt-2.5 text-[13px] text-text-2">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold hover:text-text [&::-webkit-details-marker]:hidden">
            <ChevronRight size={14} className="transition-transform group-open:rotate-90" aria-hidden /> Avançado
          </summary>
          <div className="mt-2.5 grid grid-cols-3 gap-2.5">
            {(() => {
              const base = STYLE_OPTIONS.find((o) => o.v === style)!.spec;
              const cur = { padBeforeS: adv?.padBeforeS ?? base.padBeforeMs / 1000, padAfterS: adv?.padAfterS ?? base.padAfterMs / 1000, minGapS: adv?.minGapS ?? base.minGapMs / 1000 };
              const L = ADVANCED_LIMITS;
              const set = (patch: Advanced) => setAdv({ ...cur, ...patch });
              return (
                <>
                  <Stepper label="Margem antes" hint="Contexto antes do pico" unit="s" min={L.padBeforeS.min} max={L.padBeforeS.max} step={1} value={cur.padBeforeS} onChange={(v) => set({ padBeforeS: v })} />
                  <Stepper label="Margem depois" hint="Tempo para a reação" unit="s" min={L.padAfterS.min} max={L.padAfterS.max} step={1} value={cur.padAfterS} onChange={(v) => set({ padAfterS: v })} />
                  <Stepper label="Intervalo mínimo" hint="Evita cortes quase iguais" unit="s" min={L.minGapS.min} max={L.minGapS.max} step={10} value={cur.minGapS} onChange={(v) => set({ minGapS: v })} />
                </>
              );
            })()}
          </div>
        </details>

        {err?.kind === "invalid" && (
          <div role="alert" className="mt-3.5 flex items-center gap-2.5 font-medium text-danger-text">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-[13px] font-extrabold text-[#2a0707]">!</span>
            {err.text} Use algo como twitch.tv/nome_do_canal.
          </div>
        )}
        {err?.kind === "limit" && (
          <div role="alert" className="mt-3.5 flex items-center gap-3 rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-3 text-warning-text">
            <span className="font-extrabold">{active.length} de {limit} lives em uso</span>
            <span className="flex-1 text-[#d9c48a]">{err.text} Pare um monitor abaixo para acompanhar outra live, ou</span>
            <Link href="/app/planos" className="rounded-[9px] bg-warning px-3 py-1.5 text-[13px] font-extrabold text-[#2a1d00] hover:text-[#2a1d00]">Fazer upgrade</Link>
          </div>
        )}
        {err?.kind === "other" && <div role="alert" className="mt-3.5 font-medium text-danger-text">{err.text}</div>}
        <div className="mt-3 flex items-end justify-between gap-4">
          <p className="text-[13px] text-text-3">{!err && "Pode colar o link completo ou só o nome do canal. A IA começa quando a live entrar no ar."}</p>
          <button
            type="button" onClick={() => setHelp(!help)} aria-expanded={help}
            className="flex flex-none items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[13px] font-semibold text-text-2 transition-colors hover:bg-surface-3 hover:text-text"
          >
            Como usar o monitor
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-surface-3 text-text-2" aria-hidden>
              <ChevronRight size={14} className={cn("transition-transform", help && "rotate-90")} />
            </span>
          </button>
        </div>
        {help && (
          <ul className="mt-3 list-disc space-y-2 border-t border-line pl-5 pt-3.5 text-[13.5px] text-text-2 marker:text-text-3">
            <li>O monitor assiste à live por você e separa os melhores momentos em <b>Cortes</b>. Você revisa, aprova e edita.</li>
            <li>Nos primeiros 1 a 2 minutos ele só aprende o ritmo normal da live: ainda não gera cortes.</li>
            <li>Aprovar e descartar os cortes ajuda a medir a qualidade do que ele marca.</li>
            <li>Quando a live acaba, o monitor fica em &quot;Aguardando entrar no ar&quot; e volta a monitorar sozinho quando o canal abrir de novo. Para encerrar de vez, clique em <b>Parar</b>.</li>
            <li>Seu plano gera até {me?.plan.maxAutoCutsPerHour ?? 10} cortes automáticos por hora em cada live, para a lista de revisão não encher. O <b>Cortar agora</b> não conta nesse limite.</li>
            <li>Aconteceu algo e o monitor não marcou? Clique em <b>Cortar agora</b> logo depois: ele guarda os últimos 45 segundos.</li>
            <li>O vídeo fica guardado poucos minutos. Cortes não aprovados em 48 horas são apagados.</li>
          </ul>
        )}
      </form>

      {loadFailed && (
        <div role="alert" className="mt-4 flex items-center gap-3 rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-warning-text">
          <span className="flex-1">Não consegui carregar seus monitores agora. {monitors ? "A lista abaixo pode estar desatualizada." : "Eles continuam rodando; é só a tela."} Tentando de novo sozinho.</span>
          <Button size="sm" onClick={() => void load()}>Tentar agora</Button>
        </div>
      )}

      {empty && (
        <div className="mt-7 flex items-center gap-11 rounded-[22px] border-[1.5px] border-dashed border-line-2 px-10 py-11">
          <div className="h-[150px] w-[150px] flex-none rounded-full bg-[radial-gradient(circle,#2f5bff_0_7%,transparent_8%),repeating-radial-gradient(circle,transparent_0_14px,#2c2c32_15px_16px)]" aria-hidden />
          <div>
            <div className="mb-2 font-display text-2xl font-bold">Nenhum monitor ainda</div>
            <div className="mb-[18px] max-w-[480px] text-[15px] text-text-2">Cole o link de uma live da Twitch acima. Enquanto você faz outra coisa, a IA fica de olho no chat.</div>
            <div className="flex gap-[22px] text-[13px] text-text-2">
              {["Cole a live", "Cortes chegam sozinhos", "Aprove e exporte"].map((t, i) => (
                <span key={t}><b className="font-mono text-accent-soft">{i + 1}</b>&nbsp; {t}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {active.length > 0 && (
        <>
          <div className="mb-3.5 mt-[34px] flex items-center justify-between">
            <h2 className="font-display text-[19px] font-bold">Em monitoramento</h2>
            <div className="flex items-center gap-2.5 text-[13px] text-text-2">
              <span className="flex gap-1" aria-hidden>
                {Array.from({ length: limit }, (_, i) => <span key={i} className={cn("h-1.5 rounded-[9px]", i < active.length ? "w-[22px] bg-accent" : "w-[14px] bg-line-2")} />)}
              </span>
              <b className="text-text">{active.length} de {limit}</b> lives em uso
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {active.map((m) => (
              <div key={m.id} className="flex animate-alx-up flex-col gap-4 rounded-[18px] border border-line bg-surface p-[18px]">
                <div className="flex items-center gap-3.5">
                  <ChannelAvatar login={m.channelLogin} url={m.avatarUrl} size={46} seed={m.moments} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-bold">@{m.channelLogin}</div>
                    {m.captureMode === "buffer" ? (
                      <div className="relative mt-0.5 inline-block max-w-full">
                        <select
                          aria-label={`Detecção do monitor de @${m.channelLogin}`} value={m.detectionMode}
                          onChange={(e) => void saveDetection(m.id, m.channelLogin, e.target.value as Detection)}
                          className="max-w-full cursor-pointer appearance-none truncate rounded-lg border border-line bg-bg py-1 pl-2.5 pr-7 text-[12.5px] font-semibold text-text-2 outline-none transition-colors hover:border-line-2 hover:text-text focus:border-accent"
                        >
                          <option value="chat">Detecta pelo chat</option>
                          <option value="audio">Detecta pelo volume</option>
                          <option value="both">Chat e volume</option>
                        </select>
                        <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-3" />
                      </div>
                    ) : (
                      <div className="truncate text-[13px] text-text-3">{DETECTION_LABEL[m.detectionMode]}</div>
                    )}
                  </div>
                  <StatusChip status={m.status} label={m.status === "running" ? `Monitorando há ${duration(m.sessionStartedAt)}` : undefined} />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-xs text-text-3">Cortes na sessão</div>
                    <div className="font-display text-[28px] font-bold leading-[1.1]">{m.sessionMoments}</div>
                  </div>
                  {m.status === "running" && m.captureMode === "buffer" && (
                    <Button onClick={() => act(m.id, "clip", m.channelLogin)} title="Guarda os últimos 45 segundos da live">Cortar agora</Button>
                  )}
                  <Link href={`/app/cortes?monitor=${m.id}`} className="rounded-[10px] bg-surface-3 px-3.5 py-[9px] font-semibold text-text hover:bg-surface-4 hover:text-text">Ver cortes</Link>
                  <Button variant="danger" onClick={() => act(m.id, "stop", m.channelLogin)}>Parar</Button>
                </div>
                <div className="border-t border-line pt-3.5">
                  <SensitivitySlider value={m.sensitivity} onCommit={(v) => void saveSensitivity(m.id, m.channelLogin, v)} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-9 flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-surface px-[18px] py-3.5 text-[13px] text-text-3">
        <span className="min-w-[240px] flex-1"><b className="text-text-2">Clipe oficial do seu canal</b> (opcional): se a live é a sua, conecte o canal para a Twitch criar e entregar o clipe oficial.</span>
        <a href="/api/auth/connect-channel" className="rounded-[10px] border border-line-2 px-3.5 py-2 font-semibold text-text hover:bg-surface-3 hover:text-text">Conectar meu canal</a>
      </div>

      {idle.length > 0 && (
        <>
          <h2 className="mb-3.5 mt-[34px] font-display text-[19px] font-bold">Parados</h2>
          <div className="flex flex-col gap-2.5">
            {idle.map((m) => (
              <div key={m.id} className="flex items-center gap-3.5 rounded-[14px] border border-line bg-surface px-[18px] py-3.5">
                <ChannelAvatar login={m.channelLogin} url={m.avatarUrl} size={38} seed={5} dim />
                <div className="min-w-0 flex-1">
                  <div className="font-bold">@{m.channelLogin}</div>
                  <div className="truncate text-[13px] text-text-3">{m.status === "error" && m.errorMessage ? m.errorMessage : `${m.moments} cortes · iniciado ${ago(m.startedAt)}`}</div>
                </div>
                <StatusChip status={m.status} />
                <Button onClick={() => act(m.id, "resume", m.channelLogin)}>{m.status === "error" ? "Tentar de novo" : "Retomar"}</Button>
                <Button variant="outline" onClick={() => act(m.id, "remove", m.channelLogin)}>Excluir</Button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
