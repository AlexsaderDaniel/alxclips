"use client";

import Link from "next/link";
import { useMe } from "@/components/app-shell";

/** Tela Planos. Só informação real: no beta fechado existe um plano único e sem cobrança; os planos pagos entram quando houver custo e preço definidos. */
export function PlanosPanel() {
  const { me } = useMe();
  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6 px-10 pt-10">
      <div>
        <h1 className="mb-1.5 font-display text-4xl font-extrabold tracking-[-0.025em]">Planos</h1>
        <div className="text-text-2">Veja o plano que você usa hoje.</div>
      </div>

      <div className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-accent bg-[#141a30] px-[22px] py-6">
        <span className="w-fit rounded-full bg-accent px-[11px] py-[3px] text-[11.5px] font-extrabold text-white">Seu plano</span>
        <div className="font-display text-3xl font-extrabold tracking-[-0.02em]">{me?.plan.name ?? "Beta fechado"}</div>
        <div className="text-text-2">Sem cobrança durante o beta. Os créditos são liberados pela equipe e aparecem em Créditos.</div>
        <Link href="/app/creditos" className="w-fit rounded-[9px] bg-accent px-3 py-[7px] text-[13px] font-extrabold text-white hover:bg-accent-hover hover:text-white">Ver meus créditos</Link>
      </div>

      <div className="rounded-xl border border-line bg-surface px-4 py-3.5 text-[13.5px] leading-[1.6] text-text-2">
        Os planos pagos ainda não existem. Quando o ALXclips tiver os custos e os preços definidos, eles aparecem aqui.
      </div>
    </div>
  );
}
