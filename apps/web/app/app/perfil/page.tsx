import { redirect } from "next/navigation";

/** O Perfil de corte virou o "Estilo do corte" de cada monitor (aba Monitores). Esta rota fica só para links antigos e para a volta do "Conectar meu canal". */
export default function PerfilPage() {
  redirect("/app");
}
