"use client";

import Link from "next/link";
import { useState } from "react";
import { CountrySelect } from "@/components/country-select";
import { Button } from "@/components/ui/button";
import { Turnstile } from "./turnstile";

const INPUT = "w-full rounded-control border border-line-2 bg-bg px-3.5 py-3 outline-none focus:border-accent";

function Field({ label, hint, ...input }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-text-2">{label}</span>
      <input {...input} className={INPUT} />
      {hint && <span className="mt-1 block text-xs text-text-3">{hint}</span>}
    </label>
  );
}

/** Envio comum: mostra o erro do servidor e, se falhar, pede um captcha novo (cada um vale uma vez). */
function useSend(url: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [attempt, setAttempt] = useState(0);
  async function send(body: object): Promise<{ message?: string } | null> {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, captcha }) });
      const data = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
      if (r.ok) return data;
      setError(data.error ?? "Não foi possível concluir. Tente de novo.");
    } catch {
      setError("Sem conexão. Tente de novo.");
    } finally {
      setBusy(false);
    }
    setCaptcha("");
    setAttempt((n) => n + 1);
    return null;
  }
  const widget = (siteKey: string) => (
    <Turnstile key={attempt} siteKey={siteKey} onToken={setCaptcha} onError={() => setError("O captcha não carregou. Recarregue a página ou desligue o bloqueador de anúncios.")} />
  );
  return { busy, error, setError, captcha, send, widget };
}

const Problem = ({ text }: { text: string }) => (text ? <p role="alert" className="text-[14px] text-danger-text">{text}</p> : null);
const enter = () => window.location.assign("/app");

export function LoginForm({ siteKey }: { siteKey: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const f = useSend("/api/auth/entrar");
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => { e.preventDefault(); if (await f.send({ email, password })) enter(); }}>
      <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Senha" type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
      {f.widget(siteKey)}
      <Problem text={f.error} />
      <Button type="submit" variant="primary" size="lg" disabled={f.busy || !f.captcha}>{f.busy ? "Entrando…" : "Entrar"}</Button>
      <div className="flex justify-between text-[13px] font-semibold">
        <Link href="/criar-conta">Criar conta</Link>
        <Link href="/esqueci-senha">Esqueci a senha</Link>
      </div>
      <a href="/api/auth/login" className="border-t border-line pt-4 text-center text-[13px] font-semibold text-text-2 hover:text-text">Entrar com Twitch (para quem já tem conta)</a>
    </form>
  );
}

/** "Criar conta" e "Esqueci a senha": os dois só pedem o e-mail e mandam o link. */
export function LinkForm({ siteKey, intro, submit }: { siteKey: string; intro: string; submit: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const f = useSend("/api/auth/link");
  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status">{sent}</p>
        <p className="text-[13px] text-text-3">O link vale por 1 hora. Se não chegar, olhe a caixa de spam.</p>
        <Link href="/entrar" className="text-[13px] font-semibold">Voltar para entrar</Link>
      </div>
    );
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => { e.preventDefault(); const r = await f.send({ email }); if (r) setSent(r.message ?? ""); }}>
      <p className="text-text-2">{intro}</p>
      <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      {f.widget(siteKey)}
      <Problem text={f.error} />
      <Button type="submit" variant="primary" size="lg" disabled={f.busy || !f.captcha}>{f.busy ? "Enviando…" : submit}</Button>
      <Link href="/entrar" className="text-[13px] font-semibold">Já tenho conta</Link>
    </form>
  );
}

/** Aberta pelo link do e-mail. Conta nova escolhe o nome e aceita os termos; quem já tem só troca a senha. */
export function PasswordForm({ token, email, isNew }: { token: string; email: string; isNew: boolean }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [accept, setAccept] = useState(false);
  const [country, setCountry] = useState("");
  const f = useSend("/api/auth/senha");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (password !== again) return f.setError("As duas senhas estão diferentes.");
    if (await f.send({ token, password, ...(isNew ? { name, accept, country } : {}) })) enter();
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={save}>
      <p className="break-all text-text-2">{email}</p>
      {isNew && <Field label="Como quer ser chamado" autoComplete="nickname" required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />}
      {isNew && (
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-text-2">País (opcional)</span>
          <CountrySelect value={country} onChange={(e) => setCountry(e.target.value)} className={INPUT} />
        </label>
      )}
      <Field label={isNew ? "Senha" : "Nova senha"} hint="Pelo menos 8 caracteres." type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
      <Field label="Repita a senha" type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={again} onChange={(e) => setAgain(e.target.value)} />
      {isNew && (
        <label className="flex items-start gap-2.5 text-[14px] text-text-2">
          <input type="checkbox" required checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 h-4 w-4 flex-none accent-[var(--color-accent)]" />
          <span>
            Li e aceito os <a href="/termos" target="_blank" rel="noopener">termos de uso</a> e a <a href="/privacidade" target="_blank" rel="noopener">política de privacidade</a>.
          </span>
        </label>
      )}
      <Problem text={f.error} />
      <Button type="submit" variant="primary" size="lg" disabled={f.busy}>{f.busy ? "Salvando…" : isNew ? "Criar conta" : "Trocar a senha"}</Button>
    </form>
  );
}
