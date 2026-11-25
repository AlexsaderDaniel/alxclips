"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type FixedRow = { id: string; item: string; provider: string; amountUsd: number };

const INPUT = "rounded-[10px] border border-surface-4 bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

/** Custos que a pessoa digita (mensalidades etc.): edita o nome e o valor direto na linha (salva ao sair do campo), exclui e adiciona. Valores em US$. */
export function FixedCosts({ month, rows }: { month: string; rows: FixedRow[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const b = (await r.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    setMsg({ ok: r.ok, text: r.ok ? "Salvo." : (b.error ?? "Não foi possível salvar.") });
    router.refresh();
    return r.ok;
  }

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const value = String(fd.get("amountUsd") ?? "").replace(",", ".");
    if (await call("/api/admin/fixed-costs", "POST", { month, item: fd.get("item"), amountUsd: value === "" ? undefined : Number(value) })) form.reset();
  }

  return (
    <div>
      <div className="flex flex-col">
        {rows.map((r) => (
          <div key={`${r.id}:${r.item}:${r.amountUsd}`} className="flex items-center gap-2.5 border-t border-[#212126] py-2.5 first:border-t-0">
            <input
              defaultValue={r.item} maxLength={80} aria-label={`Nome do custo ${r.item}`} disabled={busy}
              onBlur={(e) => e.target.value.trim() !== r.item && void call(`/api/admin/fixed-costs/${r.id}`, "PATCH", { item: e.target.value })}
              className={cn(INPUT, "min-w-0 flex-1")}
            />
            {r.provider !== "outros" && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11.5px] font-bold text-text-2">{r.provider}</span>}
            <span className="text-sm text-text-3">US$</span>
            <input
              defaultValue={r.amountUsd} type="number" step="0.01" min="0" aria-label={`Valor de ${r.item} em dólares`} disabled={busy}
              onBlur={(e) => e.target.value !== "" && Number(e.target.value) !== r.amountUsd && void call(`/api/admin/fixed-costs/${r.id}`, "PATCH", { amountUsd: Number(e.target.value) })}
              className={cn(INPUT, "w-32 text-right")}
            />
            <button
              type="button" disabled={busy} aria-label={`Excluir ${r.item}`} title="Excluir"
              onClick={() => window.confirm(`Excluir “${r.item}” deste mês?`) && void call(`/api/admin/fixed-costs/${r.id}`, "DELETE")}
              className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] text-text-3 hover:bg-danger/15 hover:text-danger-text"
            >✕</button>
          </div>
        ))}
        {rows.length === 0 && <div className="py-3 text-[13px] text-text-3">Nenhum custo fixo neste mês. Adicione abaixo (ex.: mensalidade do servidor).</div>}
      </div>
      <form onSubmit={add} className="mt-2 flex items-center gap-2.5 border-t border-[#212126] pt-3.5">
        <input name="item" required maxLength={80} placeholder="Nome (ex.: Servidor)" aria-label="Nome do novo custo" className={cn(INPUT, "min-w-0 flex-1")} />
        <span className="text-sm text-text-3">US$</span>
        <input name="amountUsd" required type="number" step="0.01" min="0" placeholder="0,00" aria-label="Valor do novo custo em dólares" className={cn(INPUT, "w-32 text-right")} />
        <Button type="submit" size="sm" disabled={busy}>Adicionar</Button>
      </form>
      {msg && <p role="status" className={cn("mt-2 text-[13px]", msg.ok ? "text-success-text" : "text-danger-text")}>{msg.text}</p>}
    </div>
  );
}
