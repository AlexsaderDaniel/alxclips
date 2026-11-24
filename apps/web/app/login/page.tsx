import { Logo } from "@/components/ui/logo";
import { gradient } from "@/lib/gradient";

// Miniaturas decorativas (gradientes abstratos, sem pessoas).
const COLUMNS: { shift: string; thumbs: { hue: number; a: number; tag?: string }[] }[] = [
  { shift: "-translate-y-[70px]", thumbs: [{ hue: 18, a: 3, tag: "94 · Pico de chat" }, { hue: 10, a: 12 }] },
  { shift: "translate-y-[50px]", thumbs: [{ hue: 5, a: 21 }, { hue: 30, a: 8, tag: "88 · Risada" }] },
  { shift: "-translate-y-[120px]", thumbs: [{ hue: 22, a: 14 }, { hue: 40, a: 27 }] },
];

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
          <a
            href="/api/auth/login"
            className="inline-flex items-center gap-3 rounded-[14px] bg-accent px-[26px] py-4 text-[17px] font-bold text-white shadow-[0_10px_30px_rgba(47,91,255,.28)] transition hover:-translate-y-px hover:bg-accent-hover hover:text-white active:translate-y-px"
          >
            <span className="relative inline-block h-[18px] w-5 rounded-[5px] bg-white" aria-hidden>
              <span className="absolute -bottom-1 left-1 border-4 border-transparent border-l-white border-t-white" />
            </span>
            Entrar com Twitch
          </a>
          <p className="mt-4 text-[13px] text-text-3">Usamos o login da Twitch só para identificar sua conta. Sem formulário, sem senha.</p>
        </div>
        <p className="text-xs text-text-3">Comece grátis no plano Free</p>
      </div>
      <div className="relative flex items-center justify-center gap-[18px] overflow-hidden p-8" aria-hidden>
        {COLUMNS.map((c, i) => (
          <div key={i} className={`flex -rotate-3 flex-col gap-[18px] ${c.shift}`}>
            {c.thumbs.map((t, j) => (
              <div key={j} className="relative h-[320px] w-[180px] rounded-2xl" style={{ background: gradient(t.hue, t.a) }}>
                {t.tag && <span className="absolute bottom-2.5 left-2.5 rounded-full bg-bg/80 px-2 py-[3px] text-xs font-bold">{t.tag}</span>}
              </div>
            ))}
          </div>
        ))}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#0a0a0b_0%,transparent_30%)]" />
      </div>
    </div>
  );
}
