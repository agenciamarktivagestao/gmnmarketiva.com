import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contarPorSituacao,
  filtrarPorSituacao,
  filtroDaUrl,
  textoDasAvaliacoes,
  textoDasDecisoes,
  textoDaVariacao,
  ultimaAcaoPorCliente,
} from "./painel-tabela.ts";
import { variacao } from "./desempenho.ts";

test("filtroDaUrl aceita só as situações conhecidas", () => {
  assert.equal(filtroDaUrl("agir"), "agir");
  assert.equal(filtroDaUrl("sem_dados"), "sem_dados");
  assert.equal(filtroDaUrl("qualquer"), "todas");
  assert.equal(filtroDaUrl(undefined), "todas");
  assert.equal(filtroDaUrl(""), "todas");
});

test("contarPorSituacao soma cada faixa e o total", () => {
  const contagem = contarPorSituacao(["agir", "atencao", "atencao", "em_dia", "sem_dados"]);
  assert.deepEqual(contagem, { todas: 5, agir: 1, atencao: 2, em_dia: 1, sem_dados: 1 });
  assert.deepEqual(contarPorSituacao([]), { todas: 0, agir: 0, atencao: 0, em_dia: 0, sem_dados: 0 });
});

test("filtrarPorSituacao mantém a ordem e separa pela faixa", () => {
  const itens = [
    { id: "a", faixa: "agir" as const },
    { id: "b", faixa: "em_dia" as const },
    { id: "c", faixa: "agir" as const },
  ];
  assert.deepEqual(
    filtrarPorSituacao(itens, "agir").map((i) => i.id),
    ["a", "c"],
  );
  assert.equal(filtrarPorSituacao(itens, "todas").length, 3);
  assert.deepEqual(filtrarPorSituacao(itens, "atencao"), []);
});

test("ultimaAcaoPorCliente guarda a ação mais recente de cada cliente e ignora as sem cliente", () => {
  const ultima = ultimaAcaoPorCliente([
    { cliente_id: "x", ocorreu_em: "2026-12-14T10:00:00Z" },
    { cliente_id: "x", ocorreu_em: "2026-12-16T09:00:00Z" },
    { cliente_id: "x", ocorreu_em: "2026-12-15T08:00:00Z" },
    { cliente_id: "y", ocorreu_em: "2026-12-10T10:00:00Z" },
    { cliente_id: null, ocorreu_em: "2026-12-17T10:00:00Z" },
  ]);
  assert.equal(ultima.get("x"), "2026-12-16T09:00:00Z");
  assert.equal(ultima.get("y"), "2026-12-10T10:00:00Z");
  assert.equal(ultima.size, 2);
});

test("textoDaVariacao mostra o percentual com sinal, ou o número quando a base é pequena", () => {
  assert.deepEqual(textoDaVariacao(variacao(130, 100)), { texto: "+30%", tom: "alta" });
  assert.deepEqual(textoDaVariacao(variacao(92, 100)), { texto: "−8%", tom: "queda" });
  assert.deepEqual(textoDaVariacao(variacao(100, 100)), { texto: "Igual", tom: "igual" });
  assert.deepEqual(textoDaVariacao(variacao(5, 2)), { texto: "+3", tom: "alta" });
  assert.deepEqual(textoDaVariacao(null), { texto: "—", tom: "sem" });
});

test("textoDasAvaliacoes separa sem dado, nenhuma nova e as respondidas", () => {
  assert.deepEqual(textoDasAvaliacoes(null), { texto: "Sem dado ainda", pendentes: 0 });
  assert.deepEqual(textoDasAvaliacoes({ recebidas: 0, respondidas: 0, pendentes: 0 }), { texto: "Nenhuma nova", pendentes: 0 });
  assert.deepEqual(textoDasAvaliacoes({ recebidas: 13, respondidas: 11, pendentes: 2 }), {
    texto: "11 de 13 respondidas",
    pendentes: 2,
  });
});

test("textoDasDecisoes fala no singular e destaca as de prioridade alta", () => {
  assert.equal(textoDasDecisoes(0, 0), "Nada espera você");
  assert.equal(textoDasDecisoes(1, 0), "1 decisão");
  assert.equal(textoDasDecisoes(1, 1), "1 decisão, 1 de prioridade alta");
  assert.equal(textoDasDecisoes(3, 1), "3 decisões, 1 de prioridade alta");
});
