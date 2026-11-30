"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Logo } from "./ui/logo";
import { Avatar } from "./ui/avatar";
import { ICON } from "./ui/icons";

export type Me = {
  login: string;
  /** Nulo = conta por e-mail que ainda não conectou a Twitch. */
  twitch: string | null;
  /** Endereço da foto de perfil; nulo = iniciais. */
  avatar: string | null;
  /** Código do país que a pessoa informou; nulo = não informado. */
  country: string | null;
  role: "user" | "admin";
  credits: number;
  plan: {
    id: string; name: string; kind: "legacy" | "trial" | "paid"; ended: boolean; notStarted: boolean; endsAt: number | null; renewsAt: number | null; filesDeleteAt: number | null;
    includedHours: number; maxConcurrentMonitors: number; maxRecording: number | null; maxAutoCutsPerHour: number | null; maxFps: number | null; storageGb: number;
  };
  usedHours: number;
  storageUsedGb: number;
  pendingMoments: number;
  activeMonitors: number;
};

const MeCtx = createContext<{ me: Me | null; refresh: () => void }>({ me: null, refresh: () => undefined });
/** Conta atual (saldo, plano, limites). Atualiza sozinha a cada 15 s e quando uma tela pede `refresh()`. */
export const useMe = () => useContext(MeCtx);

/** `soon`: funcionalidade que ainda vai chegar (aparece no menu com o selo "Em breve"). */
type NavItem = { href: string; label: string; icon: string; badge?: number; soon?: boolean };

const APP_NAV = (pending: number): NavItem[] => [
  { href: "/app", label: "Monitores", icon: ICON.monitores },
  { href: "/app/cortes", label: "Cortes", icon: ICON.cortes, badge: pending },
  { href: "/app/projetos", label: "Projetos", icon: ICON.projetos },
  { href: "/app/voz", label: "Voz IA", icon: ICON.voz },
  { href: "/app/ia", label: "Vídeo IA", icon: ICON.ia, soon: true },
  { href: "/app/creditos", label: "Créditos", icon: ICON.creditos },
  { href: "/app/planos", label: "Planos", icon: ICON.planos },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin/financeiro", label: "Financeiro", icon: ICON.a1 },
  { href: "/admin/usuarios", label: "Usuários", icon: ICON.a6 },
  { href: "/admin/operacao", label: "Operação", icon: ICON.a4 },
  { href: "/admin/saude", label: "Saúde", icon: ICON.saude },
];

function pageTitle(path: string, admin: boolean): string {
  if (admin) return `Admin · ${ADMIN_NAV.find((n) => path.startsWith(n.href))?.label ?? ""}`;
  if (path.startsWith("/app/cortes")) return "Cortes";
  if (path.startsWith("/app/projetos")) return "Projetos";
  if (path.startsWith("/app/voz")) return "Voz IA";
  if (path.startsWith("/app/ia")) return "Vídeo IA";
  if (path.startsWith("/app/creditos")) return "Créditos";
  if (path.startsWith("/app/planos")) return "Planos";
  if (path.startsWith("/app/conta")) return "Minha conta";
  return "Monitores";
}

const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

/** Casca do app: barra lateral de 216 px, topo de 56 px com saldo e menu da conta. O editor ocupa a tela toda. */
export function AppShell({ admin = false, children }: { admin?: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [menu, setMenu] = useState(false);
  const menuBox = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => m && setMe(m))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15_000);
    return () => clearInterval(t);
  }, [refresh]);

  // o menu da conta fecha ao clicar fora, ao apertar Esc e ao trocar de página
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent | TouchEvent) => {
      if (!menuBox.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("touchstart", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("touchstart", away);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);
  useEffect(() => setMenu(false), [path]);

  if (path.startsWith("/app/editor")) return <MeCtx.Provider value={{ me, refresh }}>{children}</MeCtx.Provider>;

  const nav = admin ? ADMIN_NAV : APP_NAV(me?.pendingMoments ?? 0);
  const usedPct = me && me.plan.includedHours > 0 ? Math.min(100, Math.round((me.usedHours / me.plan.includedHours) * 100)) : 0;

  return (
    <MeCtx.Provider value={{ me, refresh }}>
      <aside className="fixed bottom-0 left-0 top-0 z-20 flex w-[216px] flex-col border-r border-line bg-surface px-3 py-4">
        <Link href="/app" className="px-2 pb-[18px] pt-0.5 hover:text-text"><Logo /></Link>
        {admin && (
          <div className="mx-2 mb-2.5 flex flex-col gap-2">
            <span className="self-start rounded-full bg-warning/10 px-2 py-[3px] text-[11px] font-bold uppercase tracking-[.08em] text-warning">Admin · restrito</span>
            <Link href="/app" className="text-[13px] text-text-2 hover:text-text">← Voltar ao app</Link>
          </div>
        )}
        <nav aria-label={admin ? "Admin" : "Principal"} className="flex flex-col gap-0.5">
          {nav.map((n) => {
            const on = isActive(path, n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={cn("flex items-center gap-[11px] rounded-[10px] px-2.5 py-[9px] text-sm font-semibold hover:bg-[#232328] hover:text-text", on ? "bg-accent/15 text-accent-soft" : "text-text-2")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={n.icon} /></svg>
                <span className="flex-1 whitespace-nowrap">{n.label}</span>
                {!!n.badge && <span className="rounded-full bg-accent px-[7px] py-px text-[11px] font-extrabold text-white">{n.badge}</span>}
                {n.soon && <span className="flex-none whitespace-nowrap rounded-full bg-white/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-text-2">Em breve</span>}
              </Link>
            );
          })}
        </nav>
        <div className="flex-1" />
        {!admin && (
          <>
            <Link href={me?.plan.notStarted ? "/app" : "/app/creditos"} className="mb-2.5 block rounded-xl border border-line bg-surface-2 p-3 hover:border-line-2">
              <div className="text-[13px] font-semibold leading-tight text-text">Plano {me?.plan.name ?? "…"}</div>
              <div className="mb-2.5 mt-1 text-xs text-text-3">{me?.plan.notStarted ? "Conecte a Twitch para começar o teste" : me ? <><b className="font-medium text-text-2">{me.usedHours.toLocaleString("pt-BR")}</b> de {me.plan.includedHours.toLocaleString("pt-BR")} h {me.plan.ended ? "· plano encerrado" : me.plan.kind === "trial" ? "no teste" : me.plan.kind === "paid" ? "neste ciclo" : "neste mês"}</> : "Carregando…"}</div>
              <div className="h-[5px] overflow-hidden rounded-[9px] bg-line" role="progressbar" aria-label="Horas monitoradas do plano" aria-valuenow={usedPct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-[9px] bg-accent" style={{ width: `${Math.max(usedPct, me && me.usedHours > 0 ? 2 : 0)}%` }} />
              </div>
            </Link>
            {me?.role === "admin" && (
              <Link href="/admin/financeiro" className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-[13px] text-text-3 hover:bg-[#232328] hover:text-text">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON.admin} /></svg>Admin
              </Link>
            )}
          </>
        )}
      </aside>
      <header className="fixed left-[216px] right-0 top-0 z-[19] flex h-14 items-center justify-between border-b border-line bg-bg/90 px-7 backdrop-blur-[10px]">
        <h1 className="font-display text-[17px] font-bold tracking-[-0.01em]">{pageTitle(path, admin)}</h1>
        <div className="relative flex items-center gap-3.5">
          <Link href="/app/creditos" title="Ver créditos" className="flex items-center gap-2 rounded-full border border-line bg-surface-2 py-1.5 pl-2 pr-3.5 font-bold text-text hover:border-accent hover:text-text">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-text text-xs font-extrabold text-bg" aria-hidden>C</span>
            {me ? me.credits : "…"} <span className="font-medium text-text-2">créditos</span>
          </Link>
          <div ref={menuBox} className="relative">
          <button onClick={() => setMenu((v) => !v)} aria-label="Menu da conta" aria-expanded={menu} aria-haspopup="menu" className="flex rounded-full">
            <Avatar name={me?.login} url={me?.avatar} className="h-[34px] w-[34px] text-[13px]" />
          </button>
          {menu && (
            <div role="menu" className="absolute right-0 top-[44px] w-[260px] animate-alx-up rounded-xl border border-line-2 bg-surface-2 p-1.5 shadow-popover">
              <div className="mb-1 flex items-center gap-3 border-b border-line px-2.5 pb-2.5 pt-2">
                <Avatar name={me?.login} url={me?.avatar} className="h-11 w-11 text-[15px]" />
                <div className="min-w-0">
                  <div className="truncate font-bold">{me?.login}</div>
                  <div className="text-xs text-text-3">{me?.twitch ? `Twitch: ${me.twitch}` : "Twitch não conectada"} · Plano {me?.plan.name}</div>
                </div>
              </div>
              {[["/app/conta", "Perfil"], ["/app/conta?aba=configuracoes", "Configurações"]].map(([href, label]) => (
                <Link key={href} href={href!} onClick={() => setMenu(false)} className="block rounded-lg px-2.5 py-2 text-text hover:bg-surface-3 hover:text-text">{label}</Link>
              ))}
              {me?.role === "admin" && <Link href="/admin/financeiro" onClick={() => setMenu(false)} className="block rounded-lg px-2.5 py-2 text-text hover:bg-surface-3 hover:text-text">Painel admin</Link>}
              <button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.push("/"); router.refresh(); }}
                className="block w-full rounded-lg px-2.5 py-2 text-left text-[#ff8f8f] hover:bg-surface-3">Sair</button>
            </div>
          )}
          </div>
        </div>
      </header>
      <main className="ml-[216px] min-h-screen pb-6 pt-14">{children}</main>
    </MeCtx.Provider>
  );
}
