"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useMe } from "@/components/app-shell";
import { CountrySelect } from "@/components/country-select";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Flag } from "@/components/ui/flag";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

type Tab = "perfil" | "configuracoes";
const TABS: [Tab, string, string][] = [["perfil", "Perfil", "/app/conta"], ["configuracoes", "Configurações", "/app/conta?aba=configuracoes"]];

/** Recorta o centro em quadrado e reduz para 256 px antes de enviar. */
async function square(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("sem imagem"))), "image/webp", 0.9));
}

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[18px] border border-line bg-surface px-6 py-5">
      <h2 className="font-display text-[17px] font-bold">{title}</h2>
      {hint && <p className="mt-1 text-[13px] text-text-3">{hint}</p>}
      <div className="mt-3.5 flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

export function ContaPanel({ tab, email }: { tab: Tab; email: string | null }) {
  const { me, refresh } = useMe();
  const say = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null); // null = ainda não mexeu: mostra o atual
  const [busy, setBusy] = useState(false);

  async function send(url: string, init: RequestInit, done: string): Promise<boolean> {
    setBusy(true);
    try {
      const r = await fetch(url, init);
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      say(r.ok ? done : (body.error ?? "Não foi possível concluir. Tente de novo."));
      if (r.ok) refresh();
      return r.ok;
    } catch {
      say("Sem conexão. Tente de novo.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  const asJson = (method: string, body: object): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  async function upload(file: File | undefined) {
    if (!file) return;
    const blob = await square(file).catch(() => null);
    if (!blob) return say("Não consegui abrir essa imagem. Use JPG, PNG ou WEBP.");
    await send("/api/account/avatar", { method: "POST", headers: { "content-type": blob.type }, body: blob }, "Foto atualizada.");
  }

  async function leaveAll() {
    if (!window.confirm("Sair de todos os aparelhos? Você também sai deste e precisa entrar de novo.")) return;
    if (await send("/api/account/logout-all", { method: "POST" }, "Saindo…")) window.location.assign("/");
  }

  return (
    <div className="mx-auto max-w-[760px] px-10 pt-11">
      <nav className="mb-6 flex gap-1.5" aria-label="Minha conta">
        {TABS.map(([id, label, href]) => (
          <Link key={id} href={href} aria-current={tab === id ? "page" : undefined}
            className={cn("rounded-[10px] px-4 py-2 text-sm font-bold hover:text-text", tab === id ? "bg-accent/15 text-accent-soft" : "text-text-2 hover:bg-surface-3")}>{label}</Link>
        ))}
      </nav>

      {tab === "perfil" ? (
        <div className="flex flex-col gap-4">
          <Block title="Foto de perfil" hint="JPG, PNG ou WEBP. No site ela aparece só para você.">
            <Avatar name={me?.login} url={me?.avatar} className="mr-2 h-24 w-24 text-3xl" />
            <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => (void upload(e.target.files?.[0]), (e.target.value = ""))} />
            <Button size="sm" disabled={busy} onClick={() => picker.current?.click()}>Enviar foto</Button>
            {me?.twitch && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void send("/api/account/avatar", asJson("POST", { source: "twitch" }), "Foto da Twitch aplicada.")}>Usar a da Twitch</Button>}
            {me?.avatar && <Button size="sm" variant="outline" disabled={busy} onClick={() => void send("/api/account/avatar", { method: "DELETE" }, "Foto removida.")}>Remover</Button>}
          </Block>
          <Block title="Nome" hint="É o nome que aparece no site, de 2 a 40 letras.">
            <form className="flex flex-1 flex-wrap items-center gap-3"
              onSubmit={async (e) => { e.preventDefault(); if (await send("/api/account/profile", asJson("PATCH", { name: name ?? me?.login ?? "" }), "Nome salvo.")) setName(null); }}>
              <input aria-label="Nome" value={name ?? me?.login ?? ""} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={40} required
                className="min-w-[240px] flex-1 rounded-[10px] border border-line-2 bg-bg px-3.5 py-2.5 outline-none focus:border-accent" />
              <Button type="submit" size="sm" disabled={busy || name === null}>Salvar</Button>
            </form>
          </Block>
          <Block title="País" hint="Opcional. Serve para sabermos de onde são as pessoas que usam o site.">
            {me?.country && <Flag code={me.country} className="text-2xl" />}
            <CountrySelect aria-label="País" value={me?.country ?? ""} disabled={busy || !me}
              onChange={(e) => void send("/api/account/profile", asJson("PATCH", { country: e.target.value }), "País salvo.")}
              className="min-w-[240px] flex-1 cursor-pointer rounded-[10px] border border-line-2 bg-bg px-3.5 py-2.5 outline-none focus:border-accent" />
          </Block>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Block title="E-mail"><span className="text-text-2">{email ?? "Sua conta entra pela Twitch, sem e-mail."}</span></Block>
          {email && (
            <Block title="Senha" hint="Enviamos um link para o seu e-mail. Ele vale por 1 hora.">
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void send("/api/account/password-link", asJson("POST", {}), "Link enviado. Confira o seu e-mail.")}>Enviar link para trocar a senha</Button>
            </Block>
          )}
          <Block title="Twitch">
            {me?.twitch ? <span className="text-text-2">Conectada: <b className="text-text">{me.twitch}</b></span>
              : <a href="/api/auth/conectar-twitch" className="rounded-control bg-accent px-5 py-2.5 font-bold text-white hover:bg-accent-hover hover:text-white">Conectar Twitch</a>}
          </Block>
          <Block title="Aparelhos" hint="Use se esqueceu a conta aberta em outro computador ou celular.">
            <Button size="sm" variant="danger" disabled={busy} onClick={() => void leaveAll()}>Sair de todos os aparelhos</Button>
          </Block>
        </div>
      )}
    </div>
  );
}
