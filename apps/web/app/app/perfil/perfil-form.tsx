"use client";

import { useEffect, useState } from "react";

type Profile = {
  id: string; name: string; momentTypes: string[]; sensitivity: number; minDurationMs: number; maxDurationMs: number;
  padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9"; isDefault: boolean;
};

export function PerfilForm() {
  const [p, setP] = useState<Profile | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profiles")
      .then((r) => r.json())
      .then((list: Profile[]) => setP(list.find((x) => x.isDefault) ?? list[0] ?? null));
  }, []);

  if (!p) return <p>Carregando…</p>;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v });
  const sec = (ms: number) => ms / 1000;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch(`/api/profiles/${p!.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
    const b = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Perfil salvo. Vale a partir do próximo monitor." : (b.error ?? "Não foi possível salvar."));
  }

  return (
    <form onSubmit={save}>
      <label>Nome <input value={p.name} onChange={(e) => set("name", e.target.value)} /></label>
      <fieldset>
        <legend>Tipos de momento</legend>
        <label><input type="checkbox" checked={p.momentTypes.includes("chat_spike")} onChange={(e) => set("momentTypes", e.target.checked ? [...new Set([...p.momentTypes, "chat_spike"])] : p.momentTypes.filter((t) => t !== "chat_spike"))} /> Pico de chat</label>
        <label><input type="checkbox" disabled /> Risada (em breve)</label>
        <label><input type="checkbox" disabled /> Grito (em breve)</label>
      </fieldset>
      <label>
        Sensibilidade (menos cortes, mais certeiros → mais cortes)
        <input type="range" min={0} max={1} step={0.05} value={p.sensitivity} onChange={(e) => set("sensitivity", Number(e.target.value))} />
      </label>
      <label>Duração mínima (s) <input type="number" min={5} value={sec(p.minDurationMs)} onChange={(e) => set("minDurationMs", Number(e.target.value) * 1000)} /></label>
      <label>Duração máxima (s) <input type="number" min={5} value={sec(p.maxDurationMs)} onChange={(e) => set("maxDurationMs", Number(e.target.value) * 1000)} /></label>
      <label>Margem antes do pico (s) <input type="number" min={0} value={sec(p.padBeforeMs)} onChange={(e) => set("padBeforeMs", Number(e.target.value) * 1000)} /></label>
      <label>Margem depois do pico (s) <input type="number" min={0} value={sec(p.padAfterMs)} onChange={(e) => set("padAfterMs", Number(e.target.value) * 1000)} /></label>
      <label>Intervalo mínimo entre cortes (s) <input type="number" min={0} value={sec(p.minGapMs)} onChange={(e) => set("minGapMs", Number(e.target.value) * 1000)} /></label>
      <label>
        Formato
        <select value={p.aspect} onChange={(e) => set("aspect", e.target.value as "9:16" | "16:9")}>
          <option value="9:16">9:16 (vertical)</option>
          <option value="16:9">16:9 (horizontal)</option>
        </select>
      </label>
      <button type="submit">Salvar</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}