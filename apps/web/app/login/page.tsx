import { redirect } from "next/navigation";

/** Endereço antigo: a entrada agora é a página inicial. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  redirect(erro === "negado" ? "/?erro=negado" : "/");
}
