"use client";

import { useEffect, useRef, useState } from "react";
import { creditsFor } from "@alx/credits";
import { clipEndMs, type Project } from "@alx/project";

type State = { kind: "idle" } | { kind: "confirm" } | { kind: "working"; exportId: string; pct?: number } | { kind: "done"; exportId: string } | { kind: "error"; message: string };

/** Botão e janela de exportação: mostra a estimativa antes de cobrar, acompanha o progresso e entrega o MP4. */
export function ExportPanel({ projectId, getProject, waitSaved }: { projectId: string; getProject: () => Project; waitSaved: () => Promise<void> }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [estimate, setEstimate] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => () => clearInterval(timer.current), []);

  function open() {
    const p = getProject();
    const ms = Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEndMs)));
    setEstimate(creditsFor("render", { seconds: ms / 1000 }));
    setState({ kind: "confirm" });
  }

  async function start() {
    await waitSaved(); // exporta a revisão que o usuário está vendo
    const p = getProject();
    const res = await fetch(`/api/projects/${projectId}/exports`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aspect: p.format.aspect }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setState({ kind: "error", message: body.error ?? "Não foi possível exportar." });
    const exportId = body.exportId as string;
    setState({ kind: "working", exportId });
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      const r = await fetch(`/api/exports/${exportId}`);
      if (!r.ok) return;
      const s = (await r.json()) as { state: string; progress?: number };
      if (s.state === "done") {
        clearInterval(timer.current);
        setState({ kind: "done", exportId });
      } else if (s.state === "failed") {
        clearInterval(timer.current);
        setState({ kind: "error", message: "A exportação falhou. Devolvemos seus créditos." });
      } else setState({ kind: "working", exportId, pct: s.progress });
    }, 1500);
  }

  return (
    <span>
      <button onClick={open}>Exportar MP4</button>
      {state.kind !== "idle" && (
        <div role="dialog" aria-label="Exportar" style={{ position: "fixed", inset: "20% 30%", background: "#fff", color: "#000", border: "1px solid #888", padding: 16, zIndex: 10 }}>
          {state.kind === "confirm" && (
            <>
              <p>Exportar custa cerca de {estimate} crédito(s).</p>
              <button onClick={start}>Exportar</button> <button onClick={() => setState({ kind: "idle" })}>Cancelar</button>
            </>
          )}
          {state.kind === "working" && <p>Renderizando… {state.pct !== undefined ? `${state.pct}%` : ""}</p>}
          {state.kind === "done" && (
            <>
              <p>Pronto!</p>
              <a href={`/api/exports/${state.exportId}/download`}>Baixar MP4</a> <button onClick={() => setState({ kind: "idle" })}>Fechar</button>
            </>
          )}
          {state.kind === "error" && (
            <>
              <p role="alert">{state.message}</p>
              <button onClick={() => setState({ kind: "idle" })}>Fechar</button>
            </>
          )}
        </div>
      )}
    </span>
  );
}
