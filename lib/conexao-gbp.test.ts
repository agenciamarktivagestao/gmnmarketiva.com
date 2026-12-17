import { test } from "node:test";
import assert from "node:assert/strict";
import { dataHoraBR, situacaoDaConexao, textoDaSituacao, type ConexaoGbp } from "./conexao-gbp.ts";

const AGORA = new Date("2026-12-16T12:00:00Z");
const base: ConexaoGbp = { conectado_em: "2026-12-10T10:00:00Z", ultima_leitura: "2026-12-16T11:00:00Z", ultimo_erro: null };

test("sem conexão cadastrada", () => {
  assert.equal(situacaoDaConexao(null, AGORA), "sem_conexao");
});

test("erro na última leitura vence qualquer outra situação", () => {
  assert.equal(situacaoDaConexao({ ...base, ultimo_erro: "Composio recusou" }, AGORA), "erro");
});

test("conectada e nunca lida", () => {
  assert.equal(situacaoDaConexao({ ...base, ultima_leitura: null }, AGORA), "nunca_lida");
});

test("leitura recente é ok; mais de 48 horas vira parada", () => {
  assert.equal(situacaoDaConexao(base, AGORA), "ok");
  assert.equal(situacaoDaConexao({ ...base, ultima_leitura: "2026-12-14T11:59:00Z" }, AGORA), "parada");
  assert.equal(situacaoDaConexao({ ...base, ultima_leitura: "2026-12-14T12:00:00Z" }, AGORA), "ok");
});

test("textos da situação existem para todos os casos", () => {
  assert.equal(textoDaSituacao("ok"), "Conectado e lido");
  assert.equal(textoDaSituacao("sem_conexao"), "Sem conexão com o Google");
});

test("data e hora saem no horário de Brasília", () => {
  // 12:00 UTC é 09:00 em Brasília (UTC-3)
  assert.equal(dataHoraBR("2026-12-16T12:00:00Z"), "16/12 às 09:00");
});
