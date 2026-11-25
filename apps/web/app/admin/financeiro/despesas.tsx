"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type Despesa = { id: string; name: string; amountBrl: number; dueDay: number | null; estimated: boolean };

const INPUT = "rounded-[10px] border border-surface-4 bg-bg px-3 py-2 text-sm outline-none focus:border-accent disabled:opacity-60";
const ROW = "grid grid-cols-[1fr_72px_130px_150px_auto] items-center gap-2.5";

/** "110", "110,50" ou "110.50" em número; NaN se não for um valor. */
const parseBrl = (s: string): number => {
  const t = s.trim();
  if (t === "") return NaN;
  return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); // com vírgula, o ponto é separador de milhar
};
const show = (n: number) => String(n).replace(".", ",");

/** Despesas que se repetem todo mês (assinaturas, servidor): edita na própria linha (salva ao sair do campo), exclui e adiciona. Valores em reais. */
export function Despesas({ month, rows }: { month: string; rows: Despesa[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const b = (await r.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    setMsg(r.ok ? null : { ok: false, text: b.error ?? "Não foi possível salvar." });
    router.refresh();
    return r.ok;
  }
  const patch = (id: string, body: object) => call(`/api/admin/recurring-costs/${id}`, "PATCH", { month, ...body });

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const amountBrl = parseBrl(String(fd.get("amountBrl") ?? ""));
    const day = String(fd.get("dueDay") ?? "").trim();
    if (Number.isNaN(amountBrl)) return setMsg({ ok: false, text: "Informe o valor em reais." });
    if (await call("/api/admin/recurring-costs", "POST", { month, name: fd.get("name"), amountBrl, dueDay: day === "" ? null : Number(day), estimated: fd.get("estimated") === "on" })) form.reset();
  }

  return (
    <div>
      <div className={cn(ROW, "px-0.5 pb-1.5 text-[11.5px] font-bold uppercase tracking-[.05em] text-text-3")}>
        <span>Nome</span><span>Dia</span><span>Valor (R$)</span><span>Estimado</span><span />
      </div>
      {rows.map((r) => (
        <div key={r.id} className={cn(ROW, "border-t border-[#212126] py-2")}>
          <input defaultValue={r.name} maxLength={80} disabled={busy} aria-label={`Nome de ${r.name}`} className={cn(INPUT, "min-w-0")}
            onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== r.name && void patch(r.id, { name: e.target.value })} />
          <input defaultValue={r.dueDay ?? ""} type="number" min={1} max={31} placeholder="—" disabled={busy} aria-label={`Dia de pagamento de ${r.name}`} className={cn(INPUT, "w-full")}
            onBlur={(e) => (e.target.value === "" ? null : Number(e.target.value)) !== r.dueDay && void patch(r.id, { dueDay: e.target.value === "" ? null : Number(e.target.value) })} />
          <input defaultValue={show(r.amountBrl)} inputMode="decimal" disabled={busy} aria-label={`Valor de ${r.name} em reais`} className={cn(INPUT, "w-full text-right")}
            onBlur={(e) => { const v = parseBrl(e.target.value); if (!Number.isNaN(v) && v !== r.amountBrl) void patch(r.id, { amountBrl: v }); }} />
          <label className="flex items-center gap-2 text-[13px] text-text-2">
            <input type="checkbox" defaultChecked={r.estimated} disabled={busy} aria-label={`${r.name} é um valor estimado`} className="h-4 w-4 accent-[#2f5bff]" onChange={(e) => void patch(r.id, { estimated: e.target.checked })} />
            ainda não definido
          </label>
          <button type="button" disabled={busy} aria-label={`Excluir ${r.name}`} title="Tirar esta despesa a partir deste mês"
            onClick={() => window.confirm(`Tirar “${r.name}” a partir deste mês? Os meses anteriores continuam com ela.`) && void call(`/api/admin/recurring-costs/${r.id}?mes=${month}`, "DELETE")}
            className="flex h-9 w-9 items-center justify-center rounded-[10px] text-text-3 hover:bg-danger/15 hover:text-danger-text">✕</button>
        </div>
      ))}
      {rows.length === 0 && <div className="border-t border-[#212126] py-4 text-[13px] text-text-3">Nenhuma despesa fixa ainda. Adicione abaixo (ex.: assinatura do Claude Code, servidor).</div>}

      <form onSubmit={add} className={cn(ROW, "border-t border-[#212126] pt-3.5")}>
        <input name="name" required maxLength={80} placeholder="Nome (ex.: Claude Code)" aria-label="Nome da nova despesa" className={cn(INPUT, "min-w-0")} />
        <input name="dueDay" type="number" min={1} max={31} placeholder="dia" aria-label="Dia de pagamento da nova despesa" className={cn(INPUT, "w-full")} />
        <input name="amountBrl" required inputMode="decimal" placeholder="0,00" aria-label="Valor da nova despesa em reais" className={cn(INPUT, "w-full text-right")} />
        <label className="flex items-center gap-2 text-[13px] text-text-2"><input name="estimated" type="checkbox" aria-label="Valor ainda não definido" className="h-4 w-4 accent-[#2f5bff]" />estimado</label>
        <Button type="submit" size="sm" disabled={busy}>Adicionar</Button>
      </form>
      {msg && <p role="alert" className="mt-2 text-[13px] text-danger-text">{msg.text}</p>}
    </div>
  );
}
