import { describe, expect, it } from "vitest";
import { buildReport, sanitize } from "../lib/relatorio";

const ENV = { SESSION_SECRET: "segredo-da-sessao-123", DATABASE_URL: "postgres://postgres:senha@localhost:5433/alx", ALERT_EMAIL: "dono@exemplo.com", PATH: "/usr/bin" };

describe("limpeza do relatório", () => {
  const dirty = [
    "14:05:03 [monitor 1c2d] gravador: ffmpeg saiu com código 1 em /usr/bin",
    "erro ao enviar para ana.silva+x@exemplo.com.br de 203.0.113.45 e 2804:14c:65:4a::1f",
    "Authorization: Bearer APP_USR-1234567890123456-abcdef0123456789",
    "falhou com segredo-da-sessao-123 em postgres://postgres:senha@localhost:5433/alx",
    "No playable streams found on this URL: https://twitch.tv/fulano_ao_vivo (canal @outro_canal)",
    "assinatura 0f8b6c2e-1234-4abc-9def-0123456789ab: erro",
    "GET https://alxclips.online/alxclips/a/b.mp4?X-Amz-Signature=deadbeef01&X-Amz-Expires=60",
    "password=hunter2 token: abc123def",
  ].join("\n");
  const clean = sanitize(dirty, ENV);

  it("tira chaves, senhas, e-mails, endereços, canais, identificadores e links assinados", () => {
    for (const secret of ["ana.silva", "203.0.113.45", "2804:14c", "APP_USR-1234567890", "segredo-da-sessao", "postgres:senha", "fulano_ao_vivo", "outro_canal", "0f8b6c2e", "deadbeef01", "hunter2", "abc123def"]) {
      expect(clean, secret).not.toContain(secret);
    }
  });

  it("mantém o que serve para entender o problema", () => {
    for (const useful of ["14:05:03 [monitor 1c2d] gravador: ffmpeg saiu com código 1 em /usr/bin", "No playable streams found", "https://alxclips.online/alxclips/a/b.mp4", "assinatura <id>: erro"]) {
      expect(clean).toContain(useful);
    }
  });
});

describe("relatório", () => {
  it("junta o que parou, as checagens, a máquina e os registros já limpos", () => {
    const text = buildReport({
      now: new Date("2026-11-30T11:15:00Z"),
      open: [{ label: "Gravador das lives", detail: "Desligado.", bad: 2, good: 0, open: true, told: false, since: "2026-11-30T11:10:00Z" }],
      checks: [{ id: "worker", label: "Gravador das lives", state: "down", detail: "Desligado." }],
      machine: "carga 0.5",
      logs: "falha com outro@exemplo.com e dono@exemplo.com",
      env: ENV,
    });
    for (const t of ["# Relatório do vigia", "Gravador das lives", "parado", "carga 0.5", "falha com <email> e <segredo>"]) expect(text).toContain(t);
    expect(text).not.toContain("dono@exemplo.com");
  });
});
