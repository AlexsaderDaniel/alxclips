import { cn } from "@/lib/cn";

/** Foto da conta, ou as iniciais enquanto não há foto. */
export function Avatar({ name, url, className }: { name?: string; url?: string | null; className: string }) {
  const box = cn("flex flex-none items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(140deg,#4067ff,#16246e)] font-extrabold text-white", className);
  // eslint-disable-next-line @next/next/no-img-element -- imagem privada, entregue pela nossa API com a sessão
  if (url) return <img src={url} alt="" className={cn(box, "object-cover")} />;
  return <span className={box} aria-hidden>{(name ?? "??").slice(0, 2).toUpperCase()}</span>;
}
