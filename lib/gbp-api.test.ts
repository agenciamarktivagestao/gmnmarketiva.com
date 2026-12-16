import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroGoogle, buscarMetricas, criarPostagem, listarAvaliacoes, renovarAcesso, responderAvaliacao } from "./gbp-api.ts";

type Chamada = { url: string; method: string; headers: Record<string, string>; body: unknown };

// fetch falso: grava as chamadas e responde com a fila de respostas dada.
function fetchFalso(respostas: Array<{ status?: number; json?: unknown; texto?: string }>) {
  const chamadas: Chamada[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    chamadas.push({
      url: String(url),
      method: init?.method ?? "GET",
      headers: (init?.headers as Record<string, string>) ?? {},
      body: init?.body,
    });
    const r = respostas.shift() ?? { status: 500, texto: "sem resposta" };
    const status = r.status ?? 200;
    const corpo = r.json !== undefined ? JSON.stringify(r.json) : (r.texto ?? "");
    return new Response(status === 204 ? null : corpo, { status });
  }) as typeof fetch;
  return { fn, chamadas };
}

test("renovarAcesso troca o refresh token por um access token", async () => {
  const { fn, chamadas } = fetchFalso([{ json: { access_token: "novo", expires_in: 3600 } }]);
  const r = await renovarAcesso(fn, { clientId: "i", clientSecret: "s", refreshToken: "rt" });
  assert.equal(r.accessToken, "novo");
  assert.match(String(chamadas[0].body), /grant_type=refresh_token/);
});

test("renovarAcesso avisa para conectar de novo quando o Google recusa", async () => {
  const { fn } = fetchFalso([{ status: 400, texto: "invalid_grant" }]);
  await assert.rejects(renovarAcesso(fn, { clientId: "i", clientSecret: "s", refreshToken: "x" }), ErroGoogle);
});

test("buscarMetricas chama o endpoint de métricas com o token e devolve um dia por linha", async () => {
  const { fn, chamadas } = fetchFalso([
    {
      json: {
        multiDailyMetricTimeSeries: [
          {
            dailyMetricTimeSeries: [
              {
                dailyMetric: "CALL_CLICKS",
                timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 5 }, value: "3" }] },
              },
            ],
          },
        ],
      },
    },
  ]);
  const dias = await buscarMetricas(fn, "tok", "locations/9", { inicio: "2026-11-05", fim: "2026-11-05" });
  assert.equal(dias[0].ligacoes, 3);
  assert.equal(chamadas[0].headers.authorization, "Bearer tok");
  assert.match(chamadas[0].url, /locations\/9:fetchMultiDailyMetricsTimeSeries/);
});

test("listarAvaliacoes percorre as páginas e lê nota e resposta", async () => {
  const { fn, chamadas } = fetchFalso([
    {
      json: {
        reviews: [{ name: "accounts/1/locations/2/reviews/a", comment: "Ótimo", starRating: "FIVE_STAR", createTime: "2026-12-01T10:00:00Z" }],
        nextPageToken: "p2",
      },
    },
    {
      json: {
        reviews: [
          {
            name: "accounts/1/locations/2/reviews/b",
            starRating: "THREE_STAR",
            createTime: "2026-12-02T10:00:00Z",
            reviewReply: { updateTime: "2026-12-03T10:00:00Z" },
          },
        ],
      },
    },
  ]);
  const lista = await listarAvaliacoes(fn, "tok", "accounts/1/locations/2");
  assert.equal(lista.length, 2);
  assert.equal(lista[0].nota, 5);
  assert.equal(lista[0].respondidaEm, null);
  assert.equal(lista[1].nota, 3);
  assert.equal(lista[1].comentario, null);
  assert.notEqual(lista[1].respondidaEm, null);
  assert.match(chamadas[1].url, /pageToken=p2/);
});

test("responderAvaliacao envia o texto aparado e usa PUT no caminho /reply", async () => {
  const { fn, chamadas } = fetchFalso([{ status: 200, json: {} }]);
  await responderAvaliacao(fn, "tok", "accounts/1/locations/2/reviews/a", "  Obrigado!  ");
  assert.equal(chamadas[0].method, "PUT");
  assert.match(chamadas[0].url, /reviews\/a\/reply$/);
  assert.equal(chamadas[0].body, JSON.stringify({ comment: "Obrigado!" }));
});

test("responderAvaliacao recusa resposta vazia ou longa demais, sem chamar o Google", async () => {
  const { fn, chamadas } = fetchFalso([]);
  await assert.rejects(responderAvaliacao(fn, "t", "n", "   "), /não pode estar vazia/);
  await assert.rejects(responderAvaliacao(fn, "t", "n", "x".repeat(4097)), /limite de 4096/);
  assert.equal(chamadas.length, 0);
});

test("criarPostagem publica como STANDARD em pt-BR por padrão", async () => {
  const { fn, chamadas } = fetchFalso([{ json: { name: "accounts/1/locations/2/localPosts/3" } }]);
  const r = await criarPostagem(fn, "tok", "accounts/1/locations/2", { resumo: "Promoção" });
  assert.equal(r.name, "accounts/1/locations/2/localPosts/3");
  const corpo = JSON.parse(String(chamadas[0].body));
  assert.deepEqual(corpo, { languageCode: "pt-BR", summary: "Promoção", topicType: "STANDARD" });
});

test("erros do Google chegam com o status e o começo do texto", async () => {
  const { fn } = fetchFalso([{ status: 403, texto: "permission denied" }]);
  await assert.rejects(criarPostagem(fn, "t", "accounts/1/locations/2", { resumo: "x" }), (e: unknown) => {
    assert.ok(e instanceof ErroGoogle);
    assert.equal(e.status, 403);
    return true;
  });
});

test("listarContas devolve os nomes das contas de negócio", async () => {
  const { listarContas } = await import("./gbp-api.ts");
  const { fn } = fetchFalso([{ json: { accounts: [{ name: "accounts/111" }, { name: "accounts/222" }] } }]);
  assert.deepEqual(await listarContas(fn, "tok"), ["accounts/111", "accounts/222"]);
});
