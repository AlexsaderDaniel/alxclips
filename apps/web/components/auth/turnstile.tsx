"use client";

import { useEffect, useRef } from "react";

type Widget = { render(el: HTMLElement, options: Record<string, unknown>): string; remove(id: string): void };
const widget = () => (window as unknown as { turnstile?: Widget }).turnstile;

let loading: Promise<Widget> | undefined;
function load(): Promise<Widget> {
  return (loading ??= new Promise<Widget>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve(widget()!);
    s.onerror = () => {
      loading = undefined;
      s.remove();
      reject(new Error("captcha"));
    };
    document.head.appendChild(s);
  }));
}

/** Captcha do Cloudflare. Cada resposta vale uma vez: para pedir outra, troque a `key`. */
export function Turnstile({ siteKey, onToken, onError }: { siteKey: string; onToken: (t: string) => void; onError: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef({ onToken, onError });
  cb.current = { onToken, onError };
  useEffect(() => {
    let id: string | undefined;
    let gone = false;
    load()
      .then((t) => {
        if (gone || !box.current) return;
        id = t.render(box.current, {
          sitekey: siteKey, theme: "dark", language: "pt-br",
          callback: (token: string) => cb.current.onToken(token),
          "expired-callback": () => cb.current.onToken(""),
          "error-callback": () => cb.current.onError(),
        });
      })
      .catch(() => cb.current.onError());
    return () => {
      gone = true;
      if (id) widget()?.remove(id);
    };
  }, [siteKey]);
  return <div ref={box} className="min-h-[65px]" />;
}
