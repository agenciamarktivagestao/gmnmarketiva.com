import { test } from "node:test";
import assert from "node:assert/strict";
import { lugarDaBusca, normalizarNome, posicaoDaEmpresa, soConcorrentes, type Lugar } from "./concorrencia.ts";

const lugar = (nome: string, nota: number | null, total: number | null): Lugar => ({ lugar_id: nome, nome, nota, total_avaliacoes: total, endereco: null });

test("nome normalizado ignora acento, caixa e pontuação", () => {
  assert.equal(normalizarNome("Zero a Sete Insulfilme e Estética"), "zero a sete insulfilme e estetica");
});

test("lugar fechado ou sem nome não entra", () => {
  assert.equal(lugarDaBusca({ id: "1", displayName: { text: "X" }, businessStatus: "CLOSED_PERMANENTLY" }), null);
  assert.equal(lugarDaBusca({ id: "1", businessStatus: "OPERATIONAL" }), null);
});

test("lugar aberto vira registro com nota e total", () => {
  const l = lugarDaBusca({ id: "abc", displayName: { text: "Insulfilm Cambé" }, rating: 4.7, userRatingCount: 88, formattedAddress: "Rua A", businessStatus: "OPERATIONAL" });
  assert.deepEqual(l, { lugar_id: "abc", nome: "Insulfilm Cambé", nota: 4.7, total_avaliacoes: 88, endereco: "Rua A" });
});

test("a própria empresa sai da lista de concorrentes", () => {
  const lista = [lugar("Zero a Sete Insulfilme e Estética Automotiva", 4.9, 120), lugar("Concorrente Um", 4.5, 40)];
  assert.deepEqual(soConcorrentes(lista, "Zero a Sete"), [lugar("Concorrente Um", 4.5, 40)]);
});

test("posição pela nota e pelas avaliações", () => {
  const concorrentes = [lugar("A", 4.8, 200), lugar("B", 4.6, 50), lugar("C", 4.2, 10)];
  const p = posicaoDaEmpresa({ nota: 4.7, total: 120 }, concorrentes);
  assert.equal(p.posicao_nota, 2); // só A tem nota maior
  assert.equal(p.posicao_avaliacoes, 2); // só A tem mais avaliações
  assert.equal(p.total_concorrentes, 3);
  assert.equal(p.media_nota, 4.5);
  assert.equal(p.media_avaliacoes, 87);
});

test("sem nota ou sem concorrentes, a posição fica vazia sem quebrar", () => {
  const p = posicaoDaEmpresa({ nota: null, total: null }, []);
  assert.equal(p.posicao_nota, null);
  assert.equal(p.media_nota, null);
});
