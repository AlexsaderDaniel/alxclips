import { redirect } from "next/navigation";

/** "Visão do mês" e "A pagar" viraram o painel Financeiro; a rota fica só para links antigos. */
export default async function Pagar({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  redirect(mes ? `/admin/financeiro?mes=${encodeURIComponent(mes)}` : "/admin/financeiro");
}
