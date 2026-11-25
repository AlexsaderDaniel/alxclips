import { describe, expect, it } from "vitest";
import { canonicalJson, editorSrc, mediaUrls, trustedEditorMessage } from "../lib/editor-bridge";

const frame = {};
const ok = { origin: "http://localhost:3000", source: frame };

describe("ponte do editor", () => {
  it("aceita ready/change/error do iframe certo", () => {
    expect(trustedEditorMessage({ ...ok, data: { type: "alx:ready" } }, { origin: ok.origin, frame })).toEqual({ type: "alx:ready" });
    expect(trustedEditorMessage({ ...ok, data: { type: "alx:change", project: { a: 1 } } }, { origin: ok.origin, frame })?.type).toBe("alx:change");
  });

  it("ignora origem diferente", () => {
    expect(trustedEditorMessage({ origin: "https://evil.com", source: frame, data: { type: "alx:change", project: {} } }, { origin: ok.origin, frame })).toBeNull();
  });

  it("ignora mensagem que não veio do iframe do editor", () => {
    expect(trustedEditorMessage({ origin: ok.origin, source: {}, data: { type: "alx:change", project: {} } }, { origin: ok.origin, frame })).toBeNull();
  });

  it("ignora tipos desconhecidos e dados que não são objeto", () => {
    expect(trustedEditorMessage({ ...ok, data: { type: "qualquer" } }, { origin: ok.origin, frame })).toBeNull();
    expect(trustedEditorMessage({ ...ok, data: "texto" }, { origin: ok.origin, frame })).toBeNull();
    expect(trustedEditorMessage({ ...ok, data: null }, { origin: ok.origin, frame })).toBeNull();
  });

  it("monta as URLs de mídia e do iframe", () => {
    // a prévia do editor pede a cópia leve (proxy); o servidor cai no original quando ela não existe
    expect(mediaUrls(["a", "b"])).toEqual({ a: "/api/assets/a/file?proxy=1", b: "/api/assets/b/file?proxy=1" });
    expect(editorSrc("http://localhost:3000")).toBe("/editor/index.html?host=http%3A%2F%2Flocalhost%3A3000#/editor");
  });
});

describe("canonicalJson", () => {
  it("ignora a ordem das chaves, em qualquer profundidade, mas nao a ordem de listas", () => {
    expect(canonicalJson({ a: 1, b: { c: 2, d: 3 }, l: [1, 2] })).toBe(canonicalJson({ b: { d: 3, c: 2 }, l: [1, 2], a: 1 }));
    expect(canonicalJson({ l: [1, 2] })).not.toBe(canonicalJson({ l: [2, 1] }));
  });
});
