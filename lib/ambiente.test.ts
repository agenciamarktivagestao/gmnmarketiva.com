import assert from "node:assert/strict";
import { test } from "node:test";
import { fechadoSemChaves } from "./ambiente.ts";

test("em produção, sem chaves, o painel fecha", () => {
  assert.equal(fechadoSemChaves("production"), true);
});

test("em prévia, sem chaves, o painel também fecha (a prévia tem dados de clientes)", () => {
  assert.equal(fechadoSemChaves("preview"), true);
});

test("em desenvolvimento local, sem chaves, continua no modo demonstração", () => {
  assert.equal(fechadoSemChaves("development"), false);
  assert.equal(fechadoSemChaves(undefined), false);
});
