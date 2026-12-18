import { test } from "node:test";
import assert from "node:assert/strict";
import { categoriasDoCartao, ehCelular, otimizacaoDoPerfil, principalDiferente, selosDoPerfil } from "./cartao-conta.ts";
import type { DadosPerfil } from "./perfil.ts";

// Só os campos que estes testes leem; o resto do perfil não entra nas contas
const perfil = (parcial: Partial<DadosPerfil>): DadosPerfil => ({ site: null, telefone: null, links: {}, categorias_extras: [], ...parcial }) as unknown as DadosPerfil;

test("ehCelular reconhece celular brasileiro, com ou sem o 55", () => {
  assert.equal(ehCelular("(43) 99999-0000"), true);
  assert.equal(ehCelular("+55 43 99999-0000"), true);
  assert.equal(ehCelular("(43) 3333-4444"), false);
  assert.equal(ehCelular("43999990000x"), true);
  assert.equal(ehCelular(null), false);
});

test("selosDoPerfil mostra site quando há um e WhatsApp pelo link ou pelo celular", () => {
  assert.deepEqual(selosDoPerfil(null), []);
  assert.deepEqual(selosDoPerfil(perfil({ site: "https://exemplo.com.br" })), ["site"]);
  assert.deepEqual(selosDoPerfil(perfil({ links: { whatsapp: "https://wa.me/5543999990000" } })), ["whatsapp"]);
  assert.deepEqual(selosDoPerfil(perfil({ telefone: "(43) 99999-0000" })), ["whatsapp"]);
  assert.deepEqual(selosDoPerfil(perfil({ site: "https://exemplo.com.br", telefone: "(43) 3333-4444" })), ["site"]);
  assert.deepEqual(selosDoPerfil(perfil({ site: "https://exemplo.com.br", telefone: "(43) 99999-0000" })), ["site", "whatsapp"]);
});

test("otimizacaoDoPerfil diz se falta algum campo e quantos", () => {
  assert.equal(otimizacaoDoPerfil(null), null);
  assert.equal(otimizacaoDoPerfil({}), null);
  assert.deepEqual(otimizacaoDoPerfil({ a: { nivel: "ok" }, b: { nivel: "ok" } }), { otimizado: true, pendentes: 0, texto: "Otimizado" });
  assert.deepEqual(otimizacaoDoPerfil({ a: { nivel: "ok" }, b: { nivel: "rever" } }), {
    otimizado: false,
    pendentes: 1,
    texto: "Falta 1 ponto para otimizar",
  });
  assert.equal(otimizacaoDoPerfil({ a: { nivel: "falta" }, b: { nivel: "rever" }, c: { nivel: "ok" } })?.texto, "Faltam 2 pontos para otimizar");
});

test("categoriasDoCartao mostra até três secundárias e conta o resto", () => {
  assert.deepEqual(categoriasDoCartao(null), { visiveis: [], restantes: 0 });
  assert.deepEqual(categoriasDoCartao(perfil({ categorias_extras: ["A", "B"] })), { visiveis: ["A", "B"], restantes: 0 });
  assert.deepEqual(categoriasDoCartao(perfil({ categorias_extras: ["A", "B", "C", "D", "E"] })), { visiveis: ["A", "B", "C"], restantes: 2 });
});

test("principalDiferente esconde a categoria principal quando repete o nicho", () => {
  assert.equal(principalDiferente("Dentista", "Dentista"), null);
  assert.equal(principalDiferente("Ótica", "otica"), null);
  assert.equal(principalDiferente("Dentista", "  Dentista  "), null);
  assert.equal(principalDiferente("Dentista", "Clínica odontológica"), "Clínica odontológica");
  assert.equal(principalDiferente(null, "Concreteira"), "Concreteira");
  assert.equal(principalDiferente("Dentista", null), null);
  assert.equal(principalDiferente("Dentista", "   "), null);
});
