"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Panel, Segmented, Stepper } from "@/components/ui/controls";
import { useToast } from "@/components/ui/toast";

type Profile = {
  id: string; name: string; momentTypes: string[]; sensitivity: number; minDurationMs: number; maxDurationMs: number;
  padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9"; isDefault: boolean;
};

// a sensibilidade é de cada monitor (aba Monitores); o perfil guarda só o tamanho e o ritmo dos cortes
const DEFAULTS = { minDurationMs: 15000, maxDurationMs: 45000, padBeforeMs: 8000, padAfterMs: 4000, minGapMs: 60000, aspect: "9:16" as const };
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
    <div className="mx-auto max-w-[760px] px-10 pt-10">
      <div className="flex flex-col gap-[18px]">
        <div>
          <h1 className="mb-1.5 font-display text-[32px] font-extrabold tracking-[-0.025em]">Perfil de corte</h1>
          <div className="text-text-2">Define o tamanho e o ritmo dos cortes. Se a IA olha o chat, o volume ou os dois, você escolhe em Monitores, ao colocar o canal.</div>
        </div>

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

    </div>
  );
}
