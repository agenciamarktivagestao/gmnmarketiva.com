import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentosMetricas, extrairDiario, SLUG_METRICAS_DIARIAS } from "./gbp-composio.ts";
import { METRICAS_GBP } from "./gbp.ts";

// Formato real devolvido pelo Composio para GOOGLE_BUSINESS_PROFILE_GET_DAILY_METRICS (dados do perfil de teste).
const resposta = {
  metric_time_series: [
    {
      daily_metric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
      daily_sub_entity_type: null,
      dated_values: [
        { date: { day: 1, month: 11, year: 2026 }, value: "6" },
        { date: { day: 2, month: 11, year: 2026 }, value: null },
      ],
    },
    {
      daily_metric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
      dated_values: [{ date: { day: 2, month: 11, year: 2026 }, value: "1" }],
    },
    {
      daily_metric: "BUSINESS_DIRECTION_REQUESTS",
      dated_values: [{ date: { day: 2, month: 11, year: 2026 }, value: "2" }],
    },
    {
      daily_metric: "WEBSITE_CLICKS",
      dated_values: [{ date: { day: 6, month: 12, year: 2026 }, value: "1" }],
    },
    {
      daily_metric: "METRICA_DESCONHECIDA",
      dated_values: [{ date: { day: 2, month: 11, year: 2026 }, value: "9" }],
    },
  ],
};

test("argumentosMetricas pede todas as métricas no intervalo", () => {
  const a = argumentosMetricas("locations/9", { inicio: "2026-11-01", fim: "2026-11-30" });
  assert.equal(a.location_name, "locations/9");
  assert.deepEqual(a.daily_metrics, [...METRICAS_GBP]);
  assert.equal(a.start_date, "2026-11-01");
  assert.equal(a.end_date, "2026-11-30");
  assert.equal(SLUG_METRICAS_DIARIAS, "GOOGLE_BUSINESS_PROFILE_GET_DAILY_METRICS");
});

test("extrairDiario converte para colunas e zera os dias sem valor", () => {
  const dias = extrairDiario(resposta, { inicio: "2026-11-01", fim: "2026-11-02" });
  assert.equal(dias.length, 2);
  assert.deepEqual(dias[1], {
    dia: "2026-11-02",
    mapsPc: 0,
    mapsCel: 0,
    buscaPc: 1,
    buscaCel: 0,
    ligacoes: 0,
    cliquesSite: 0,
    rotas: 2,
    reservas: 0,
  });
  assert.equal(dias[0].buscaCel, 6);
  assert.equal(dias[0].rotas, 0);
});

test("extrairDiario ignora métricas desconhecidas e datas fora do intervalo", () => {
  const dias = extrairDiario(resposta, { inicio: "2026-11-01", fim: "2026-11-02" });
  assert.ok(dias.every((d) => d.cliquesSite === 0), "clique no site de 06/12 não entra em 01-02/11");
  assert.equal(Object.keys(dias[1]).length, 9, "só as colunas do painel");
});

test("extrairDiario aceita resposta vazia e devolve zeros", () => {
  const dias = extrairDiario({}, { inicio: "2026-11-01", fim: "2026-11-03" });
  assert.equal(dias.length, 3);
  assert.ok(dias.every((d) => d.rotas === 0 && d.buscaPc === 0));
});
