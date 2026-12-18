import { test } from "node:test";
import assert from "node:assert/strict";
import { contarPorSituacao, filtrarPorSituacao, filtroDaUrl, textoDasDecisoes } from "./painel-contas.ts";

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

test("textoDasDecisoes fala no singular e destaca as de prioridade alta", () => {
  assert.equal(textoDasDecisoes(0, 0), "Nada espera você");
  assert.equal(textoDasDecisoes(1, 0), "1 decisão");
  assert.equal(textoDasDecisoes(1, 1), "1 decisão, 1 de prioridade alta");
  assert.equal(textoDasDecisoes(3, 1), "3 decisões, 1 de prioridade alta");
});
