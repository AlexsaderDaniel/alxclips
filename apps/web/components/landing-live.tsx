import { Mascot } from "./ui/mascot";

const CHAT = ["boa", "kkkk", "olha isso", "QUE ISSO", "KKKKKKKK", "NÃO ACREDITO", "CLIPA!", "absurdo demais"];
// volume e chat ao longo do tempo: calmo, pico, volta ao normal
const BARS = [18, 24, 16, 28, 22, 30, 20, 26, 34, 28, 38, 46, 62, 82, 100, 94, 76, 88, 58, 42, 34, 26, 32, 22, 28, 18, 24, 20];
const PEAK = 70;

/**
 * Topo da página inicial: uma live de exemplo acontecendo. O chat dispara, o pico aparece nas barras,
 * o Alxinho pula e o corte fica pronto. Só CSS (globals.css, "página inicial"); sem movimento, fica no quadro final.
 */
export function LiveDemo() {
  return (
    <div className="relative h-[570px] min-w-0 lg:h-[640px]">
      {/* os pés ficam apoiados no painel de baixo (cerca de 190 px de altura) */}
      <div className="alx-hop absolute inset-x-0 bottom-[180px] flex justify-center">
        <Mascot pose="joinha" className="alx-float h-[280px] w-auto drop-shadow-[0_20px_40px_rgba(47,91,255,.35)] lg:h-[360px]" />
      </div>

      {/* balão de fala: o quadradinho girado é o bico, apontando para o boné */}
      <p className="alx-pop absolute right-0 top-4 w-[215px] origin-bottom-left rounded-[22px] bg-white px-4 py-3 text-sm font-semibold leading-snug text-bg shadow-popover lg:top-6 lg:w-[230px] lg:text-[15px]">
        <b className="text-accent">Oi, eu sou o Alxinho!</b> Eu fico de olho na live pra você.
        <span className="absolute -bottom-[7px] left-7 h-4 w-4 rotate-45 rounded-[3px] bg-white" aria-hidden />
      </p>

      <div role="img" aria-label="Exemplo: o chat dispara durante a live e o ALXclips deixa o corte pronto."
        className="absolute inset-x-0 bottom-0 mx-auto max-w-[460px] rounded-panel border border-line-2 bg-surface/95 p-4 shadow-popover">
        <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-text-2">
          <span className="h-2 w-2 animate-alx-pulse rounded-full bg-success" />
          Live de exemplo
        </div>
        <div className="h-[66px] overflow-hidden [mask-image:linear-gradient(180deg,transparent,#000_40%)]">
          <ul className="alx-chat [transform:translateY(-110px)]">
            {CHAT.map((m, i) => (
              <li key={m} className="flex h-[22px] items-center gap-2 text-[13px]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: `hsl(${(i * 67) % 360} 70% 62%)` }} />
                {m}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-3 flex h-[52px] items-end gap-[3px]">
          {BARS.map((h, i) => (
            <span key={i} className={`alx-bar flex-1 origin-bottom rounded-sm ${h >= PEAK ? "bg-accent-soft" : "bg-accent/60"}`}
              style={{ height: `${h}%`, animationDelay: `${i * 130}ms` }} />
          ))}
        </div>
      </div>

      <div className="alx-toast absolute left-0 top-[310px] flex items-center gap-3 rounded-2xl border border-success/40 bg-surface-2 px-4 py-3 shadow-popover lg:top-[325px]" aria-hidden>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-success font-black text-[#06210f]">✓</span>
        <span>
          <b className="block text-[15px]">Corte pronto</b>
          <span className="text-xs text-text-3">Motivo: pico no chat</span>
        </span>
      </div>
    </div>
  );
}
