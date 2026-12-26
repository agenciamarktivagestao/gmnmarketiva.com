import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  alertasAbertos,
  comentarioNegativo,
  DIAS_PARA_DESTACAR,
  NOTA_RUIM_ATE,
  PALAVRAS_NEGATIVAS,
  type AvaliacaoEntrada,
} from "./alertas-regra.ts";

const AGORA = "2026-12-26T12:00:00Z";

// Avaliação aberta, de nota 2, com comentário vazio e detectada no próprio dia
const av = (over: Partial<AvaliacaoEntrada> & { id: string }): AvaliacaoEntrada => ({
  avaliador: "Ana Souza",
  estrelas: 2,
  texto: null,
  detectada_em: "2026-12-26T08:00:00Z",
  situacao: "nova",
  ...over,
});

describe("regra de avaliação ruim", () => {
  test("nota 1, 2 e 3 sem comentário: alerta com motivo 'nota'", () => {
    const res = alertasAbertos([av({ id: "a", estrelas: 1 }), av({ id: "b", estrelas: 2 }), av({ id: "c", estrelas: 3 })], AGORA);
    assert.deepEqual(
      res.alertas.map((a) => [a.id, a.motivo]),
      [
        ["a", "nota"],
        ["b", "nota"],
        ["c", "nota"],
      ],
    );
  });

  test("nota 3 com comentário positivo continua sendo só 'nota'", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: NOTA_RUIM_ATE, texto: "Gostei do preço" })], AGORA).alertas;
    assert.equal(a.motivo, "nota");
  });

  test("nota 4 ou 5 sem comentário negativo: não é alerta", () => {
    const res = alertasAbertos(
      [av({ id: "a", estrelas: 4, texto: "Ótimo atendimento, recomendo" }), av({ id: "b", estrelas: 5, texto: null })],
      AGORA,
    );
    assert.equal(res.alertas.length, 0);
  });

  test("nota 4 ou 5 com comentário negativo: motivo 'comentario'", () => {
    const res = alertasAbertos(
      [av({ id: "a", estrelas: 4, texto: "O atendimento foi péssimo" }), av({ id: "b", estrelas: 5, texto: "Pior experiência" })],
      AGORA,
    );
    assert.deepEqual(
      res.alertas.map((a) => [a.id, a.motivo]),
      [
        ["a", "comentario"],
        ["b", "comentario"],
      ],
    );
  });

  test("nota baixa com comentário negativo: motivo 'nota_e_comentario'", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 2, texto: "Péssimo" })], AGORA).alertas;
    assert.equal(a.motivo, "nota_e_comentario");
  });

  test("alerta tratado não entra, mesmo sendo avaliação ruim", () => {
    const res = alertasAbertos([av({ id: "a", estrelas: 1, situacao: "tratada" })], AGORA);
    assert.equal(res.alertas.length, 0);
  });
});

describe("comentarioNegativo: palavras de corte", () => {
  test("pega as palavras da lista, sem diferença de maiúsculas e de acentos", () => {
    assert.equal(comentarioNegativo("RUIM demais"), true);
    assert.equal(comentarioNegativo("Péssimo atendimento"), true);
    assert.equal(comentarioNegativo("pessimo atendimento"), true);
    assert.equal(comentarioNegativo("Horrível"), true);
    assert.equal(comentarioNegativo("Fiquei decepcionado"), true);
    assert.equal(comentarioNegativo("Reclamação não resolvida"), true);
    assert.equal(comentarioNegativo("Cuidado, é golpe"), true);
  });

  test("pega o início da palavra: 'pior' acha 'piorou'", () => {
    assert.equal(comentarioNegativo("O serviço piorou"), true);
  });

  test("não pega palavra que só termina igual: 'ruim' não acha 'superruim'", () => {
    assert.equal(comentarioNegativo("Algo superruim aconteceu"), false);
  });

  test("expressões de duas palavras: 'nunca mais' e 'não recomendo'", () => {
    assert.equal(comentarioNegativo("Nunca Mais volto aqui"), true);
    assert.equal(comentarioNegativo("Não recomendo a ninguém"), true);
    assert.equal(comentarioNegativo("Nunca mais e nunca"), true);
  });

  test("comentário positivo não dispara", () => {
    assert.equal(comentarioNegativo("Ótimo, excelente atendimento e preço justo"), false);
  });

  test("nulo, indefinido, vazio ou só espaços: sem comentário, então falso", () => {
    assert.equal(comentarioNegativo(null), false);
    assert.equal(comentarioNegativo(undefined), false);
    assert.equal(comentarioNegativo(""), false);
    assert.equal(comentarioNegativo("   \n\t "), false);
  });

  test("a lista é explícita e exportada", () => {
    assert.ok(PALAVRAS_NEGATIVAS.length > 0);
    assert.ok(PALAVRAS_NEGATIVAS.includes("ruim"));
  });

  test("limitação conhecida: não trata negação, então 'não é ruim' conta como negativo", () => {
    assert.equal(comentarioNegativo("não é ruim"), true);
  });
});

describe("nota nula, comentário vazio e data inválida", () => {
  test("nota nula não entra na lista e é contada em semNotaValida, mesmo com comentário negativo", () => {
    const res = alertasAbertos([av({ id: "a", estrelas: null, texto: "Péssimo" })], AGORA);
    assert.equal(res.alertas.length, 0);
    assert.equal(res.semNotaValida, 1);
  });

  test("nota fora de 1 a 5 ou não inteira também fica de fora", () => {
    const res = alertasAbertos(
      [av({ id: "a", estrelas: 0 }), av({ id: "b", estrelas: 6 }), av({ id: "c", estrelas: 2.5 })],
      AGORA,
    );
    assert.equal(res.alertas.length, 0);
    assert.equal(res.semNotaValida, 3);
  });

  test("comentário vazio não dispara a regra do comentário: nota 5 fica de fora, nota 3 entra", () => {
    const res = alertasAbertos(
      [av({ id: "a", estrelas: 5, texto: "" }), av({ id: "b", estrelas: 4, texto: "   " }), av({ id: "c", estrelas: 3, texto: "" })],
      AGORA,
    );
    assert.deepEqual(res.alertas.map((a) => [a.id, a.motivo]), [["c", "nota"]]);
  });

  test("data inválida: entra, mas com dataValida false, diasAberto null e sem destaque", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 1, detectada_em: "ontem de manhã" })], AGORA).alertas;
    assert.equal(a.dataValida, false);
    assert.equal(a.diasAberto, null);
    assert.equal(a.destacado, false);
  });

  test("data ausente (null) é tratada como inválida", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 1, detectada_em: null })], AGORA).alertas;
    assert.equal(a.dataValida, false);
    assert.equal(a.diasAberto, null);
  });

  test("data no futuro é tratada como inválida", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 1, detectada_em: "2026-12-27T00:00:00Z" })], AGORA).alertas;
    assert.equal(a.dataValida, false);
  });

  test("'agora' inválido lança RangeError, porque sem ele os dias não se calculam", () => {
    assert.throws(() => alertasAbertos([av({ id: "a", estrelas: 1 })], "não é data"), RangeError);
  });
});

describe("destaque de alerta aberto há mais de 3 dias", () => {
  test("DIAS_PARA_DESTACAR vale 3", () => {
    assert.equal(DIAS_PARA_DESTACAR, 3);
  });

  test("3 dias e 1 minuto: destacado", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 1, detectada_em: "2026-12-23T11:59:00Z" })], AGORA).alertas;
    assert.equal(a.diasAberto, 3);
    assert.equal(a.destacado, true);
  });

  test("exatamente 3 dias: não destacado, porque o limite é 'mais de 3'", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 1, detectada_em: "2026-12-23T12:00:00Z" })], AGORA).alertas;
    assert.equal(a.diasAberto, 3);
    assert.equal(a.destacado, false);
  });

  test("2 dias e 23 horas: não destacado", () => {
    const [a] = alertasAbertos([av({ id: "a", estrelas: 1, detectada_em: "2026-12-23T13:00:00Z" })], AGORA).alertas;
    assert.equal(a.diasAberto, 2);
    assert.equal(a.destacado, false);
  });
});

describe("ordenação: nota mais baixa, depois o mais antigo", () => {
  test("ordena por nota, depois por data (mais antiga primeiro), com data inválida no fim da nota", () => {
    const res = alertasAbertos(
      [
        av({ id: "A", estrelas: 3, detectada_em: "2026-12-20T10:00:00Z" }),
        av({ id: "B", estrelas: 1, detectada_em: "2026-12-25T10:00:00Z" }),
        av({ id: "C", estrelas: 1, detectada_em: "2026-12-20T10:00:00Z" }),
        av({ id: "D", estrelas: 2, detectada_em: "não é data" }),
        av({ id: "E", estrelas: 2, detectada_em: "2026-12-24T10:00:00Z" }),
        av({ id: "F", estrelas: 1, detectada_em: null }),
      ],
      AGORA,
    );
    assert.deepEqual(
      res.alertas.map((a) => a.id),
      ["C", "B", "F", "E", "D", "A"],
    );
  });

  test("empate de nota e data: desempata pelo id, para a ordem ser sempre a mesma", () => {
    const mesmo = "2026-12-20T10:00:00Z";
    const res = alertasAbertos(
      [av({ id: "z", estrelas: 1, detectada_em: mesmo }), av({ id: "m", estrelas: 1, detectada_em: mesmo })],
      AGORA,
    );
    assert.deepEqual(res.alertas.map((a) => a.id), ["m", "z"]);
  });

  test("a lista de entrada não é alterada", () => {
    const entrada = [av({ id: "A", estrelas: 3 }), av({ id: "B", estrelas: 1 })];
    alertasAbertos(entrada, AGORA);
    assert.deepEqual(entrada.map((a) => a.id), ["A", "B"]);
  });
});
