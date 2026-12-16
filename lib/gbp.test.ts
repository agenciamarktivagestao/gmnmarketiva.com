import assert from "node:assert/strict";
import { test } from "node:test";
import { METRICAS_GBP, extrairDiario, trocarCodigo, urlAutorizacao, urlMetricasDiarias } from "./gbp.ts";

test("urlAutorizacao pede acesso offline e o escopo do perfil", () => {
  const u = new URL(urlAutorizacao({ clientId: "abc", redirectUri: "https://x/cb", estado: "st1" }));
  assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(u.searchParams.get("access_type"), "offline");
  assert.equal(u.searchParams.get("prompt"), "consent");
  assert.equal(u.searchParams.get("scope"), "https://www.googleapis.com/auth/business.manage");
  assert.equal(u.searchParams.get("state"), "st1");
});

test("urlMetricasDiarias lista todas as métricas e separa a data em ano, mês e dia", () => {
  const u = new URL(
    urlMetricasDiarias("locations/123", { inicio: "2026-11-01", fim: "2026-11-30" }),
  );
  assert.equal(u.pathname, "/v1/locations/123:fetchMultiDailyMetricsTimeSeries");
  assert.deepEqual(u.searchParams.getAll("dailyMetrics"), [...METRICAS_GBP]);
  assert.equal(u.searchParams.get("dailyRange.startDate.month"), "11");
  assert.equal(u.searchParams.get("dailyRange.startDate.day"), "1");
  assert.equal(u.searchParams.get("dailyRange.endDate.day"), "30");
});

test("extrairDiario soma busca e Maps, e zera os dias sem valor", () => {
  const resposta = {
    multiDailyMetricTimeSeries: [
      {
        dailyMetricTimeSeries: [
          {
            dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
            timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 2 }, value: "10" }] },
          },
          {
            dailyMetric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
            timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 2 }, value: "4" }] },
          },
          {
            dailyMetric: "BUSINESS_DIRECTION_REQUESTS",
            timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 2 } }] },
          },
          {
            dailyMetric: "CALL_CLICKS",
            timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 3 }, value: "2" }] },
          },
        ],
      },
    ],
  };
  const dias = extrairDiario(resposta, { inicio: "2026-11-01", fim: "2026-11-03" });
  assert.equal(dias.length, 3);
  assert.deepEqual(dias[1], {
    dia: "2026-11-02",
    mapsPc: 0,
    mapsCel: 0,
    buscaPc: 4,
    buscaCel: 10,
    ligacoes: 0,
    cliquesSite: 0,
    rotas: 0,
    reservas: 0,
  });
  assert.equal(dias[2].ligacoes, 2);
  assert.equal(dias[0].buscaCel, 0);
});

test("extrairDiario ignora datas fora do intervalo pedido", () => {
  const resposta = {
    multiDailyMetricTimeSeries: [
      {
        dailyMetricTimeSeries: [
          {
            dailyMetric: "WEBSITE_CLICKS",
            timeSeries: { datedValues: [{ date: { year: 2026, month: 12, day: 1 }, value: "9" }] },
          },
        ],
      },
    ],
  };
  const dias = extrairDiario(resposta, { inicio: "2026-11-01", fim: "2026-11-02" });
  assert.ok(dias.every((d) => d.cliquesSite === 0));
});

test("trocarCodigo envia o código e devolve o refresh token", async () => {
  let corpo = "";
  const falso = (async (_url: string, init?: RequestInit) => {
    corpo = String(init?.body);
    return new Response(JSON.stringify({ access_token: "a", refresh_token: "r", expires_in: 3600 }), { status: 200 });
  }) as typeof fetch;
  const t = await trocarCodigo(falso, { code: "c", clientId: "i", clientSecret: "s", redirectUri: "https://x/cb" });
  assert.equal(t.refreshToken, "r");
  assert.match(corpo, /grant_type=authorization_code/);
  assert.match(corpo, /code=c/);
});

test("trocarCodigo falha com mensagem clara quando o Google recusa", async () => {
  const falso = (async () => new Response("nope", { status: 400 })) as typeof fetch;
  await assert.rejects(
    trocarCodigo(falso, { code: "x", clientId: "i", clientSecret: "s", redirectUri: "https://x/cb" }),
    /HTTP 400/,
  );
});

test("janelaSincronia termina três dias antes de hoje, em Brasília, e cobre 30 dias", async () => {
  const { janelaSincronia } = await import("./gbp.ts");
  // 16/12/2026 às 02:00 UTC ainda é 15/12 em Brasília.
  const j = janelaSincronia(new Date("2026-12-16T02:00:00Z"));
  assert.equal(j.fim, "2026-12-12");
  assert.equal(j.inicio, "2026-11-13");
});
