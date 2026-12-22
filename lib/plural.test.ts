import assert from "node:assert/strict";
import { test } from "node:test";
import { plural } from "./plural.ts";

test("singular quando há exatamente um item", () => {
  assert.equal(plural(1, "decisão espera", "decisões esperam"), "1 decisão espera");
  assert.equal(plural(1, "perfil", "perfis"), "1 perfil");
});

test("plural quando há zero ou mais de um item", () => {
  assert.equal(plural(0, "perfil", "perfis"), "0 perfis");
  assert.equal(plural(2, "perfil", "perfis"), "2 perfis");
  assert.equal(plural(41, "decisão", "decisões"), "41 decisões");
});

test("o formatador do número é aplicado sem mudar o plural", () => {
  const milhar = (n: number) => n.toLocaleString("pt-BR");
  assert.equal(plural(1500, "ação", "ações", milhar), "1.500 ações");
  assert.equal(plural(1, "ação", "ações", milhar), "1 ação");
});
