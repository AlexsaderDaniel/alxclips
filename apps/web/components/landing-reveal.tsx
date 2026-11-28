"use client";
import { useEffect } from "react";

/**
 * Entrada das seções ao rolar: quem está abaixo da tela fica escondido ("off") e entra ("on") quando aparece.
 * Só o JavaScript esconde: sem ele, ou com movimento desligado, tudo continua visível.
 */
export function RevealOnScroll() {
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.reveal = "on";
          io.unobserve(e.target);
        }
      },
      // só dispara com o item já um pouco dentro da tela, para a entrada ser vista
      { rootMargin: "0px 0px -12% 0px" },
    );
    for (const el of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.88) continue; // já está na tela: não pisca
      el.dataset.reveal = "off";
      io.observe(el);
    }
    return () => io.disconnect();
  }, []);
  return null;
}
