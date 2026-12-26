import assert from "node:assert/strict";
import { test } from "node:test";
import { fechadoSemChaves } from "./ambiente.ts";

test("em produção, sem chaves, o painel fecha", () => {
  assert.equal(fechadoSemChaves("production"), true);
});

test("em prévia e em desenvolvimento, sem chaves, continua no modo demonstração", () => {
  assert.equal(fechadoSemChaves("preview"), false);
  assert.equal(fechadoSemChaves("development"), false);
  assert.equal(fechadoSemChaves(undefined), false);
});
