import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  analisarTendencia,
  deltaPontos,
  direcao,
  variacaoPercentual,
  LIMIAR_ESTABILIDADE_PP,
} from "./tendencia.ts";

describe("variacaoPercentual", () => {
  test("alta e queda em porcentagem relativa", () => {
    assert.equal(variacaoPercentual(120, 100), 20);
    assert.equal(variacaoPercentual(80, 100), -20);
  });

  test("arredonda para uma casa decimal", () => {
    assert.equal(variacaoPercentual(10, 3), 233.3); // (10 - 3) / 3 * 100 = 233,33...
  });

  test("anterior zero: 'sem base de comparação'", () => {
    assert.equal(variacaoPercentual(5, 0), "sem base de comparação");
    assert.equal(variacaoPercentual(0, 0), "sem base de comparação");
  });

  test("atual zero com anterior positivo dá -100, sem ser tratado como ausente", () => {
    assert.equal(variacaoPercentual(0, 10), -100);
  });

  test("igualdade dá zero e nunca -0", () => {
    const v = variacaoPercentual(99.99, 100); // -0,01% arredonda para zero
    assert.equal(v, 0);
    assert.equal(Object.is(v, -0), false);
  });

  test("nulo, ausente, NaN, infinito e negativo: 'sem dado', sem lançar erro", () => {
    assert.equal(variacaoPercentual(null, 10), "sem dado");
    assert.equal(variacaoPercentual(10, null), "sem dado");
    assert.equal(variacaoPercentual(undefined, 10), "sem dado");
    assert.equal(variacaoPercentual(10, undefined), "sem dado");
    assert.equal(variacaoPercentual(Number.NaN, 10), "sem dado");
    assert.equal(variacaoPercentual(Number.POSITIVE_INFINITY, 10), "sem dado");
    assert.equal(variacaoPercentual(-4, 10), "sem dado");
    assert.equal(variacaoPercentual(10, -4), "sem dado");
  });
});

describe("deltaPontos", () => {
  test("diferença em pontos percentuais", () => {
    assert.equal(deltaPontos(53, 50), 3);
    assert.equal(deltaPontos(47, 50), -3);
  });

  test("corrige o ruído de ponto flutuante (52,1 - 50,1 é 2, não 2,0000000000000036)", () => {
    assert.equal(deltaPontos(52.1, 50.1), 2);
  });

  test("nulo ou negativo devolve null", () => {
    assert.equal(deltaPontos(null, 50), null);
    assert.equal(deltaPontos(50, -1), null);
  });
});

describe("direcao com limiar de ±2 pontos percentuais", () => {
  test("LIMIAR_ESTABILIDADE_PP vale 2", () => {
    assert.equal(LIMIAR_ESTABILIDADE_PP, 2);
  });

  test("acima de +2 pontos: subindo", () => {
    assert.equal(direcao(52.5, 50), "subindo");
    assert.equal(direcao(53, 50), "subindo");
  });

  test("abaixo de -2 pontos: caindo", () => {
    assert.equal(direcao(47.5, 50), "caindo");
    assert.equal(direcao(47, 50), "caindo");
  });

  test("exatamente +2 ou -2 pontos, e tudo entre eles: estável (limites incluídos)", () => {
    assert.equal(direcao(52, 50), "estável");
    assert.equal(direcao(48, 50), "estável");
    assert.equal(direcao(51, 50), "estável");
    assert.equal(direcao(50, 50), "estável");
  });

  test("sem dado: 'sem dado'", () => {
    assert.equal(direcao(null, 50), "sem dado");
    assert.equal(direcao(50, undefined), "sem dado");
    assert.equal(direcao(-1, 50), "sem dado");
  });
});

describe("analisarTendencia", () => {
  test("anterior zero: a variação é 'sem base de comparação', mas a direção ainda vale em pontos", () => {
    const t = analisarTendencia(10, 0);
    assert.equal(t.variacaoPct, "sem base de comparação");
    assert.equal(t.deltaPontos, 10);
    assert.equal(t.direcao, "subindo");
  });

  test("caso normal reúne variação, delta e direção", () => {
    assert.deepEqual(analisarTendencia(60, 50), { variacaoPct: 20, deltaPontos: 10, direcao: "subindo" });
  });

  test("nulo não quebra: tudo vira 'sem dado' ou null", () => {
    assert.deepEqual(analisarTendencia(null, null), {
      variacaoPct: "sem dado",
      deltaPontos: null,
      direcao: "sem dado",
    });
  });

  test("negativo não quebra: também vira 'sem dado'", () => {
    assert.deepEqual(analisarTendencia(-5, 40), {
      variacaoPct: "sem dado",
      deltaPontos: null,
      direcao: "sem dado",
    });
  });
});
