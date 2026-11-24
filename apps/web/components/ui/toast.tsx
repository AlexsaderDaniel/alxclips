"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

type Toast = { msg: string; undo?: () => void };
const Ctx = createContext<(msg: string, undo?: () => void) => void>(() => undefined);

/** Aviso curto no rodapé, com "Desfazer" opcional (some em 4,2 s). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((msg: string, undo?: () => void) => {
    clearTimeout(timer.current);
    setToast({ msg, undo });
    timer.current = setTimeout(() => setToast(null), 4200);
  }, []);
  return (
    <Ctx.Provider value={say}>
      {children}
      {toast && (
        <div role="status" className="fixed bottom-16 left-1/2 z-[100] flex -translate-x-1/2 animate-alx-up items-center gap-4 rounded-[14px] bg-text py-[11px] pl-[18px] pr-3.5 font-semibold text-surface shadow-[0_14px_40px_rgba(0,0,0,.55)]">
          <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#1f9d5a] text-[11px] text-white" aria-hidden>✓</span>
          {toast.msg}
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="rounded-md px-1.5 py-0.5 font-extrabold text-accent hover:bg-black/10"
            >
              Desfazer
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
