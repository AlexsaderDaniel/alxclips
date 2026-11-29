import { redirect } from "next/navigation";

/** O Perfil de corte virou o ajuste "Avançado" da aba Monitores. Esta rota fica só para links antigos e para a volta do "Conectar meu canal". */
export default function PerfilPage() {
  redirect("/app");
}
