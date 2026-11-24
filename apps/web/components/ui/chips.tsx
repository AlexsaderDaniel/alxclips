import { cn } from "@/lib/cn";

/** Motivo do corte: Pico de chat = azul; Risada = cinza; os demais seguem o cinza. */
export function ReasonChip({ reason, className }: { reason: string; className?: string }) {
  const label = ({ chat_spike: "Pico de chat", laughter: "Risada", hype: "Pico de volume", scream: "Grito", manual: "Manual" } as Record<string, string>)[reason] ?? reason;
  const blue = reason === "chat_spike";
  return (
    <span className={cn("rounded-full px-[9px] py-[3px] text-xs font-bold", blue ? "bg-accent/20 text-[#9db3ff]" : "bg-white/10 text-[#d6d8de]", className)}>{label}</span>
  );
}

/** Quem fez: IA (branco 10%) ou Você (azul). */
export function OriginBadge({ by, className }: { by: "ai" | "user"; className?: string }) {
  return (
    <span className={cn("rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold", by === "ai" ? "bg-white/10 text-[#d6d8de]" : "bg-accent/20 text-accent-soft", className)}>
      {by === "ai" ? "IA" : "Você"}
    </span>
  );
}

export type MonitorStatus = "pending" | "waiting_live" | "running" | "paused" | "stopped" | "error";

const STATUS: Record<MonitorStatus, { label: string; cls: string; dot: React.ReactNode }> = {
  running: { label: "Monitorando", cls: "bg-success/15 text-success-text", dot: <span className="h-2 w-2 animate-alx-pulse rounded-full bg-success" /> },
  pending: { label: "Iniciando", cls: "bg-warning/15 text-warning-text", dot: <span className="text-sm leading-none">◔</span> },
  waiting_live: { label: "Aguardando entrar no ar", cls: "bg-warning/15 text-warning-text", dot: <span className="text-sm leading-none">◔</span> },
  paused: { label: "Pausado", cls: "bg-[rgba(180,182,191,.14)] text-[#c8cad1]", dot: <span className="text-[8px] tracking-[-1px]">❚❚</span> },
  stopped: { label: "Parado", cls: "bg-[rgba(180,182,191,.14)] text-[#c8cad1]", dot: <span className="h-2 w-2 rounded-full bg-text-3" /> },
  error: { label: "Erro de conexão", cls: "bg-danger/15 text-danger-text", dot: <span className="text-[13px] font-black leading-none">!</span> },
};

/** Estado do monitor, cada um com cor e glifo próprios (nunca só cor). */
export function StatusChip({ status, label, className }: { status: MonitorStatus; label?: string; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-[7px] rounded-full py-[5px] pl-[9px] pr-[11px] text-[12.5px] font-bold", s.cls, className)}>
      {s.dot}
      {label ?? s.label}
    </span>
  );
}

export function PlanBadge({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-accent-soft">{children}</span>;
}
