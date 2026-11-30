"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Download, Play, Square, Trash2 } from "lucide-react";
import { useMe } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { createProjectWithVoice, formatSeconds, requestScript, voiceFileName } from "@/lib/voice-client";
import { audioSeconds, clock, MAX_SCRIPT_CHARS, sampleUrl, voiceCost, VOICES, waitSeconds } from "@/lib/voice-options";

type Made = { id: number; text: string; voiceLabel: string; durationMs: number; blob: Blob; url: string; name: string; saved?: boolean };

const LEAVE = "Sair agora faz perder as vozes que você não baixou. Sair mesmo assim?";

/** Avisa antes de fechar, recarregar ou trocar de página pelo menu enquanto há voz que se perderia. */
// shortcut: o "Voltar" do navegador e o "Sair" da conta não avisam (o roteador do Next não deixa segurar a saída)
function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    // os links do site trocam de página sem recarregar, e o aviso do navegador não aparece
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.hasAttribute("download") || a.target === "_blank" || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (window.confirm(LEAVE)) window.removeEventListener("beforeunload", unload);
      else {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [active]);
}

/** Página "Voz IA": o roteiro vira voz. O áudio fica na lista (só nesta visita): ouvir, baixar ou levar para um projeto novo. */
export function VozPanel() {
  const router = useRouter();
  const toast = useToast();
  const { me, refresh } = useMe();
  const [text, setText] = useState("");
  const [voice, setVoice] = useState(VOICES[0]!.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<Made[]>([]);
  const [sending, setSending] = useState<number | null>(null);
  const urls = useRef<string[]>([]);
  const seq = useRef(0);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useLeaveWarning(busy || list.some((m) => !m.saved));
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setWaited(0);
    const t = setInterval(() => setWaited((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);
  const chars = text.trim().length;
  const price = voiceCost(text, me?.credits ?? 0);
  const credits = (n: number) => `${n} ${n === 1 ? "crédito" : "créditos"}`;
  const [part, setPart] = useState({ n: 1, total: 1 });

  // amostra de cada voz (arquivo pronto, de graça): uma por vez; clicar de novo para
  const [playing, setPlaying] = useState<string | null>(null);
  const sample = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => sample.current?.pause(), []);
  function toggleSample(id: string) {
    sample.current?.pause();
    if (playing === id) return setPlaying(null);
    const a = new Audio(sampleUrl(id));
    a.onended = () => setPlaying((p) => (p === id ? null : p));
    a.onerror = () => setPlaying(null);
    sample.current = a;
    setPlaying(id);
    void a.play().catch(() => setPlaying(null));
  }

  async function generate() {
    setError(null);
    setPart({ n: 1, total: 1 });
    setBusy(true);
    try {
      const { blob, durationMs, stopped } = await requestScript(text, voice, (n, total) => setPart({ n, total }));
      setError(stopped);
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      const made: Made = { id: ++seq.current, text: text.trim(), voiceLabel: VOICES.find((v) => v.id === voice)?.label ?? voice, durationMs, blob, url, name: voiceFileName() };
      setList((l) => [made, ...l]);
      refresh(); // saldo na barra lateral
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível gerar a voz.");
    } finally {
      setBusy(false);
    }
  }

  async function toProject(m: Made) {
    // só a voz escolhida vai para o projeto
    if (list.some((x) => x.id !== m.id && !x.saved) && !window.confirm(LEAVE)) return;
    setSending(m.id);
    try {
      router.push(`/app/editor/${await createProjectWithVoice(m.blob, m.durationMs, m.name)}`);
    } catch (e) {
      setSending(null);
      toast(e instanceof Error ? e.message : "Não foi possível criar o projeto.");
    }
  }

  function remove(m: Made) {
    URL.revokeObjectURL(m.url);
    setList((l) => l.filter((x) => x.id !== m.id));
  }

  return (
    <div className="mx-auto max-w-[900px] px-10 pb-16 pt-11">
      <h1 className="m-0 font-display text-[32px] font-extrabold tracking-[-0.025em]">Voz IA</h1>
      <p className="mb-6 mt-1.5 max-w-[620px] text-text-2">Escreva o roteiro e escolha a voz. É uma voz de rascunho, gerada no nosso servidor; a voz premium chega no lançamento.</p>

      <div className="rounded-[22px] border border-line bg-surface p-6">
        <label htmlFor="roteiro" className="mb-2 block text-[13px] font-bold uppercase tracking-wide text-text-3">Roteiro</label>
        <textarea
          id="roteiro" value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_SCRIPT_CHARS))} rows={7} disabled={busy}
          placeholder="Escreva ou cole aqui o texto que você quer transformar em voz."
          className="w-full resize-y rounded-[14px] border-[1.5px] border-line-2 bg-bg px-4 py-3.5 text-[16px] leading-relaxed outline-none focus:border-accent disabled:opacity-60"
        />
        <div className="mb-5 mt-1.5 flex justify-between gap-4 text-[12px] text-text-3">
          <span>{chars > 0 && `Áudio de cerca de ${clock(audioSeconds(chars))}.`}</span>
          <span>{text.length}/{MAX_SCRIPT_CHARS} letras</span>
        </div>

        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[13px] font-bold uppercase tracking-wide text-text-3">Voz</span>
          <span className="text-[12px] text-text-3">Ouvir a amostra é de graça.</span>
        </div>
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Voz">
          {VOICES.map((v) => (
            <div key={v.id} className={cn("flex items-stretch overflow-hidden rounded-xl border-[1.5px] transition", voice === v.id ? "border-accent bg-accent/10" : "border-line bg-bg")}>
              <button type="button" role="radio" aria-checked={voice === v.id} onClick={() => setVoice(v.id)} disabled={busy} className="min-w-0 flex-1 px-3 py-3 text-left hover:bg-white/[.03]">
                <div className="font-bold">{v.label}</div>
                <div className="text-[12px] text-text-3">{v.hint}</div>
              </button>
              <button type="button" onClick={() => toggleSample(v.id)} aria-label={playing === v.id ? `Parar a amostra da voz ${v.label}` : `Ouvir a amostra da voz ${v.label}`} title="Ouvir a amostra (de graça)"
                className="flex w-10 flex-none items-center justify-center border-l border-line text-text-2 hover:bg-white/[.06] hover:text-text">
                {playing === v.id ? <Square size={15} aria-hidden /> : <Play size={16} aria-hidden />}
              </button>
            </div>
          ))}
        </div>

        {error && <p role="alert" className="mt-4 font-medium text-danger-text">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {/* o botão também trava sem saldo: um roteiro em partes não deve parar no meio */}
          <Button variant="primary" className="rounded-xl px-7 py-3 text-[15px] font-extrabold" disabled={busy || chars === 0 || (!!me && price.missing > 0)} onClick={() => void generate()}>
            {busy ? "Gerando a voz…" : price.cost ? `Gerar voz por ${credits(price.cost)}` : "Gerar voz"}
          </Button>
          {busy && <span className="text-[13px] text-text-3" role="status">Gerando há {clock(waited)}{part.total > 1 && ` · parte ${part.n} de ${part.total}`} · costuma levar cerca de {clock(waitSeconds(chars, voice))}.</span>}
          {!busy && me && (
            <div role="status" className={cn("rounded-xl border px-3.5 py-2.5 text-[14px]", price.missing ? "border-warning/40 bg-warning/10 text-warning-text" : "border-accent/35 bg-accent/10 text-text")}>
              {chars === 0 ? <>Cada 100 letras custam <b>1 crédito</b>. Você tem <b>{credits(me.credits)}</b>.</>
                : price.missing ? <>Custa <b>{credits(price.cost)}</b> e você tem <b>{me.credits}</b>: faltam <b>{price.missing}</b>. <Link href="/app/planos" className="font-bold underline">Ver planos</Link></>
                : <>Você tem <b>{credits(me.credits)}</b> e vai ficar com <b>{price.after}</b>.</>}
            </div>
          )}
        </div>
      </div>

      {list.length > 0 && (
        <>
          <div className="mb-3 mt-8 flex items-baseline justify-between">
            <h2 className="font-display text-[19px] font-bold">Vozes geradas</h2>
            <span className="text-[12.5px] text-text-3">Ficam aqui só até você sair da página: baixe ou leve para um projeto.</span>
          </div>
          <div className="flex flex-col gap-3">
            {list.map((m) => (
              <div key={m.id} className="animate-alx-up rounded-2xl border border-line bg-surface p-4">
                <div className="mb-2.5 flex items-center gap-2.5">
                  <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[12px] font-bold text-accent-soft">{m.voiceLabel}</span>
                  <span className="font-mono text-[12.5px] text-text-3">{formatSeconds(m.durationMs)}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-text-2">{m.text}</span>
                  <button type="button" onClick={() => remove(m)} aria-label="Remover esta voz" title="Remover" className="flex h-8 w-8 items-center justify-center rounded-full text-text-3 hover:bg-danger/15 hover:text-danger-text"><Trash2 size={15} aria-hidden /></button>
                </div>
                <audio controls src={m.url} className="mb-3 w-full" />
                <div className="flex gap-2.5">
                  <a href={m.url} download={m.name} onClick={() => setList((l) => l.map((x) => (x.id === m.id ? { ...x, saved: true } : x)))} className="inline-flex items-center gap-2 rounded-[10px] border border-line-2 px-3.5 py-2 text-[13.5px] font-semibold text-text hover:bg-surface-3 hover:text-text"><Download size={15} aria-hidden />Baixar</a>
                  <Button variant="secondary" disabled={sending !== null} onClick={() => void toProject(m)}>{sending === m.id ? "Criando o projeto…" : "Criar projeto com esta voz"}</Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
