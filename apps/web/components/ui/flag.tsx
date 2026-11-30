import "flag-icons/css/flag-icons.min.css";
import { cn } from "@/lib/cn";
import { countryName } from "@/lib/countries";

/** Bandeira do país (o Windows não desenha os emojis de bandeira). Cada imagem só é baixada quando aparece. */
export function Flag({ code, className }: { code: string; className?: string }) {
  const name = countryName(code);
  return <span className={cn(`fi fi-${code.toLowerCase()} rounded-[3px]`, className)} role="img" aria-label={name} title={name} />;
}
