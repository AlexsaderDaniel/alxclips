"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Panel, Segmented, Stepper, Switch } from "@/components/ui/controls";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

type Profile = {
  id: string; name: string; momentTypes: string[]; sensitivity: number; minDurationMs: number; maxDurationMs: number;
  padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9"; isDefault: boolean;
};

const DEFAULTS = { momentTypes: ["chat_spike"], sensitivity: 0.4, minDurationMs: 15000, maxDurationMs: 45000, padBeforeMs: 8000, padAfterMs: 4000, minGapMs: 60000, aspect: "9:16" as const };
// Os dois tipos que o sistema detecta de verdade. Risada já vem do detector de chat (o corte sai rotulado "Risada").
const KINDS = [
  { key: "chat_spike", label: "Pico de chat", desc: "O chat acelera de repente, inclusive com risadas (“kkkkk” e emotes)." },
  { key: "hype", label: "Pico de volume", desc: "O som da live sobe de repente: grito, explosão, reação." },
];

export function PerfilForm() {
  const toast = useToast();
  const [p, setP] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profiles")
      .then((r) => r.json())
      .then((list: Profile[]) => setP(list.find((x) => x.isDefault) ?? list[0] ?? null));
  }, []);

  if (!p) return <div className="h-[420px] animate-alx-shim rounded-card bg-[linear-gradient(90deg,#141416_0,#1c1c20_150px,#141416_300px)] bg-[length:600px_100%]" aria-busy />;
  const set = (patch: Partial<Profile>) => setP({ ...p, ...patch });
  const s = (ms: number) => ms / 1000;
  const sens = Math.round(p.sensitivity * 100);

  // estimativa simples: cresce com a sensibilidade e nunca passa do que cabe com o intervalo mínimo
  const rate = Math.max(1, Math.min(Math.round(1.5 + sens * 0.11), Math.floor(3600 / (s(p.minGapMs) + (s(p.minDurationMs) + s(p.maxDurationMs)) / 2))));

  async function save() {
    setSaving(true);
    setError(null);
    const r = await fetch(`/api/profiles/${p!.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
    const b = await r.json().catch(() => ({}));
    setSaving(false);
    if (r.ok) toast("Perfil salvo. Vale a partir do próximo monitor.");
    else setError(b.error ?? "Não foi possível salvar.");
  }

  return (
    <div className="mx-auto grid max-w-[1040px] grid-cols-[minmax(0,1fr)_280px] items-start gap-7 px-10 pt-10">
      <div className="flex flex-col gap-[18px]">
        <div>
          <h1 className="mb-1.5 font-display text-[32px] font-extrabold tracking-[-0.025em]">Perfil de corte</h1>
          <div className="text-text-2">Define o que a IA considera um bom momento. Vale para todos os monitores novos.</div>
        </div>

        <Panel>
          <div className="mb-3.5 text-base font-bold">Tipos de momento</div>
          <div className="flex flex-col gap-2">
            {KINDS.map((k) => (
              <div key={k.key} className="flex items-center gap-3.5 rounded-xl bg-surface-2 px-3.5 py-3">
                <div className="flex-1">
                  <div className="font-semibold">{k.label}</div>
                  <div className="text-[13px] text-text-3">{k.desc}</div>
                </div>
                <Switch
                  label={k.label} checked={p.momentTypes.includes(k.key)}
                  onChange={(on) => {
                    const next = on ? [...new Set([...p.momentTypes, k.key])] : p.momentTypes.filter((t) => t !== k.key);
                    if (!KINDS.some((x) => next.includes(x.key))) return toast("Deixe pelo menos um tipo ligado.");
                    set({ momentTypes: next });
                  }}
                />
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-text-3">Isso define a detecção que já vem escolhida ao iniciar um monitor. Em Monitores você ainda pode trocar para cada live.</p>
        </Panel>

        <Panel>
          <div className="mb-1 text-base font-bold">Sensibilidade</div>
          <div className="mb-3.5 text-[13px] text-text-3">Quão forte precisa ser o pico para virar corte.</div>
          <input type="range" min={0} max={100} value={sens} onChange={(e) => set({ sensitivity: Number(e.target.value) / 100 })} aria-label="Sensibilidade" className="h-7 w-full" />
          <div className="mt-0.5 flex justify-between text-[12.5px] text-text-2"><span>Menos cortes, mais certeiros</span><span>Mais cortes</span></div>
        </Panel>

        <Panel>
          <div className="mb-3.5 text-base font-bold">Tempo e ritmo</div>
          <div className="grid grid-cols-2 gap-3">
            <Stepper label="Duração mínima" hint="Cortes mais curtos são ignorados" unit="s" min={5} max={s(p.maxDurationMs) - 5} step={5} value={s(p.minDurationMs)} onChange={(v) => set({ minDurationMs: v * 1000 })} />
            <Stepper label="Duração máxima" hint="A IA nunca passa disso" unit="s" min={s(p.minDurationMs) + 5} max={90} step={5} value={s(p.maxDurationMs)} onChange={(v) => set({ maxDurationMs: v * 1000 })} />
            <Stepper label="Margem antes do pico" hint="Contexto para a piada ou jogada" unit="s" min={0} max={20} step={1} value={s(p.padBeforeMs)} onChange={(v) => set({ padBeforeMs: v * 1000 })} />
            <Stepper label="Margem depois do pico" hint="Tempo para a reação" unit="s" min={0} max={20} step={1} value={s(p.padAfterMs)} onChange={(v) => set({ padAfterMs: v * 1000 })} />
            <Stepper label="Intervalo mínimo entre cortes" hint="Evita cortes quase iguais" unit="s" min={10} max={300} step={10} value={s(p.minGapMs)} onChange={(v) => set({ minGapMs: v * 1000 })} />
          </div>
        </Panel>

        <Panel className="flex items-center gap-5">
          <div className="flex-1">
            <div className="text-base font-bold">Formato</div>
            <div className="text-[13px] text-text-3">Dá para trocar de novo na hora de exportar.</div>
          </div>
          <Segmented mono label="Formato" value={p.aspect} onChange={(v) => set({ aspect: v })} options={[{ value: "9:16", label: "9:16" }, { value: "16:9", label: "16:9" }]} />
        </Panel>

        {error && <p role="alert" className="text-danger-text">{error}</p>}
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" onClick={() => { set(DEFAULTS); toast("Perfil restaurado. Clique em Salvar para valer."); }}>Restaurar padrão</Button>
          <Button variant="primary" className="rounded-xl px-[22px] py-[11px] font-extrabold" disabled={saving} onClick={save}>{saving ? "Salvando…" : "Salvar perfil"}</Button>
        </div>

        <Panel>
          <div className="text-base font-bold">Clipe oficial do seu canal <span className="text-[13px] font-normal text-text-3">(opcional)</span></div>
          <p className="my-1 mb-3 text-[13px] text-text-3">Se a live é a sua, conecte o canal para a Twitch criar e entregar o clipe oficial.</p>
          <a href="/api/auth/connect-channel" className="inline-block rounded-[10px] border border-line-2 px-3.5 py-2.5 font-semibold text-text hover:bg-surface-3 hover:text-text">Conectar meu canal</a>
        </Panel>
      </div>

      <aside className="sticky top-20 rounded-card border border-[#2a3050] bg-[linear-gradient(180deg,#141a30,#141416)] p-[22px]" aria-label="Prévia do efeito">
        <div className="mb-3 text-xs font-bold uppercase tracking-[.08em] text-accent-soft">Prévia do efeito</div>
        <div className="text-sm text-text-2">Com essa configuração, cerca de</div>
        <div className="my-1 mb-3 flex items-baseline gap-2"><span className="font-display text-[64px] font-extrabold leading-none">{rate}</span><span className="text-base text-text-2">cortes por hora</span></div>
        <div className="mb-4 flex gap-1" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => <span key={i} className={cn("h-[22px] flex-1 rounded", i < rate ? "bg-accent" : "bg-line")} />)}
        </div>
        <div className="border-t border-line pt-3.5 text-[13px] leading-[1.55] text-text-2">
          Numa live de 4 h: <b className="text-text">≈ {rate * 4} cortes</b>.<br />
          Revisão a ~10 s por corte: <b className="text-text">≈ {Math.max(1, Math.round((rate * 4 * 10) / 60))} min</b>.<br />
          Cada corte dura de <b className="text-text">{s(p.minDurationMs)} s</b> a <b className="text-text">{s(p.maxDurationMs)} s</b>.
        </div>
      </aside>
    </div>
  );
}
