// Miniaturas animadas dos cartões da página inicial: cada uma mostra o que o passo ou o recurso faz.
// Só CSS (globals.css, "página inicial"); o estado base de cada peça é o quadro final, parado.

const PICOS = [22, 30, 26, 38, 30, 44, 64, 100, 82, 52, 34, 40, 28, 36, 24, 30];
// ondas de uma gravação: as partes baixas são os silêncios que o editor corta
const ONDAS = [60, 90, 70, 8, 8, 8, 80, 100, 65, 85, 8, 8, 70, 95, 55, 75];
const VOZ = [35, 60, 100, 55, 80, 40, 95, 70, 45, 85, 60, 30];

const delay = (ms: number): React.CSSProperties => ({ animationDelay: `${ms}ms` });

function Box({ art, children }: { art: string; children: React.ReactNode }) {
  return (
    <div data-art={art} aria-hidden className="relative mb-4 flex h-[72px] items-center overflow-hidden rounded-xl border border-line bg-bg px-3">
      {children}
    </div>
  );
}

const Ok = ({ children }: { children: React.ReactNode }) => (
  <span className="alx-ok rounded-full bg-success px-2.5 py-1 text-xs font-black text-[#06210f]">{children}</span>
);

export const STEP_ART = [
  <Box key="link" art="link">
    <span className="alx-type inline-block w-[18ch] overflow-hidden whitespace-nowrap border-r-2 border-accent-soft font-mono text-[12.5px] text-text">twitch.tv/seucanal</span>
  </Box>,
  <Box key="picos" art="picos">
    <div className="flex h-12 w-full items-end gap-[3px]">
      {PICOS.map((h, i) => (
        <span key={i} className={`alx-eq flex-1 origin-bottom rounded-sm ${h >= 80 ? "bg-accent-soft" : "bg-accent/60"}`} style={{ height: `${h}%`, ...delay(i * 90) }} />
      ))}
    </div>
    <span className="alx-mark absolute left-[46%] top-1.5 h-2.5 w-2.5 rounded-full bg-success" />
  </Box>,
  <Box key="revisao" art="revisao">
    <div className="relative h-9 flex-1 rounded-md bg-surface-2">
      <div className="alx-trim absolute inset-y-0 left-[22%] right-[18%] rounded-md border-x-[5px] border-y-2 border-accent bg-accent/25" />
    </div>
    <span className="ml-3"><Ok>✓</Ok></span>
  </Box>,
  <Box key="exportacao" art="exportacao">
    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-3">
      <div className="alx-fill h-full origin-left rounded-full bg-accent" />
    </div>
    <span className="ml-3"><Ok>MP4 ✓</Ok></span>
  </Box>,
];

export const FEATURE_ART = [
  <Box key="editor" art="editor">
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex gap-1"><span className="h-3 w-[38%] rounded bg-accent" /><span className="h-3 w-[26%] rounded bg-accent/60" /><span className="h-3 w-[30%] rounded bg-accent" /></div>
      <div className="flex gap-1 pl-[14%]"><span className="h-3 w-[30%] rounded bg-warning/70" /><span className="h-3 w-[22%] rounded bg-warning/70" /></div>
      <div className="flex gap-1"><span className="h-3 w-[72%] rounded bg-success/60" /></div>
    </div>
    <span className="alx-head absolute inset-y-2 left-[56%] w-0.5 bg-white" />
  </Box>,
  <Box key="silencio" art="silencio">
    <div className="flex h-12 w-full items-center justify-center gap-[3px]">
      {ONDAS.map((h, i) => (
        <span key={i} className={h < 20 ? "alx-silence w-0 rounded-sm bg-danger" : "w-2 rounded-sm bg-accent-soft"} style={{ height: `${h}%` }} />
      ))}
    </div>
  </Box>,
  <Box key="voz" art="voz">
    <div className="flex h-12 w-full items-center justify-center gap-1.5">
      {VOZ.map((h, i) => (
        <span key={i} className="alx-eq w-1.5 rounded-full bg-accent-soft" style={{ height: `${h}%`, ...delay(i * 110) }} />
      ))}
    </div>
  </Box>,
];

/** Faixa de duração de um estilo de corte, numa régua de 0 ao maior máximo. */
export function DurationBar({ min, max, of }: { min: number; max: number; of: number }) {
  return (
    <span aria-hidden className="relative mt-3 block h-2 overflow-hidden rounded-full bg-surface-3">
      <span className="alx-grow absolute inset-y-0 origin-left rounded-full bg-accent" style={{ left: `${(min / of) * 100}%`, width: `${((max - min) / of) * 100}%` }} />
    </span>
  );
}
