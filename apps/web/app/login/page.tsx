import { DecorThumbs, TwitchButton } from "@/components/hero-parts";
import { Logo } from "@/components/ui/logo";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <div className="grid min-h-screen grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)] bg-[radial-gradient(120%_90%_at_85%_10%,#101a3d_0%,#0a0a0b_55%)]">
      <div className="flex min-w-0 flex-col justify-between px-[72px] py-14">
        <Logo size="lg" />
        <div className="max-w-[560px]">
          <h1 className="mb-[22px] font-display text-[68px] font-extrabold leading-[.98] tracking-[-0.035em] text-balance">
            Cole a live. A gente acha os <span className="text-accent-soft">melhores momentos.</span>
          </h1>
          <p className="mb-9 max-w-[460px] text-lg leading-normal text-text-2">
            A IA acompanha o chat em tempo real e entrega cortes prontos, com nota e motivo. Você só aprova e exporta.
          </p>
          {erro === "negado" && <p role="alert" className="mb-4 text-danger-text">Você cancelou o login na Twitch. Tente de novo quando quiser.</p>}
          <TwitchButton />
          <p className="mt-4 text-[13px] text-text-3">Usamos o login da Twitch só para identificar sua conta. Sem formulário, sem senha.</p>
        </div>
        <a href="/privacidade" className="w-fit text-xs text-text-3 hover:text-text">Política de privacidade</a>
      </div>
      <div className="relative flex items-center justify-center gap-[18px] overflow-hidden p-8" aria-hidden>
        <DecorThumbs />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#0a0a0b_0%,transparent_30%)]" />
      </div>
    </div>
  );
}
