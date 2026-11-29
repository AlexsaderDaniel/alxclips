"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Pede a página de novo de tempos em tempos (só com a aba à vista). */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
