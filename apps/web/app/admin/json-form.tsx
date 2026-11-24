"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Field = { name: string; label: string; type?: "text" | "number" | "select" | "checkbox"; options?: [string, string][]; placeholder?: string };

/** Formulário simples que envia JSON para uma rota admin e recarrega a página. */
export function JsonForm({ endpoint, fields, submit, hidden }: { endpoint: string; fields: Field[]; submit: string; hidden?: Record<string, unknown> }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body: Record<string, unknown> = { ...hidden };
    for (const f of fields) {
      const v = fd.get(f.name);
      body[f.name] = f.type === "number" ? (v === "" || v === null ? undefined : Number(v)) : f.type === "checkbox" ? v === "on" : v;
    }
    const r = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Feito." : (b.error ?? "Não foi possível concluir."));
    if (r.ok) router.refresh();
  }
  return (
    <form onSubmit={onSubmit}>
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}{" "}
          {f.type === "select" ? (
            <select name={f.name}>{f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          ) : (
            <input name={f.name} type={f.type === "number" ? "number" : f.type ?? "text"} placeholder={f.placeholder} />
          )}{" "}
        </label>
      ))}
      <button type="submit">{submit}</button>
      {msg && <span role="status"> {msg}</span>}
    </form>
  );
}
