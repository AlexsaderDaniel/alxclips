"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { maskBrl, toMinor } from "@/lib/brl";
import { cn } from "@/lib/cn";

type Field = {
  name: string;
  label: string;
  /** "brl": a pessoa digita em reais e o valor vai em centavos. */
  type?: "text" | "number" | "brl" | "select" | "checkbox";
  options?: [string, string][];
  placeholder?: string;
};

const INPUT = "rounded-[10px] border border-surface-4 bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

/** Formulário simples que envia JSON para uma rota admin e recarrega a página. */
export function JsonForm({ endpoint, fields, submit, hidden, danger, method = "POST", confirm }: { endpoint: string; fields: Field[]; submit: string; hidden?: Record<string, unknown>; danger?: boolean; method?: "POST" | "DELETE"; confirm?: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; warn?: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const body: Record<string, unknown> = { ...hidden };
    for (const f of fields) {
      const v = fd.get(f.name);
      body[f.name] =
        f.type === "number" ? (v === "" || v === null ? undefined : Number(v))
        : f.type === "brl" ? toMinor(String(v ?? ""))
        : f.type === "checkbox" ? v === "on" : v;
    }
    setBusy(true);
    const r = await fetch(endpoint, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg({ ok: r.ok, warn: r.ok && !!b.warning, text: r.ok ? (b.warning ? `Feito. ${b.warning}` : "Feito.") : (b.error ?? "Não foi possível concluir.") });
    if (r.ok) {
      form.reset();
      router.refresh();
    }
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2.5">
      {fields.map((f) => (
        <label key={f.name} className="flex flex-col gap-1 text-xs font-semibold text-text-2">
          {f.label}
          {f.type === "select" ? (
            <select name={f.name} className={INPUT}>{f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          ) : (
            <input name={f.name} type={f.type === "brl" ? "text" : (f.type ?? "text")} inputMode={f.type === "brl" ? "numeric" : undefined} onInput={f.type === "brl" ? (e) => (e.currentTarget.value = maskBrl(e.currentTarget.value)) : undefined} placeholder={f.placeholder} className={cn(INPUT, "w-44")} />
          )}
        </label>
      ))}
      <Button type="submit" size="sm" variant={danger ? "danger" : "secondary"} disabled={busy}>{submit}</Button>
      {msg && <span role="status" className={cn("text-[13px]", msg.warn ? "text-warning" : msg.ok ? "text-success-text" : "text-danger-text")}>{msg.text}</span>}
    </form>
  );
}
