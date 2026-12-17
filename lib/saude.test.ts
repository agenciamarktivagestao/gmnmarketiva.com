import { test } from "node:test";
import assert from "node:assert/strict";
import { contarCampos, faixaDosPontos, pontuarConta, totaisDasAvaliacoes, type EntradaSaude } from "./saude.ts";

const completa: EntradaSaude = {
  campos: { ok: 10, rever: 0, falta: 0 },
  avaliacoes: { recebidas: 10, respondidas: 10 },
  ranking: { posicao: 1, empresas: 5 },
  tendenciaPct: 20,
  pendencias: { altas: 0, avaliacoesRuins: 0 },
};

test("conta perfeita chega a 100 e fica em dia", () => {
  const s = pontuarConta(completa);
  assert.equal(s.pontos, 100);
  assert.equal(s.faixa, "em_dia");
  assert.equal(s.usadas, 5);
});

test("sem nenhum dado não há nota", () => {
  const s = pontuarConta({
    campos: null,
    avaliacoes: null,
    ranking: null,
    tendenciaPct: null,
    pendencias: { altas: 0, avaliacoesRuins: 0 },
  });
  assert.equal(s.pontos, null);
  assert.equal(s.faixa, "sem_dados");
  assert.equal(s.usadas, 1);
});

test("duas partes são o mínimo para dar nota", () => {
  const s = pontuarConta({
    campos: { ok: 4, rever: 0, falta: 0 },
    avaliacoes: null,
    ranking: null,
    tendenciaPct: null,
    pendencias: { altas: 0, avaliacoesRuins: 0 },
  });
  // Perfil 100% (peso 30) e pendências sem problema (peso 10): 100
  assert.equal(s.usadas, 2);
  assert.equal(s.pontos, 100);
});

test("campo a rever vale meio ponto", () => {
  const s = pontuarConta({ ...completa, campos: { ok: 0, rever: 4, falta: 0 } });
  const perfil = s.partes.find((p) => p.chave === "perfil");
  assert.equal(perfil?.proporcao, 0.5);
});

test("campo faltando conta no detalhe", () => {
  const s = pontuarConta({ ...completa, campos: { ok: 3, rever: 0, falta: 1 } });
  assert.match(s.partes[0].detalhe, /3 de 4 campos em ordem, 1 faltando/);
});

test("avaliações sem resposta puxam a nota para baixo", () => {
  const s = pontuarConta({ ...completa, avaliacoes: { recebidas: 10, respondidas: 5 } });
  // Perfil 30 + avaliações 25 x 0,5 + ranking 20 + tendência 15 + pendências 10 = 87,5, que arredonda para 88
  assert.equal(s.pontos, 88);
});

test("tendência: +20% vale tudo, -20% não vale nada", () => {
  const sobe = pontuarConta({ ...completa, tendenciaPct: 20 }).partes.find((p) => p.chave === "tendencia");
  const cai = pontuarConta({ ...completa, tendenciaPct: -20 }).partes.find((p) => p.chave === "tendencia");
  assert.equal(sobe?.proporcao, 1);
  assert.equal(cai?.proporcao, 0);
});

test("pedir decisão reduz a parte de decisões paradas", () => {
  const s = pontuarConta({ ...completa, pendencias: { altas: 2, avaliacoesRuins: 1 } });
  const parte = s.partes.find((p) => p.chave === "pendencias");
  assert.equal(parte?.proporcao, 0.25);
  assert.match(parte?.detalhe ?? "", /2 de prioridade alta, 1 avaliação/);
});

test("ranking: último lugar não ganha nada, primeiro ganha tudo", () => {
  const primeiro = pontuarConta({ ...completa, ranking: { posicao: 1, empresas: 4 } }).partes.find((p) => p.chave === "ranking");
  const ultimo = pontuarConta({ ...completa, ranking: { posicao: 4, empresas: 4 } }).partes.find((p) => p.chave === "ranking");
  assert.equal(primeiro?.proporcao, 1);
  assert.equal(ultimo?.proporcao, 0);
});

test("ranking sozinho (só a própria empresa) não conta", () => {
  const s = pontuarConta({ ...completa, ranking: { posicao: 1, empresas: 1 } });
  assert.equal(s.partes.find((p) => p.chave === "ranking")?.proporcao, null);
});

test("faixas: 80 em dia, 60 atenção, abaixo disso precisa de você", () => {
  assert.equal(faixaDosPontos(80), "em_dia");
  assert.equal(faixaDosPontos(79), "atencao");
  assert.equal(faixaDosPontos(60), "atencao");
  assert.equal(faixaDosPontos(59), "agir");
  assert.equal(faixaDosPontos(null), "sem_dados");
});

test("contarCampos lê os níveis do diagnóstico", () => {
  const c = contarCampos({
    a: { nivel: "ok" },
    b: { nivel: "rever" },
    c: { nivel: "falta" },
    d: { nivel: "ok" },
  });
  assert.deepEqual(c, { ok: 2, rever: 1, falta: 1 });
  assert.deepEqual(contarCampos(null), { ok: 0, rever: 0, falta: 0 });
});

test("totais das avaliações: pendentes são as recebidas sem resposta", () => {
  const t = totaisDasAvaliacoes([
    { recebidas: 3, respondidas: 1 },
    { recebidas: 0, respondidas: 0 },
    { recebidas: 2, respondidas: 2 },
  ]);
  assert.deepEqual(t, { recebidas: 5, respondidas: 3, pendentes: 2 });
});
