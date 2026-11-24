"use client";

import { useEffect, useState } from "react";
import { gradient, hueOf } from "@/lib/gradient";

/** Foto de perfil do canal na Twitch. Sem foto (ou se a imagem falhar), mostra o degradê de sempre. */
export function ChannelAvatar({ login, url, size, seed = 0, dim }: { login: string; url?: string | null; size: number; seed?: number; dim?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return (
    <div
      className={`relative flex-none overflow-hidden ${dim ? "opacity-70" : ""}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), background: gradient(hueOf(login), seed) }}
    >
      {url && !failed && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem externa da Twitch, sem passar pelo otimizador
        <img src={url} alt={`Foto de perfil de ${login}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </div>
  );
}
