import assert from "node:assert/strict";
import { test } from "node:test";
import { decidirPublicacao, podePublicar } from "./acesso.ts";

test("editor e administrador podem publicar", () => {
  assert.equal(podePublicar("editor"), true);
  assert.equal(podePublicar("admin"), true);
});

test("leitura, quem não está na equipe e papel desconhecido não podem publicar", () => {
  assert.equal(podePublicar("leitura"), false);
  assert.equal(podePublicar(null), false);
  assert.equal(podePublicar(undefined), false);
  assert.equal(podePublicar(""), false);
  assert.equal(podePublicar("dono"), false);
});

test("a comparação é exata: maiúsculas não liberam o envio", () => {
  assert.equal(podePublicar("Editor"), false);
  assert.equal(podePublicar("ADMIN"), false);
});

test("decisão: editor e administrador seguem sem erro", () => {
  assert.deepEqual(decidirPublicacao("editor"), { ok: true });
  assert.deepEqual(decidirPublicacao("admin"), { ok: true });
});

test("decisão: leitura recebe mensagem própria em português", () => {
  const d = decidirPublicacao("leitura");
  assert.equal(d.ok, false);
  if (!d.ok) assert.match(d.erro, /só de leitura/);
});

test("decisão: quem não está na equipe recebe a mensagem de falta de acesso", () => {
  for (const papel of [null, undefined, "dono"]) {
    const d = decidirPublicacao(papel);
    assert.equal(d.ok, false);
    if (!d.ok) assert.match(d.erro, /administrador para liberar/);
  }
});
