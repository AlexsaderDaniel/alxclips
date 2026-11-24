import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "outline" | "danger" | "success" | "warning";
const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover active:translate-y-px",
  secondary: "bg-surface-3 hover:bg-surface-4",
  outline: "border border-line-2 hover:bg-surface-3",
  danger: "border border-line-2 text-danger-text hover:bg-danger/10 hover:border-danger",
  success: "bg-success text-[#052313] hover:brightness-110",
  warning: "bg-warning text-[#2a1d00] hover:brightness-110",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      {...rest}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "rounded-[9px] px-3 py-1.5 text-[13px]" : size === "lg" ? "rounded-[14px] px-7 py-4 text-base font-bold" : "rounded-[10px] px-3.5 py-2.5",
        VARIANT[variant],
        className,
      )}
    />
  );
}

/** Botão só com ícone; o `label` vira o nome acessível. */
export function IconButton({ label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button {...rest} aria-label={label} title={label} className={cn("flex h-8 w-8 items-center justify-center rounded-[9px] hover:bg-surface-3", className)} />;
}

/** Tecla de atalho. */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("rounded-md border border-line-2 bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-text-2", className)}>{children}</kbd>;
}
