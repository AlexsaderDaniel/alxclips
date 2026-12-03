"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chatStats, fmtNum } from "@/components/cortes/chat-chart";
import { ago, ClipCard, type Moment, sceneOf, scoreOf } from "@/components/cortes/clip-card";
import { ClipPlayer, type PlayerHandle } from "@/components/cortes/clip-player";
import { WhyCard } from "@/components/cortes/why-card";
import { DB_OFFSET, TrimStrip } from "@/components/cortes/trim-strip";
import { useMe } from "@/components/app-shell";
import { Crop, Download, Pencil, Radio, Trash2, Undo2 } from "lucide-react";
import type { Aspect, Project } from "@alx/project";
import type { Framing, Layer } from "@alx/project/framing";
import { FramingDialog } from "@/components/cortes/framing-dialog";
import { ExportDialog, type ExportDialogHandle } from "@/components/editor/export-dialog";
import { timeLeft } from "@/lib/time-left";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ReasonChip } from "@/components/ui/chips";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { MAX_JOIN, MIN_JOIN } from "@/lib/join-options";
import { mmss } from "@/lib/gradient";
import { Mascot } from "@/components/ui/mascot";

type Tab = "pending" | "approved" | "discarded";
type Detail = {
  originalInMs: number | null;
  originalOutMs: number | null;
  assetDurationMs: number | null;
  marginMs: number;
  aspect: Aspect;
  output: { width: number; height: number } | null;
  source: { width: number; height: number } | null;
  layers: Layer[];
  framing: Framing | null;
  adjust: { startAdjustMs: number; endAdjustMs: number };
  chat: number[];
  /** Volume (dB) por segundo, na mesma escala do chat; vazio se o corte não foi medido. */
  volume?: number[];
};

const TABS: { id: Tab; label: string }[] = [
  { id: "pending", label: "Pendentes" },
  { id: "approved", label: "Aprovados" },
  { id: "discarded", label: "Descartados" },
];
const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "ws://localhost:3001/ws";
const UNDO_MS = 4200;
const tabOf = (m: Moment): Tab => (m.state === "approved" ? "approved" : m.state === "discarded" ? "discarded" : "pending");

function whyDetail(reason: string, hasChat: boolean, base: number, peak: number): string {
  if (reason === "manual") return "Você pediu este trecho com o botão “Cortar agora”.";
  if (reason === "scream" || reason === "hype") return "O som da live subiu de repente em relação ao volume normal.";
  if (!hasChat) return "O chat desse trecho já não está guardado, então não dá para mostrar os números.";
  return `O chat subiu de ${fmtNum(base)} para ${fmtNum(peak)} mensagens por segundo${reason === "laughter" ? ", com muito “kkkkk” e emotes" : ""}.`;
}

export function CortesPanel({ monitorId }: { monitorId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const { me, refresh } = useMe();
  const [all, setAll] = useState<Moment[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newCount, setNewCount] = useState(0);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [url, setUrl] = useState<{ assetId: string; url: string | null; failed: boolean } | null>(null);
  const [detail, setDetail] = useState<{ id: string; d: Detail | null } | null>(null);
  const [trim, setTrim] = useState<{ id: string; s: number; e: number } | null>(null);
  const [playT, setPlayT] = useState(0);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [framingOpen, setFramingOpen] = useState(false);
  const [savingFormat, setSavingFormat] = useState(false);
  const [version, setVersion] = useState(0); // sobe para buscar o detalhe de novo depois de trocar o formato
  const [exportFor, setExportFor] = useState<{ projectId: string; name: string; doc: Project } | null>(null);
  const exporter = useRef<ExportDialogHandle>(null);
  const player = useRef<PlayerHandle>(null);
  const latestId = useRef<string | null>(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const queue = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; fire: () => void }>());
  const listRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // montagem: cortes marcados, na ordem em que entram no vídeo (null = fora do modo de seleção)
  const [picks, setPicks] = useState<string[] | null>(null);
  const [joinAspect, setJoinAspect] = useState<"9:16" | "16:9">("9:16");
  const [joining, setJoining] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/moments");
    if (!r.ok) return setLoading(false);
    const list: Moment[] = await r.json();
    setAll((cur) => list.map((m) => (queue.current.has(m.id) ? (cur.find((x) => x.id === m.id) ?? m) : m)));
    const first = list.find((m) => m.state === "pending");
    if (first && !latestId.current) latestId.current = first.id;
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const poll = setInterval(load, 30_000); // plano B se o tempo real cair
    return () => clearInterval(poll);
  }, [load]);

  // tempo real, com reconexão e reposição dos cortes perdidos
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    const open = () => {
      ws = new WebSocket(REALTIME_URL + (latestId.current ? `?since=${latestId.current}` : ""));
      ws.onmessage = (ev) => {
        const data = JSON.parse(ev.data);
        if (data.type !== "moment") return;
        const m: Moment = data.moment;
        if (m.state === "pending") latestId.current = m.id;
        setAll((cur) => {
          if (queue.current.has(m.id)) return cur;
          if (cur.some((x) => x.id === m.id)) return cur.map((x) => (x.id === m.id ? { ...x, ...m } : x));
          setNewCount((n) => n + 1);
          setFresh((f) => new Set(f).add(m.id));
          if (!m.aspect) setTimeout(() => void load(), 1500); // o tempo real não traz o formato: busca na lista
          return [m, ...cur];
        });
        refresh();
      };
      ws.onclose = () => {
        if (!closed) retry = setTimeout(open, 3000);
      };
    };
    open();
    return () => {
      closed = true;
      clearTimeout(retry);
      ws?.close();
    };
  }, [refresh, load]);

  // filtro por canal (lista suspensa): "" = todos. Vindo de "Ver cortes" em Monitores (?monitor=), começa no canal daquele monitor.
  const [channel, setChannel] = useState("");
  const monitorApplied = useRef(false);
  useEffect(() => {
    if (!monitorId || monitorApplied.current) return;
    const m = all.find((x) => x.monitorId === monitorId);
    if (m?.channelLogin) {
      monitorApplied.current = true;
      setChannel(m.channelLogin);
    }
  }, [all, monitorId]);
  const channels = useMemo(() => {
    const n = new Map<string, number>();
    for (const m of all) if (m.channelLogin) n.set(m.channelLogin, (n.get(m.channelLogin) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  }, [all]);
  // se o canal escolhido ficou sem cortes (por exemplo, foram excluídos), volta para "todos"
  useEffect(() => {
    if (channel && !channels.some(([c]) => c === channel)) setChannel("");
  }, [channel, channels]);
  const filtered = useMemo(() => (channel ? all.filter((m) => m.channelLogin === channel) : all), [all, channel]);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, discarded: 0 };
    for (const m of filtered) c[tabOf(m)]++;
    return c;
  }, [filtered]);
  const list = useMemo(() => filtered.filter((m) => tabOf(m) === tab), [filtered, tab]);
  const selected = list.find((m) => m.id === selectedId) ?? null;

  // sem seleção válida => primeiro da lista
  useEffect(() => {
    if (!selected && list[0]) setSelectedId(list[0].id);
  }, [selected, list]);

  // link do vídeo
  useEffect(() => {
    const assetId = selected?.assetId;
    if (!assetId || selected?.state === "expired") return;
    let alive = true;
    fetch(`/api/assets/${assetId}/url`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => alive && setUrl({ assetId, url: b?.url ?? null, failed: !b }))
      .catch(() => alive && setUrl({ assetId, url: null, failed: true }));
    return () => {
      alive = false;
    };
  }, [selected?.assetId, selected?.state]);

  // janela do clipe, ajuste salvo e série do chat
  useEffect(() => {
    const id = selected?.id;
    if (!id || !selected?.assetId) return;
    let alive = true;
    fetch(`/api/moments/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Detail | null) => {
        if (!alive) return;
        setDetail({ id, d });
        if (d && selected) {
          const dur = Math.round((selected.endTs - selected.startTs) / 1000);
          setTrim({ id, s: d.adjust.startAdjustMs / 1000, e: dur + d.adjust.endAdjustMs / 1000 });
        }
      })
      .catch(() => alive && setDetail({ id, d: null }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.assetId, version]);

  const dur = selected ? Math.max(2, Math.round((selected.endTs - selected.startTs) / 1000)) : 0;
  const d = selected && detail?.id === selected.id ? detail.d : null;
  const aspect = d?.aspect ?? selected?.aspect ?? "9:16";
  const tr = selected && trim?.id === selected.id ? trim : null;
  const s = tr?.s ?? 0;
  const e = tr?.e ?? dur;
  // o gráfico é do chat quando há mensagens; nos cortes de volume (e no manual) é o volume de cada segundo
  const chatSeries = useMemo(() => (d && d.chat.length ? Array.from({ length: dur + 10 }, (_, k) => d.chat[k] ?? 0) : []), [d, dur]);
  const volSeries = useMemo(() => (d?.volume?.length ? Array.from({ length: dur + 10 }, (_, k) => Math.max(0, (d.volume![k] ?? -90) + DB_OFFSET)) : []), [d, dur]);
  const byVolume = ["hype", "scream", "manual"].includes(selected?.reason ?? ""); // o motivo do corte decide qual gráfico importa
  const unit: "msgs" | "db" = byVolume ? (volSeries.length ? "db" : "msgs") : chatSeries.length ? "msgs" : "db";
  const series = unit === "db" ? volSeries : chatSeries;
  const stats = series.length ? chatStats(series) : null;
  const minS = -Math.min(5, d?.originalInMs != null ? d.originalInMs / 1000 : 5);
  const maxE = dur + Math.min(5, d?.originalOutMs != null && d.assetDurationMs != null ? (d.assetDurationMs - d.originalOutMs) / 1000 : 5);
  // janela no arquivo de vídeo (segundos)
  const inS = (d?.originalInMs ?? 0) / 1000;
  const onTime = useCallback((ft: number) => setPlayT(ft - inS), [inS]);
  const urlOk = selected?.assetId && url?.assetId === selected.assetId ? url : null;
  const playerStatus = selected?.state === "expired" ? "expired" : !selected?.assetId ? (selected?.state === "pending" ? "cutting" : selected?.state === "discarded" ? "discarded" : "gone") : urlOk?.failed ? "gone" : urlOk?.url ? "ok" : "loading";

  const saveTrim = useCallback(
    (id: string, ns: number, ne: number, d0: number) => {
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        const r = await fetch(`/api/moments/${id}/adjust`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ startAdjustMs: Math.round(ns * 1000), endAdjustMs: Math.round((ne - d0) * 1000) }),
        });
        if (!r.ok) toast("Não consegui salvar o ajuste. Tente de novo.");
      }, 350);
    },
    [toast],
  );

  /** Vertical ou horizontal (e o enquadramento da câmera): grava no corte; Editar e Baixar já saem assim. */
  const setFormat = async (to: "9:16" | "16:9", framing?: Framing, remember?: boolean) => {
    if (!selected || savingFormat) return;
    const id = selected.id;
    setSavingFormat(true);
    const r = await fetch(`/api/moments/${id}/framing`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aspect: to, framing, remember }) }).catch(() => null);
    setSavingFormat(false);
    if (!r?.ok) return toast(((await r?.json().catch(() => ({}))) as { error?: string } | undefined)?.error ?? "Não consegui trocar o formato. Tente de novo.");
    setAll((cur) => cur.map((m) => (m.id === id ? { ...m, aspect: to } : m)));
    setVersion((v) => v + 1);
    setFramingOpen(false);
    if (framing) toast(remember ? "Enquadramento salvo para este canal." : "Enquadramento salvo neste corte.");
  };

  const select = (id: string) => {
    setSelectedId(id);
    setFresh((f) => (f.has(id) ? new Set([...f].filter((x) => x !== id)) : f));
    setPlayT(0);
  };
  const move = useCallback(
    (delta: number) => {
      const i = list.findIndex((m) => m.id === selectedId);
      const next = list[Math.min(list.length - 1, Math.max(0, i + delta))];
      if (next) select(next.id);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, selectedId],
  );

  const joinable = (m: Moment) => !!m.assetId && (m.state === "pending" || m.state === "approved");
  // o que saiu (descartado, excluído, vencido) deixa de contar sem precisar desmarcar
  const picked = (picks ?? []).filter((id) => all.some((m) => m.id === id && joinable(m)));

  // o cartão é memo: ele recebe sempre a mesma função, que chama a versão mais nova da regra
  const pickRule = useRef<(m: Moment) => void>(() => undefined);
  const onPickCard = useCallback((m: Moment) => pickRule.current(m), []);

  const togglePick = (m: Moment) => {
    if (picked.includes(m.id)) return setPicks(picked.filter((x) => x !== m.id));
    if (!joinable(m)) return toast("Esse corte ainda não está pronto.");
    if (picked.length >= MAX_JOIN) return toast(`Dá para juntar até ${MAX_JOIN} cortes por vez.`);
    setPicks([...picked, m.id]);
  };

  pickRule.current = (m) => {
    select(m.id);
    if (picks !== null && tab !== "discarded") togglePick(m);
  };

  const join = async () => {
    setJoining(true);
    await new Promise((r) => setTimeout(r, 900)); // um ajuste de início e fim recém-feito termina de salvar
    const r = await fetch("/api/moments/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: picked, aspect: joinAspect }) }).catch(() => null);
    const b = ((await r?.json().catch(() => ({}))) ?? {}) as { projectId?: string; error?: string };
    if (r?.ok && b.projectId) return router.push(`/app/editor/${b.projectId}`);
    setJoining(false);
    toast(b.error ?? "Não consegui juntar os cortes. Tente de novo.");
    void load();
  };

  /** Marca na hora, avisa com "Desfazer" e só manda ao servidor depois de 4 s (o servidor não tem "desfazer"). */
  const decide = useCallback(
    (kind: "approve" | "discard") => {
      if (!selected || queue.current.has(selected.id)) return;
      if (kind === "approve" && (selected.state === "approved" || selected.state === "discarded")) return; // descartado: use Restaurar
      if (kind === "approve" && (selected.state === "expired" || !selected.assetId)) return toast("Esse corte ainda não está pronto para aprovar.");
      if (kind === "discard" && selected.state === "discarded") return;
      const id = selected.id;
      const prev = selected.state;
      const i = list.findIndex((m) => m.id === id);
      const next = list[i + 1] ?? list[i - 1] ?? null;
      const set = (state: string) => setAll((cur) => cur.map((m) => (m.id === id ? { ...m, state } : m)));
      const fire = () => {
        queue.current.delete(id);
        void fetch(`/api/moments/${id}/${kind}`, { method: "POST", keepalive: true }).then(async (r) => {
          if (r.ok) return refresh(), load(); // o prazo do vídeo muda com a decisão
          set(prev);
          toast(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Não foi possível concluir.");
        });
      };
      set(kind === "approve" ? "approved" : "discarded");
      setSelectedId(next?.id ?? null);
      queue.current.set(id, { timer: setTimeout(fire, UNDO_MS), fire });
      toast(kind === "approve" ? "Corte aprovado" : "Corte descartado", () => {
        clearTimeout(queue.current.get(id)?.timer);
        queue.current.delete(id);
        set(prev);
        setSelectedId(id);
      });
    },
    [selected, list, toast, refresh, load],
  );

  // sair da tela confirma as decisões que ainda esperavam o "Desfazer"
  useEffect(() => {
    const q = queue.current;
    return () => {
      for (const { timer, fire } of q.values()) {
        clearTimeout(timer);
        fire();
      }
    };
  }, []);

  /** Descartar sempre pergunta antes, para não descartar sem querer (botão ou tecla D). */
  const askDiscard = useCallback(() => {
    if (!selected || selected.state === "discarded" || queue.current.has(selected.id)) return;
    setConfirmDiscard(true);
  }, [selected]);

  /** Excluir de vez (com confirmação): some da lista, o vídeo e o projeto são apagados. */
  const removeCut = async () => {
    if (!selected) return;
    const id = selected.id;
    setDeleting(true);
    const r = await fetch(`/api/moments/${id}`, { method: "DELETE" });
    setDeleting(false);
    if (!r.ok) return toast("Não foi possível excluir. Tente de novo.");
    clearTimeout(queue.current.get(id)?.timer);
    queue.current.delete(id);
    const i = list.findIndex((m) => m.id === id);
    const next = list[i + 1] ?? list[i - 1] ?? null;
    setAll((cur) => cur.filter((m) => m.id !== id));
    setSelectedId(next?.id ?? null);
    setConfirmDel(false);
    toast("Corte excluído");
    refresh();
  };

  /** Arrependimento: o corte descartado volta para Pendentes. */
  const restoreCut = async () => {
    if (!selected) return;
    const id = selected.id;
    const r = await fetch(`/api/moments/${id}/restore`, { method: "POST" });
    if (!r.ok) return toast(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Não foi possível restaurar.");
    const i = list.findIndex((m) => m.id === id);
    const next = list[i + 1] ?? list[i - 1] ?? null;
    setAll((cur) => cur.map((m) => (m.id === id ? { ...m, state: "pending" } : m)));
    setSelectedId(next?.id ?? null);
    toast("Corte restaurado. Ele voltou para Pendentes.");
    refresh();
    void load();
  };

  /** Baixar sem abrir o editor: mesma janela de exportação do editor (estimativa, créditos e MP4). Também aprova o corte, que é o que cria o projeto. */
  const downloadCut = async () => {
    if (!selected) return;
    if (changed) await new Promise((r) => setTimeout(r, 900)); // deixa o ajuste de início e fim terminar de salvar
    const a = await fetch(`/api/moments/${selected.id}/approve`, { method: "POST" });
    const ab = (await a.json().catch(() => ({}))) as { projectId?: string; error?: string };
    if (!a.ok || !ab.projectId) return toast(ab.error ?? "Não foi possível preparar o download.");
    const p = await fetch(`/api/projects/${ab.projectId}`);
    if (!p.ok) return toast("Não foi possível preparar o download.");
    const { doc } = (await p.json()) as { doc: Project };
    setAll((cur) => cur.map((m) => (m.id === selected.id && m.state === "pending" ? { ...m, state: "approved" } : m)));
    setExportFor({ projectId: ab.projectId, name: `@${selected.channelLogin ?? "corte"}`, doc });
  };
  // abre a janela quando o projeto chega (cada clique traz um objeto novo)
  useEffect(() => {
    if (exportFor) exporter.current?.open();
  }, [exportFor]);

  const openEditor = async (id: string) => {
    const r = await fetch(`/api/moments/${id}/approve`, { method: "POST" });
    const b = (await r.json().catch(() => ({}))) as { projectId?: string; error?: string };
    if (r.ok && b.projectId) router.push(`/app/editor/${b.projectId}`);
    else toast(b.error ?? "Não foi possível abrir no editor.");
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (confirmDiscard || confirmDel || framingOpen) return; // com uma janela aberta, os atalhos da tela ficam parados
      const t = ev.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.getAttribute("role") === "slider") return;
      const k = ev.key.toLowerCase();
      if (k === "a") decide("approve");
      else if (k === "d") askDiscard();
      else if (k === "j") move(1);
      else if (k === "k") move(-1);
      else if (k === "arrowleft" || k === "arrowright") {
        ev.preventDefault();
        player.current?.seekBy(k === "arrowleft" ? -5 : 5);
      }
      else if (k === " " && t.tagName !== "BUTTON") {
        ev.preventDefault();
        player.current?.toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, move, askDiscard, confirmDiscard, confirmDel, framingOpen]);

  const seeNew = () => {
    setNewCount(0);
    setTab("pending");
    listRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const canApprove = !!selected && selected.state === "pending" && !!selected.assetId;
  const canRestore =!!selected && selected.state === "discarded" && !!selected.assetId;
  const changed = s !== 0 || e !== dur;

  return (
    <div className="-mb-6 grid h-[calc(100vh-56px)] grid-cols-[372px_minmax(0,1fr)]">
      <section className="flex min-h-0 flex-col border-r border-line bg-bg-side" aria-label="Lista de cortes">
        <div className="flex flex-col gap-3 px-4 pt-4">
          <div role="tablist" aria-label="Estado dos cortes" className="flex gap-1 rounded-xl bg-surface-2 p-1">
            {TABS.map((t) => (
              <button
                key={t.id} role="tab" aria-selected={tab === t.id}
                onClick={() => { setTab(t.id); setSelectedId(null); }}
                className={cn("flex-1 whitespace-nowrap rounded-[9px] px-1.5 py-2 text-[13px] font-bold hover:text-text", tab === t.id ? "bg-surface-4 text-text" : "text-text-3")}
              >
                {t.label} <span className="font-mono text-xs opacity-85">({counts[t.id]})</span>
              </button>
            ))}
          </div>
          {channels.length > 0 && (
            <div className="relative">
              <label htmlFor="canalFiltro" className="sr-only">Filtrar por canal</label>
              <Radio size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-3" />
              <select
                id="canalFiltro" value={channel} onChange={(e) => { setChannel(e.target.value); setSelectedId(null); }}
                className="w-full cursor-pointer appearance-none truncate rounded-[10px] border border-line bg-surface-2 py-2 pl-9 pr-9 text-[13px] font-semibold outline-none transition-colors hover:border-line-2 focus:border-accent"
              >
                <option value="">Todos os canais ({all.length})</option>
                {channels.map(([c, n]) => <option key={c} value={c}>@{c} ({n})</option>)}
              </select>
            </div>
          )}
          {tab !== "discarded" && (picks !== null || all.filter(joinable).length >= MIN_JOIN) && (
            <button type="button" disabled={joining} onClick={() => setPicks(picks === null ? [] : null)}
              className={cn("rounded-[10px] border px-3 py-2 text-[13px] font-bold disabled:opacity-60", picks === null ? "border-line-2 text-text-2 hover:bg-surface-2 hover:text-text" : "border-accent bg-accent/15 text-accent-soft")}>
              {picks === null ? "Selecionar para juntar" : "Cancelar seleção"}
            </button>
          )}
          {newCount > 0 && (
            <button onClick={seeNew} className="animate-alx-up self-center rounded-full border border-accent/40 bg-accent/15 px-3.5 py-[5px] text-[12.5px] font-bold text-accent-soft hover:bg-accent/25">
              ↑ {newCount} {newCount === 1 ? "novo" : "novos"}
            </button>
          )}
        </div>
        <div ref={listRef} className={cn("flex flex-1 flex-col gap-2.5 overflow-auto px-4 pt-3", picks === null ? "pb-[90px]" : "pb-3")}>
          {loading &&
            [0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[123px] animate-alx-shim rounded-[14px] bg-[linear-gradient(90deg,#17171a_0,#232328_150px,#17171a_300px)] bg-[length:600px_100%]" aria-hidden />
            ))}
          {!loading && tab === "discarded" && list.length > 0 && (
            <p className="px-1 text-[12.5px] leading-snug text-text-3">Descartou sem querer? Abra o corte e clique em <b className="text-text-2">Restaurar</b>. Os descartados somem sozinhos depois de 1 hora.</p>
          )}
          {!loading && list.map((m) => (
            <ClipCard key={m.id} m={m} selected={m.id === selectedId} fresh={fresh.has(m.id)}
              order={picks === null || !joinable(m) ? undefined : picked.indexOf(m.id) + 1 || null}
              onPick={onPickCard} />
          ))}
          {!loading && list.length === 0 && (
            <div className="mx-2.5 mt-[60px] text-center text-text-2">
              <Mascot pose="dormindo" className="mx-auto mb-[18px] h-[110px] w-auto" />
              <div className="mb-1.5 font-display text-[19px] font-bold text-text">{tab === "pending" ? "Nada por aqui ainda." : tab === "approved" ? "Nenhum corte aprovado." : "Nenhum corte descartado."}</div>
              <div>{channel ? `Nenhum corte de @${channel} nesta aba. Escolha “Todos os canais” para ver os outros.` : tab === "pending" ? "Estamos de olho no chat." : "Quando você decidir um corte, ele aparece aqui."}</div>
            </div>
          )}
        </div>
        {picks !== null && tab !== "discarded" && (
          <div className="flex flex-col gap-2.5 border-t border-line bg-surface-2 px-4 py-3">
            <p role="status" className="text-[13px] text-text-2">
              {picked.length === 0 ? "Clique nos cortes na ordem em que devem aparecer no vídeo." : <><b className="text-text">{picked.length} de {MAX_JOIN}</b> marcados. O número é a ordem no vídeo.</>}
            </p>
            <div className="flex items-center gap-2.5">
              <div role="radiogroup" aria-label="Formato da montagem" className="flex gap-1 rounded-xl bg-surface p-1">
                {([["9:16", "Vertical"], ["16:9", "Horizontal"]] as const).map(([value, label]) => (
                  <button key={value} type="button" role="radio" aria-checked={joinAspect === value} onClick={() => setJoinAspect(value)}
                    className={cn("rounded-[9px] px-2.5 py-1.5 text-[12.5px] font-bold", joinAspect === value ? "bg-surface-4 text-text" : "text-text-3 hover:text-text")}>{label}</button>
                ))}
              </div>
              <Button variant="primary" className="flex-1 whitespace-nowrap rounded-xl px-3 py-2.5 text-[13px] font-extrabold" disabled={joining || picked.length < MIN_JOIN} onClick={() => void join()}>
                {joining ? "Juntando…" : "Juntar no editor"}
              </Button>
            </div>
            <p className="text-[11.5px] leading-snug text-text-3">Os marcados passam para Aprovados. O vídeo juntado fica 7 dias em Projetos.</p>
          </div>
        )}
      </section>

      <section className="min-w-0 overflow-auto px-7 pb-4 pt-5" aria-label="Corte selecionado">
        {!selected ? (
          <div className="flex h-full items-center justify-center text-[15px] text-text-3">Os cortes aparecem aqui assim que a IA encontrar um pico.</div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <div className="min-w-[200px] flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-display text-[21px] font-bold">@{selected.channelLogin}</span>
                  <ReasonChip reason={selected.reason} />
                  {changed && <span className="rounded-full bg-accent/15 px-[9px] py-[3px] text-xs font-bold text-accent-soft">Ajustado por você</span>}
                  <span className="text-[13px] text-text-3">
                    {ago(selected.startTs)} · pontuação {scoreOf(selected)} · {mmss(e - s)}
                    {selected.assetId && selected.expiresAt && <> · <b className="text-warning-text">{timeLeft(selected.expiresAt)}</b></>}
                  </span>
                </div>
              </div>
              <button onClick={() => setConfirmDel(true)} className="flex items-center rounded-xl p-2.5 text-text-2 hover:bg-danger/10 hover:text-danger-text" title="Excluir este corte de vez" aria-label="Excluir este corte">
                <Trash2 size={17} aria-hidden />
              </button>
              {canRestore && (
                <button onClick={() => void restoreCut()} className="flex items-center gap-2 rounded-xl bg-accent px-[18px] py-2.5 font-extrabold text-white hover:bg-accent-hover active:translate-y-px">
                  <Undo2 size={16} aria-hidden /> Restaurar
                </button>
              )}
              {selected.assetId && selected.state !== "expired" && (selected.state === "pending" || selected.state === "approved") && (
                <>
                  <button
                    onClick={() => void downloadCut()} title="Exporta o corte em MP4 sem abrir o editor (usa créditos)."
                    className="flex items-center gap-2 rounded-xl border border-line-2 px-[18px] py-2.5 font-bold hover:bg-surface-2 active:translate-y-px"
                  >
                    <Download size={16} aria-hidden /> Baixar
                  </button>
                  <button
                    onClick={() => void openEditor(selected.id)} title="Abre o corte no editor para ajustar antes de exportar."
                    className="flex items-center gap-2 rounded-xl bg-accent px-[18px] py-2.5 font-extrabold text-white hover:bg-accent-hover active:translate-y-px"
                  >
                    <Pencil size={16} aria-hidden /> Editar
                  </button>
                </>
              )}
            </div>

            {d && playerStatus === "ok" && (
              <div className={cn("mb-3 flex flex-wrap items-center gap-2.5", aspect !== "16:9" && "justify-center")}>
                <div role="radiogroup" aria-label="Formato do corte" className="flex gap-1 rounded-xl bg-surface-2 p-1">
                  {([["9:16", "Vertical"], ["16:9", "Horizontal"]] as const).map(([value, label]) => (
                    <button key={value} type="button" role="radio" aria-checked={aspect === value} disabled={savingFormat} onClick={() => aspect !== value && void setFormat(value)}
                      className={cn("rounded-[9px] px-4 py-1.5 text-[13px] font-bold disabled:opacity-60", aspect === value ? "bg-accent text-white" : "text-text-2 hover:text-text")}>{label}</button>
                  ))}
                </div>
                {aspect === "9:16" && d.source && (
                  <button type="button" onClick={() => { player.current?.pause(); setFramingOpen(true); }} className="flex items-center gap-2 rounded-xl border border-line-2 px-3.5 py-2 text-[13px] font-bold hover:bg-surface-2">
                    <Crop size={15} aria-hidden /> Enquadrar / câmera
                  </button>
                )}
              </div>
            )}

            {/* prévia grande e, à direita, o motivo da IA (cartão vertical); no vertical os dois ficam no meio. O ajuste de início e fim fica embaixo */}
            <div className={cn("grid min-h-[340px] items-start gap-5", aspect !== "16:9" ? "justify-center grid-cols-[auto_minmax(280px,340px)]" : "justify-start grid-cols-[minmax(0,1fr)_minmax(280px,340px)]")}>
              <ClipPlayer
                ref={player} aspect={aspect} layers={d?.layers} output={d?.output} url={urlOk?.url ?? null} status={playerStatus} scene={sceneOf(selected)}
                start={inS + s} end={inS + e} onTime={onTime}
              />
              {/* o cartão tem a mesma altura da prévia e reparte o conteúdo (motivo, pontuação, atalhos); rola por dentro só se faltar altura */}
              <div className="flex self-stretch">
                <WhyCard reason={selected.reason} score={scoreOf(selected)} detail={whyDetail(selected.reason, !!stats && unit === "msgs", stats?.base ?? 0, stats?.peak ?? 0)}
                  onApprove={canApprove ? () => decide("approve") : undefined}
                  onDiscard={selected.state === "pending" || selected.state === "expired" || selected.state === "approved" ? askDiscard : undefined}
                />
              </div>
            </div>

            {playerStatus === "ok" && (
              <div className="mt-3.5">
                <TrimStrip
                  series={series.length ? series : new Array(dur + 10).fill(0)} dur={dur} s={s} e={e} t={playT} minS={minS} maxE={maxE}
                  onChange={(ns, ne) => setTrim({ id: selected.id, s: ns, e: ne })}
                  onCommit={(ns, ne) => saveTrim(selected.id, ns, ne, dur)}
                  onSeek={(t) => player.current?.seekTo(inS + t)}
                  onReset={() => { setTrim({ id: selected.id, s: 0, e: dur }); saveTrim(selected.id, 0, dur, dur); }}
                  hasChat={!!stats} unit={unit}
                  noChatNote={selected.reason === "manual" || selected.reason === "scream" || selected.reason === "hype"
                    ? "O volume desse corte não foi medido (cortes feitos antes dessa função não têm o gráfico)."
                    : "O chat desse trecho já não está guardado ou ainda está sendo processado."}
                />
              </div>
            )}
          </>
        )}
      </section>

      {framingOpen && selected && d?.source && d.output && urlOk?.url && (
        <FramingDialog
          url={urlOk.url} at={inS + Math.max(s, playT)} source={d.source} output={d.output} saved={d.framing} saving={savingFormat}
          onClose={() => setFramingOpen(false)} onSave={(framing, remember) => void setFormat("9:16", framing, remember)}
        />
      )}

      {exportFor && (
        <ExportDialog
          ref={exporter} projectId={exportFor.projectId} name={exportFor.name} getProject={() => exportFor.doc}
          waitSaved={async () => undefined} balance={me?.credits ?? null} onSpent={refresh}
        />
      )}

      <Modal open={confirmDiscard && !!selected} onClose={() => setConfirmDiscard(false)} title="Descartar corte" className="w-[440px] bg-[#18181b] p-[26px]">
        <div className="mb-2 font-display text-[22px] font-bold">Você deseja descartar este corte?</div>
        <p className="mb-[22px] text-text-2">
          {selected?.state === "approved"
            ? "Esse corte já foi aprovado. Ao descartar, ele vai para Descartados e o projeto some de Projetos até você restaurar."
            : "Ele vai para Descartados e some em 1 hora. Se foi sem querer, é só restaurar antes disso."}
        </p>
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={() => setConfirmDiscard(false)}>Não, manter</Button>
          <Button variant="danger" className="rounded-xl px-6 py-[11px] font-extrabold" onClick={() => { setConfirmDiscard(false); decide("discard"); }}>Sim, descartar</Button>
        </div>
      </Modal>

      <Modal open={confirmDel && !!selected} onClose={() => !deleting && setConfirmDel(false)} title="Excluir corte" className="w-[440px] bg-[#18181b] p-[26px]">
        <div className="mb-2 font-display text-[22px] font-bold">Excluir este corte?</div>
        <p className="mb-[22px] text-text-2">
          {selected?.state === "approved"
            ? "Esse corte já foi aprovado. Excluir apaga também o projeto (em Projetos) e o vídeo. Não dá para desfazer."
            : "O corte some da lista e o vídeo é apagado. Não dá para desfazer."}
        </p>
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" disabled={deleting} onClick={() => setConfirmDel(false)}>Cancelar</Button>
          <Button variant="danger" className="rounded-xl px-6 py-[11px] font-extrabold" disabled={deleting} onClick={() => void removeCut()}>{deleting ? "Excluindo…" : "Excluir de vez"}</Button>
        </div>
      </Modal>
    </div>
  );
}

