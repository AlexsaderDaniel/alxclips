"use client";

import { useState } from "react";

/** Quadro do vídeo por cima do degradê. Se ainda não há miniatura (ou falhou), o degradê continua aparecendo. */
export function Thumb({ assetId, gradient, className, children }: { assetId?: string | null; gradient: string; className?: string; children?: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden ${className ?? ""}`} style={{ background: gradient }}>
      {assetId && !failed && (
        // eslint-disable-next-line @next/next/no-img-element -- rota própria, protegida por sessão
        <img src={`/api/assets/${assetId}/thumb`} alt="" loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
      )}
      {children}
    </div>
  );
}
