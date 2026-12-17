import { test } from "node:test";
import assert from "node:assert/strict";
import { montarRetrato, type EntradaDoRetrato } from "./retrato-cliente.ts";
import type { DiaDesempenho } from "./desempenho.ts";

// Um dia com `n` aparições (todas na busca pelo celular)
const dia = (d: string, n: number): DiaDesempenho => ({
  dia: d,
  maps_pc: 0,
  busca_pc: 0,
  maps_cel: 0,
  busca_cel: n,
  ligacoes: 1,
  cliques_site: 1,
  rotas: 1,
  reservas: 0,
});

// 21 dias: as 7 primeiras (mais antigas) com 100 aparições e as 7 seguintes com 120; o último dia é 2026-12-14
function serie(anterior: number, atual: number): DiaDesempenho[] {
  const dias: DiaDesempenho[] = [];
  for (let i = 0; i < 14; i++) {
    const data = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    dias.push(dia(data, i < 7 ? anterior : atual));
  }
  return dias;
}

const base: EntradaDoRetrato = {
  hoje: "2026-12-17",
  dias: serie(100, 120),
  avaliacoesDias: [
    { recebidas: 4, respondidas: 3 },
    { recebidas: 2, respondidas: 2 },
  ],
  campos: { a: { nivel: "ok" }, b: { nivel: "ok" } },
  nota: { nota: 4.6, total: 20, dia: "2026-12-14" },
  posicaoNota: 1,
  concorrentes: 4,
  decisoes: 3,
  altas: 1,
  avaliacoesRuins: 0,
};

test("retrato soma as avaliações dos 30 dias e calcula pendentes", () => {
  const r = montarRetrato(base);
  assert.deepEqual(r.avaliacoes, { recebidas: 6, respondidas: 5, pendentes: 1 });
});

test("retrato traz a variação das aparições contra os 7 dias anteriores", () => {
  const r = montarRetrato(base);
  assert.equal(r.aparicoes, 840);
  assert.equal(r.variacao?.pct, 20);
  assert.equal(r.variacao?.sentido, "subiu");
});

test("retrato monta o ranking com a própria empresa contando", () => {
  const r = montarRetrato(base);
  assert.deepEqual(r.ranking, { posicao: 1, empresas: 5 });
});

test("retrato sem avaliações lidas não inventa zero", () => {
  const r = montarRetrato({ ...base, avaliacoesDias: [] });
  assert.equal(r.avaliacoes, null);
  assert.equal(r.saude.partes.find((p) => p.chave === "avaliacoes")?.proporcao, null);
});

test("retrato sem dias de desempenho não tem tendência", () => {
  const r = montarRetrato({ ...base, dias: [] });
  assert.equal(r.ate, null);
  assert.equal(r.variacao, null);
  assert.equal(r.saude.partes.find((p) => p.chave === "tendencia")?.proporcao, null);
});

test("retrato com nota de 100 pontos quando tudo está em ordem", () => {
  const r = montarRetrato({ ...base, altas: 0, avaliacoesDias: [{ recebidas: 2, respondidas: 2 }] });
  assert.equal(r.saude.pontos, 100);
  assert.equal(r.saude.faixa, "em_dia");
});
