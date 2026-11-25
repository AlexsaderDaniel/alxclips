import { cn } from "@/lib/cn";

/** Marca: três barras de áudio sobre quadrado azul + "ALXclips". */
export function Logo({ size = "md", className }: { size?: "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "h-[30px] w-[30px] rounded-[9px] gap-[3px]" : "h-[26px] w-[26px] rounded-lg gap-[2px]";
  const bar = size === "lg" ? ["w-1 h-[13px]", "w-1 h-[19px]", "w-1 h-[9px]"] : ["w-[3px] h-3", "w-[3px] h-[17px]", "w-[3px] h-2"];
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className={cn("flex items-center justify-center bg-accent", box)} aria-hidden>
        {bar.map((b) => (
          <div key={b} className={cn("rounded-sm bg-white", b)} />
        ))}
      </div>
      <div className={cn("font-display font-bold tracking-[-0.02em]", size === "lg" ? "text-[22px]" : "text-[19px]")}>
        <span className="text-text">ALX</span>
        <span className="text-accent-soft">clips</span>
      </div>
    </div>
  );
}
