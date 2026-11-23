import { requirePageSession } from "@/lib/page-session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requirePageSession();
  return (
    <div>
      <nav>
        <a href="/app">Monitores</a> · <a href="/app/cortes">Cortes</a> · <a href="/app/perfil">Perfil de corte</a>
        <form action="/api/auth/logout" method="post" style={{ display: "inline" }}>
          <button type="submit">Sair</button>
        </form>
      </nav>
      {children}
    </div>
  );
}
