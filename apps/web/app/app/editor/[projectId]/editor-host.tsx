"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { fromOpenReel, type OpenReelProject } from "@alx/openreel-adapter";
import type { Project } from "@alx/project";
import { removeCamera } from "@alx/project/framing";
import { useMe } from "@/components/app-shell";
import { ExportDialog, type ExportDialogHandle } from "@/components/editor/export-dialog";
import { VersionsMenu } from "@/components/editor/versions-menu";
import { useToast } from "@/components/ui/toast";
import { audioTrimsToFit, clipIds } from "@/lib/audio-fit";
import { assetFromUpload, capturePicks, deletedMedia, newMediaItems, takePick } from "@/lib/editor-import";
import { attachTheme } from "@/lib/editor-theme";
import { attachTranslator } from "@/lib/editor-translate";
import { attachUx, projectDetails } from "@/lib/editor-ux";
import { fetchPlugin, loadPlugins } from "@/lib/editor-plugins";
import { EditorTour } from "@/components/editor/editor-tour";
import { AiCutter } from "@/components/editor/ai-cutter";import { FormatPanel } from "@/components/editor/format-panel";
import { canonicalJson, editorSrc, trustedEditorMessage, type LoadMessage } from "@/lib/editor-bridge";

type Props = {
  projectId: string; initialRevision: number; project: Project; orProject: OpenReelProject; media: Record<string, string>;
  title: string; origin: { reason: string; score: number; channel: string | null } | null;
};

export function EditorHost({ projectId, initialRevision, project, orProject, media, title, origin }: Props) {
  const toast = useToast();
  const { me, refresh } = useMe();
  const exporter = useRef<ExportDialogHandle>(null);
  const [name, setName] = useState(title);
  const savedName = useRef(title);
  const frame = useRef<HTMLIFrameElement>(null);
  const base = useRef(project);
  const revision = useRef(initialRevision);
  const saving = useRef(false);
  const queued = useRef<unknown>(null);
  // importar mídia: arquivos escolhidos no editor, envios em andamento, última edição (para salvar de novo depois do envio) e "há asset novo para gravar"
  const picks = useRef<File[]>([]);
  const uploading = useRef(new Set<string>());
  const lastChange = useRef<unknown>(null);
  const assetsDirty = useRef(false);
  const knownClips = useRef<Set<string> | null>(null); // clipes que já existiam: só os novos podem ser encurtados
  // mídia que estava na biblioteca na última leitura (para notar o que foi excluído); começa pelo projeto aberto, porque o editor só avisa quando algo muda
  const libraryIds = useRef(new Set((orProject.mediaLibrary?.items ?? []).map((i) => i.id)));
  // painel Detalhes do editor: última versão do projeto, nome atual e a função que o redesenha
  const shown = useRef(project);
  const nameNow = useRef(title);
  const ux = useRef<{ refresh: () => void } | null>(null);
  const openTour = useRef<(() => void) | null>(null);
  const toggleFormat = useRef<(() => void) | null>(null);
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
        shown.current = next;
        ux.current?.refresh();
        // abrir o editor também dispara "change" (ele normaliza o projeto): sem mudança real, não grava (a não ser que haja mídia nova a registrar)
        if (!assetsDirty.current && canonicalJson({ ...next, revision: 0 }) === canonicalJson({ ...base.current, revision: 0 })) {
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
          assetsDirty.current = false;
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

    /** Mídia importada no editor: sobe o arquivo escolhido, registra o asset no projeto e salva de novo (o clipe só entra depois disso). */
    async function importNew(orChange: OpenReelProject) {
      const known = new Set(base.current.assets.map((a) => a.id));
      for (const it of newMediaItems(orChange.mediaLibrary?.items ?? [], known)) {
        if (uploading.current.has(it.id)) continue;
        const file = takePick(picks.current, it);
        if (!file) continue;
        uploading.current.add(it.id);
        setStatus(`Enviando ${it.name}…`);
        try {
          const q = new URLSearchParams({ id: it.id, name: it.name, ...(it.duration > 0 ? { durationMs: String(Math.round(it.duration * 1000)) } : {}) });
          const r = await fetch(`/api/projects/${projectId}/assets?${q}`, { method: "POST", headers: { "content-type": file.type || `${it.type}/octet-stream` }, body: file });
          const b = (await r.json().catch(() => ({}))) as { storageKey?: string; error?: string };
          if (!r.ok || !b.storageKey) {
            toast(b.error ?? `Não consegui enviar ${it.name}.`);
            continue;
          }
          base.current = { ...base.current, assets: [...base.current.assets, assetFromUpload(it, b.storageKey)] };
          assetsDirty.current = true;
          void save(lastChange.current);
        } catch {
          toast(`Não consegui enviar ${it.name}. Confira a conexão.`);
        } finally {
          uploading.current.delete(it.id);
        }
      }
    }

    const onMessage = (e: MessageEvent) => {
      const m = trustedEditorMessage(e, { origin: window.location.origin, frame: frame.current?.contentWindow });
      if (!m) return;
      if (m.type === "alx:ready") {
        const load: LoadMessage = { type: "alx:load", project: orProject, media };
        frame.current?.contentWindow?.postMessage(load, window.location.origin);
        // efeitos próprios do ALXclips: o editor instala os que faltam (sem eles, só os efeitos do projeto ficam sem desenho; nada se perde)
        void loadPlugins(fetchPlugin)
          .then((plugins) => frame.current?.contentWindow?.postMessage({ type: "alx:plugins", plugins }, window.location.origin))
          .catch(() => undefined);
        setStatus("Salvo");
      } else if (m.type === "alx:change") {
        lastChange.current = m.project;
        // mídia excluída da biblioteca sai também da lista do projeto (senão volta sozinha na próxima abertura)
        const orp = m.project as OpenReelProject;
        const items = orp.mediaLibrary?.items ?? [];
        const gone = deletedMedia(libraryIds.current, items, (orp.timeline?.tracks ?? []).flatMap((t) => t.clips ?? []));
        libraryIds.current = new Set(items.map((i) => i.id));
        if (gone.length) {
          base.current = { ...base.current, assets: base.current.assets.filter((a) => !gone.includes(a.id)) };
          assetsDirty.current = true;
        }
        setStatus("Salvando…");
        void save(m.project);
        void importNew(m.project as OpenReelProject);
        // áudio novo (música importada) que passa do fim do vídeo é encurtado: senão o projeto, a barra da prévia e o render duram o áudio todo
        const now = clipIds(m.project as never);
        if (!knownClips.current) knownClips.current = now;
        else {
          const trims = audioTrimsToFit(m.project as never, knownClips.current);
          now.forEach((id) => knownClips.current!.add(id));
          if (trims.length) {
            frame.current?.contentWindow?.postMessage({ type: "alx:trim", trims }, window.location.origin);
            toast("Encurtei o áudio para terminar junto com o vídeo. Dá para esticar de novo na linha do tempo (ou desfazer com Ctrl+Z).");
          }
        }
      } else if (m.type === "alx:error") {
        setStatus(`Erro no editor: ${m.message}`);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [projectId, orProject, media]);

  const dot = status.startsWith("Salvando") ? "bg-warning" : status.startsWith("Salvo") ? "bg-success" : status.startsWith("Carregando") ? "bg-text-3" : "bg-danger";

  // o OpenReel é uma dependência isolada: tema, nome, tradução e captura de arquivos importados são feitos por fora (iframe da mesma origem)
  const stopHooks = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stopHooks.current?.(), []);
  const onEditorLoad = () => {
    stopHooks.current?.();
    const doc = frame.current?.contentDocument;
    if (!doc?.body) return;
    const uxHook = attachUx(doc, () => projectDetails(shown.current, nameNow.current), () => toggleFormat.current?.());
    ux.current = uxHook;
    const stops = [
      attachTheme(doc),
      uxHook.stop,
      capturePicks(
        doc,
        (files) => (picks.current = [...picks.current, ...files].slice(-50)),
        (names) => toast(`Não consegui importar ${names.join(", ")}: o editor não reconhece esse formato. Converta para MP3, WAV, MP4 ou outro formato comum.`),
      ),
    ];
    if (!new URLSearchParams(window.location.search).has("sem-traducao")) stops.push(attachTranslator(doc)); // ?sem-traducao=1 mostra o editor em inglês
    stopHooks.current = () => stops.forEach((stop) => stop());
  };

  nameNow.current = name;
  const getEditorDoc = useCallback(() => frame.current?.contentDocument ?? null, []);

  /** Troca proporção, resolução e fps: grava o formato no projeto e recarrega o editor (ele lê o projeto de novo no formato novo). */
  async function applyFormat(format: Project["format"]) {
    setStatus("Aplicando o formato…");
    await waitSaved(); // a última edição entra antes de trocar
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PUT",
      headers: { "content-type": "application/json", "if-match": String(revision.current) },
      // fora do vertical não há onde pôr a câmera em cima: a camada sai e o vídeo volta inteiro
      body: JSON.stringify({ ...(format.aspect === "9:16" ? base.current : removeCamera(base.current)), format, revision: revision.current }),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setStatus("Salvo");
      toast(res.status === 409 ? "Este corte foi alterado em outra aba. Recarregue a página." : (b.error ?? "Não foi possível trocar o formato."));
      return;
    }
    window.location.reload();
  }

  async function rename() {
    const t = name.trim();
    if (!t) return setName(savedName.current);
    if (t === savedName.current) return;
    const r = await fetch(`/api/projects/${projectId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: t }) });
    if (r.ok) {
      savedName.current = t;
      ux.current?.refresh();
    }
    else {
      setName(savedName.current);
      toast("Não foi possível renomear o projeto.");
    }
  }

  return (
    <div className="grid h-screen grid-rows-[56px_minmax(0,1fr)] overflow-hidden bg-bg">
      <header className="relative z-30 flex items-center gap-3.5 border-b border-line bg-surface px-4">
        <Link href="/app/cortes" className="flex items-center gap-1.5 rounded-[9px] px-[11px] py-[7px] font-semibold text-text-2 hover:bg-surface-3 hover:text-text">← Cortes</Link>
        <input
          value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          maxLength={120} aria-label="Nome do projeto"
          className="w-[250px] rounded-[9px] border border-transparent bg-transparent px-2.5 py-[7px] font-display text-base font-bold outline-none hover:border-surface-4 focus:border-accent focus:bg-bg"
        />
        <div role="status" className="flex items-center gap-[7px] text-[12.5px] text-text-3">
          <span className={`h-[7px] w-[7px] rounded-full ${dot}`} aria-hidden />
          {status}
          {warnings.length > 0 && <span title={warnings.join("\n")}> · {warnings.length} aviso(s)</span>}
        </div>
        <div className="flex-1" />
        {origin && (
          <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 py-[5px] pl-1.5 pr-3.5 text-[12.5px] text-text-2">
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-extrabold text-[#d6d8de]">IA</span>
            {origin.reason} · pontuação <b className="text-text">{origin.score}</b>{origin.channel ? ` · @${origin.channel}` : ""}
          </div>
        )}
        <VersionsMenu projectId={projectId} currentRevision={() => revision.current} />
        <FormatPanel format={project.format} onApply={applyFormat} getDoc={getEditorDoc} toggleRef={toggleFormat} />
        <AiCutter getDoc={() => frame.current?.contentDocument ?? null} toast={toast} />
        <button onClick={() => openTour.current?.()} title="Como usar o editor" aria-label="Como usar o editor" className="flex h-9 w-9 items-center justify-center rounded-full border border-line-2 text-[15px] font-bold text-text-2 hover:bg-surface-3 hover:text-text">?</button>
        <button id="alx-export-btn" onClick={() => exporter.current?.open()} className="rounded-[11px] bg-accent px-5 py-[9px] font-extrabold text-white hover:bg-accent-hover active:translate-y-px">Exportar</button>
      </header>
      {src && <iframe ref={frame} title="Editor de vídeo" src={src} onLoad={onEditorLoad} className="h-full w-full border-0" />}
      <EditorTour getDoc={() => frame.current?.contentDocument ?? null} openRef={openTour} />
      <ExportDialog ref={exporter} projectId={projectId} name={name} getProject={() => base.current} waitSaved={waitSaved} balance={me?.credits ?? null} onSpent={refresh} />
    </div>
  );
}
