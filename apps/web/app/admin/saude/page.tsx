import { AdminHead, AdminPage, Card, Chip, type Tone } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { checkHealth, healthDeps, type HealthState } from "@/lib/health";
import { requirePageSession } from "@/lib/page-session";
import { cn } from "@/lib/cn";
import { AutoRefresh } from "./auto-refresh";

export const dynamic = "force-dynamic";

const STATE: Record<HealthState, { text: string; tone: Tone; dot: string; border: string }> = {
  ok: { text: "Funcionando", tone: "good", dot: "bg-success", border: "" },
  warn: { text: "Atenção", tone: "warn", dot: "bg-warning", border: "border-warning/40" },
  down: { text: "Com problema", tone: "bad", dot: "bg-danger", border: "border-danger/50" },
};

export default async function Saude() {
  await requirePageSession("admin");
  const checks = await checkHealth(healthDeps(getPool()));
  const bad = checks.filter((c) => c.state !== "ok").length;
  const now = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <AdminPage>
      <AdminHead
        kicker="Admin · Saúde"
        question={bad === 0 ? "Está tudo funcionando." : bad === 1 ? "1 item precisa de atenção." : `${bad} itens precisam de atenção.`}
        note={`Conferido às ${now} · atualiza sozinho a cada 30 segundos. Se o servidor inteiro cair, esta tela cai junto.`}
      />
      <AutoRefresh seconds={30} />
      <ul className="grid grid-cols-3 gap-4">
        {checks.map((c) => (
          <li key={c.id}>
            <Card className={cn("flex h-full flex-col gap-2.5", STATE[c.state].border)}>
              <div className="flex items-center gap-2.5">
                <span aria-hidden className={cn("h-2.5 w-2.5 flex-none rounded-full", STATE[c.state].dot, c.state === "ok" && "animate-alx-pulse")} />
                <b className="flex-1">{c.label}</b>
                <Chip tone={STATE[c.state].tone}>{STATE[c.state].text}</Chip>
              </div>
              <p className="text-[13px] text-text-2">{c.detail}</p>
            </Card>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
