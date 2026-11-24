"use client";

import { useEffect, useRef, useState } from "react";
import { fromOpenReel, type OpenReelProject } from "@alx/openreel-adapter";
import type { Project } from "@alx/project";
import { ExportPanel } from "./export-panel";
import { canonicalJson, editorSrc, trustedEditorMessage, type LoadMessage } from "@/lib/editor-bridge";

type Props = { projectId: string; initialRevision: number; project: Project; orProject: OpenReelProject; media: Record<string, string> };

export function EditorHost({ projectId, initialRevision, project, orProject, media }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const base = useRef(project);
  const revision = useRef(initialRevision);
  const saving = useRef(false);
  const queued = useRef<unknown>(null);
  const [status, setStatus] = useState("Carregando o editor…");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => setSrc(editorSrc(window.location.origin)), []);

  /** Espera o salvamento em andamento (e o debounce de 1 s do editor) terminar antes de exportar. */
  const waitSaved = async () => {
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < 50 && (saving.current || queued.current); i++) await new Promise((r) => setTimeout(r, 100));
  };

  useEffect(() => {
    async function save(orChange: unknown) {
      if (saving.current) {
        queued.current = orChange; // salva só a última edição quando o salvamento atual terminar
        return;
      }
      saving.current = true;
      try {
        const { project: next, warnings: w } = fromOpenReel(orChange as OpenReelProject, base.current);
        setWarnings(w);
        // abrir o editor também dispara "change" (ele normaliza o projeto): sem mudança real, não grava
        if (canonicalJson({ ...next, revision: 0 }) === canonicalJson({ ...base.current, revision: 0 })) {
          setStatus("Salvo");
          return;
        }
        const res = await fetch(`/api/projects/${projectId}`, {
          method: "PUT",
          headers: { "content-type": "application/json", "if-match": String(revision.current) },
          body: JSON.stringify({ ...next, revision: revision.current }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          revision.current = body.revision;
          base.current = { ...next, revision: body.revision };
          setStatus("Salvo agora há pouco");
        } else if (res.status === 409) {
          setStatus("Este corte foi alterado em outra aba. Recarregue a página para não perder nada.");
        } else {
          setStatus(body.error ?? "Não foi possível salvar.");
        }
      } catch {
        setStatus("Sem conexão: tentaremos salvar de novo na próxima edição.");
      } finally {
        saving.current = false;
        if (queued.current) {
          const q = queued.current;
          queued.current = null;
          void save(q);
        }
      }
    }

    const onMessage = (e: MessageEvent) => {
      const m = trustedEditorMessage(e, { origin: window.location.origin, frame: frame.current?.contentWindow });
      if (!m) return;
      if (m.type === "alx:ready") {
        const load: LoadMessage = { type: "alx:load", project: orProject, media };
        frame.current?.contentWindow?.postMessage(load, window.location.origin);
        setStatus("Salvo");
      } else if (m.type === "alx:change") {
        setStatus("Salvando…");
        void save(m.project);
      } else if (m.type === "alx:error") {
        setStatus(`Erro no editor: ${m.message}`);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [projectId, orProject, media]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 40px)" }}>
      <div role="status">
        <ExportPanel projectId={projectId} getProject={() => base.current} waitSaved={waitSaved} />{" "}
        {status}
        {warnings.length > 0 && <span title={warnings.join("\n")}> · {warnings.length} aviso(s)</span>}
      </div>
      {src && <iframe ref={frame} title="Editor" src={src} style={{ flex: 1, border: 0 }} />}
    </div>
  );
}
