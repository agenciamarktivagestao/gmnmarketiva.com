import { test } from "node:test";
import assert from "node:assert/strict";
import { pontosDoGrafico, serieDeAparicoes } from "./grafico-aparicoes.ts";
import type { DiaDesempenho } from "./desempenho.ts";

const dia = (d: string, maps_pc: number): DiaDesempenho => ({
  dia: d,
  maps_pc,
  busca_pc: 1,
  maps_cel: 2,
  busca_cel: 3,
  ligacoes: 0,
  cliques_site: 0,
  rotas: 0,
  reservas: 0,
});

test("serieDeAparicoes soma os quatro canais e põe null onde não há dia", () => {
  const dias = [dia("2026-12-10", 10), dia("2026-12-12", 20)];
  assert.deepEqual(serieDeAparicoes(dias, "2026-12-12", 4), [null, 16, null, 26]);
});

test("pontosDoGrafico escala a partir de zero e pula dias sem dado", () => {
  const { linha, area } = pontosDoGrafico([0, null, 10], 200, 100);
  assert.equal(linha, "0.0,100.0 200.0,0.0");
  assert.equal(area, "0.0,100.0 200.0,0.0 200.0,100 0.0,100");
});

test("pontosDoGrafico sem nenhum dado devolve vazio", () => {
  assert.deepEqual(pontosDoGrafico([null, null], 200, 100), { linha: "", area: "" });
});
