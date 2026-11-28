import Link from "next/link";
import { Mascot } from "@/components/ui/mascot";

export default function NotFound() {
  return (
    // data-landing: tira a largura mínima de computador (link quebrado também chega pelo celular)
    <main data-landing className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <Mascot pose="confuso" className="mb-6 h-[220px] w-auto" />
      <h1 className="mb-2 font-display text-3xl font-extrabold">Página não encontrada</h1>
      <p className="mb-6 text-text-2">Esse endereço não existe ou mudou de lugar.</p>
      <Link href="/" className="rounded-control bg-accent px-5 py-2.5 font-bold text-white hover:bg-accent-hover hover:text-white">Voltar ao início</Link>
    </main>
  );
}
