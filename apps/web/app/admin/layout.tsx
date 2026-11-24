import { requirePageSession } from "@/lib/page-session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageSession("admin");
  const links: [string, string][] = [
    ["/admin/mes", "Visão do mês"],
    ["/admin/pagar", "A pagar"],
    ["/admin/clientes", "Uso por cliente"],
    ["/admin/monitores", "Monitores ao vivo"],
    ["/admin/jobs", "Jobs e filas"],
    ["/admin/usuarios", "Usuários e créditos"],
    ["/admin/alertas", "Alertas e limites"],
  ];
  return (
    <div>
      <nav aria-label="Admin">
        {links.map(([href, label]) => (
          <span key={href}>
            <a href={href}>{label}</a>{" · "}
          </span>
        ))}
        <a href="/app">Voltar ao app</a>
      </nav>
      {children}
    </div>
  );
}
