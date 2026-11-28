import { gradient } from "@/lib/gradient";

/** Botão de login do protótipo (tela "Entrar"), usado em /login e na página inicial. */
export function TwitchButton() {
  return (
    <a
      href="/api/auth/login"
      className="inline-flex items-center gap-3 rounded-[14px] bg-accent px-[26px] py-4 text-[17px] font-bold text-white shadow-[0_10px_30px_rgba(47,91,255,.28)] transition hover:-translate-y-px hover:bg-accent-hover hover:text-white active:translate-y-px"
    >
      <span className="relative inline-block h-[18px] w-5 rounded-[5px] bg-white" aria-hidden>
        <span className="absolute -bottom-1 left-1 border-4 border-transparent border-l-white border-t-white" />
      </span>
      Entrar com Twitch
    </a>
  );
}

// Miniaturas decorativas (gradientes abstratos, sem pessoas).
const COLUMNS: { shift: string; thumbs: { hue: number; a: number; tag?: string }[] }[] = [
  { shift: "-translate-y-[40px] lg:-translate-y-[70px]", thumbs: [{ hue: 18, a: 3, tag: "Pico de chat" }, { hue: 10, a: 12 }] },
  { shift: "translate-y-[30px] lg:translate-y-[50px]", thumbs: [{ hue: 5, a: 21 }, { hue: 30, a: 8, tag: "Risada" }] },
  { shift: "-translate-y-[70px] lg:-translate-y-[120px]", thumbs: [{ hue: 22, a: 14 }, { hue: 40, a: 27 }] },
];

export function DecorThumbs() {
  return (
    <>
      {COLUMNS.map((c, i) => (
        <div key={i} className={`flex -rotate-3 flex-col gap-3 lg:gap-[18px] ${c.shift}`}>
          {c.thumbs.map((t, j) => (
            <div key={j} className="relative h-[178px] w-[100px] rounded-2xl lg:h-[320px] lg:w-[180px]" style={{ background: gradient(t.hue, t.a) }}>
              {t.tag && <span className="absolute bottom-2.5 left-2.5 rounded-full bg-bg/80 px-2 py-[3px] text-[11px] font-bold lg:text-xs">{t.tag}</span>}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
