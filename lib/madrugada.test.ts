import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { resumirMadrugada, formatarIndiceResposta, type RegistroHistorico } from "./madrugada.ts";

const r = (tipo: string, ok: boolean | null, ocorreu_em: string | null = "2026-12-25T02:30:00Z"): RegistroHistorico => ({
  tipo,
  ok,
  ocorreu_em,
});

describe("resumirMadrugada: contagens", () => {
  test("conta respostas publicadas, fotos importadas e falhas", () => {
    const historico = [
      r("resposta", true),
      r("resposta", true),
      r("foto", true),
      r("foto", true),
      r("foto", true),
      r("post", true), // outro tipo: não entra em nenhuma das três contagens
      r("resposta", false), // falha de resposta
      r("foto", false), // falha de foto
    ];
    const s = resumirMadrugada(historico, []);
    assert.equal(s.respostasPublicadas, 2);
    assert.equal(s.fotosImportadas, 3);
    assert.equal(s.falhas, 2);
    assert.equal(s.registrosIndeterminados, 0);
  });

  test("ok nulo é indeterminado: não vira falha nem sucesso", () => {
    const s = resumirMadrugada([r("resposta", null), r("foto", null), r("resposta", true)], []);
    assert.equal(s.respostasPublicadas, 1);
    assert.equal(s.fotosImportadas, 0);
    assert.equal(s.falhas, 0);
    assert.equal(s.registrosIndeterminados, 2);
  });

  test("lista vazia: zeros nas contagens e 'sem dado' no índice", () => {
    const s = resumirMadrugada([], []);
    assert.equal(s.respostasPublicadas, 0);
    assert.equal(s.fotosImportadas, 0);
    assert.equal(s.falhas, 0);
    assert.equal(s.avaliacoesRecebidas, null);
    assert.equal(s.indiceResposta, "sem dado");
  });
});

describe("resumirMadrugada: índice de resposta", () => {
  test("2 respondidas de 3 recebidas dá 66,7 (uma casa decimal)", () => {
    const s = resumirMadrugada([], [{ cliente_id: "a", recebidas: 3, respondidas: 2 }]);
    assert.equal(s.indiceResposta, 66.7);
    assert.equal(s.avaliacoesRecebidas, 3);
    assert.equal(s.avaliacoesRespondidas, 2);
  });

  test("soma os clientes antes de dividir", () => {
    const s = resumirMadrugada([], [
      { cliente_id: "a", recebidas: 10, respondidas: 10 },
      { cliente_id: "b", recebidas: 30, respondidas: 0 },
    ]);
    assert.equal(s.indiceResposta, 25); // 10 de 40
  });

  test("recebidas zero dá 'sem dado', nunca 0%", () => {
    const s = resumirMadrugada([], [{ cliente_id: "a", recebidas: 0, respondidas: 0 }]);
    assert.equal(s.indiceResposta, "sem dado");
    assert.equal(s.avaliacoesRecebidas, 0);
  });

  test("todos os clientes sem dado: 'sem dado' e recebidas nulo, não zero", () => {
    const s = resumirMadrugada([], [
      { cliente_id: "a", recebidas: null, respondidas: null },
      { cliente_id: "b", recebidas: null, respondidas: 4 },
    ]);
    assert.equal(s.indiceResposta, "sem dado");
    assert.equal(s.avaliacoesRecebidas, null);
    assert.equal(s.avaliacoesRespondidas, 0);
    assert.equal(s.clientesSemDado, 2);
  });

  test("cliente com nulo fica fora do índice; não mistura números de clientes diferentes", () => {
    const s = resumirMadrugada([], [
      { cliente_id: "a", recebidas: 4, respondidas: 4 },
      { cliente_id: "b", recebidas: null, respondidas: 9 }, // respondidas não entra sem as recebidas
      { cliente_id: "c", recebidas: 6, respondidas: null },
    ]);
    assert.equal(s.indiceResposta, 100);
    assert.equal(s.avaliacoesRecebidas, 4);
    assert.equal(s.avaliacoesRespondidas, 4);
    assert.equal(s.clientesSemDado, 2);
  });

  test("negativos são tratados como sem dado e não quebram", () => {
    const s = resumirMadrugada([], [
      { cliente_id: "a", recebidas: -3, respondidas: 1 },
      { cliente_id: "b", recebidas: 5, respondidas: -1 },
      { cliente_id: "c", recebidas: Number.NaN, respondidas: 2 },
    ]);
    assert.equal(s.indiceResposta, "sem dado");
    assert.equal(s.clientesSemDado, 3);
  });

  test("100% exato sai como 100", () => {
    const s = resumirMadrugada([], [{ cliente_id: "a", recebidas: 5, respondidas: 5 }]);
    assert.equal(s.indiceResposta, 100);
  });
});

describe("resumirMadrugada: janela da execução", () => {
  const janela = { inicio: "2026-12-25T02:00:00Z", fim: "2026-12-25T05:00:00Z" };

  test("conta só o que cai dentro da janela, com os limites incluídos", () => {
    const s = resumirMadrugada(
      [
        r("resposta", true, "2026-12-25T02:00:00Z"), // limite inicial: entra
        r("foto", true, "2026-12-25T05:00:00Z"), // limite final: entra
        r("resposta", true, "2026-12-25T01:59:59Z"), // antes: fica de fora
        r("foto", true, "2026-12-25T05:00:01Z"), // depois: fica de fora
        r("resposta", true, "isso não é data"), // data inválida: fica de fora
        r("resposta", true, null), // sem data: fica de fora
      ],
      [],
      janela,
    );
    assert.equal(s.respostasPublicadas, 1);
    assert.equal(s.fotosImportadas, 1);
    assert.equal(s.ignoradosPorJanela, 4);
  });

  test("sem janela, registros com data inválida continuam contando", () => {
    const s = resumirMadrugada([r("resposta", true, "isso não é data")], []);
    assert.equal(s.respostasPublicadas, 1);
    assert.equal(s.ignoradosPorJanela, 0);
  });

  test("janela com datas inválidas ou início depois do fim lança RangeError", () => {
    assert.throws(() => resumirMadrugada([], [], { inicio: "ontem", fim: "2026-12-25T05:00:00Z" }), RangeError);
    assert.throws(
      () => resumirMadrugada([], [], { inicio: "2026-12-25T05:00:00Z", fim: "2026-12-25T02:00:00Z" }),
      RangeError,
    );
  });
});

describe("formatarIndiceResposta", () => {
  test("número vira texto com vírgula; 'sem dado' continua 'sem dado'", () => {
    assert.equal(formatarIndiceResposta(66.7), "66,7%");
    assert.equal(formatarIndiceResposta(100), "100,0%");
    assert.equal(formatarIndiceResposta("sem dado"), "sem dado");
  });
});
