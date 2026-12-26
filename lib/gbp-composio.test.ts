import assert from "node:assert/strict";
import { test } from "node:test";
import type { Composio } from "@composio/core";
import {
  argumentosMetricas,
  executorDoComposio,
  exigirMetricas,
  gravarLeituraDiaria,
  linhasParaGravar,
  lerLocalGoogle,
  lerMetricasDiarias,
  metricasFaltando,
  usuarioDaConexao,
  valoresDiarios,
  SLUG_METRICAS_DIARIAS,
  type RespostaMetricasComposio,
  type SbLeitura,
} from "./gbp-composio.ts";
import { METRICAS_GBP, type IntervaloDatas } from "./gbp.ts";
import { motivoDaFalha } from "./espelho-gbp.ts";

const DIA = (day: number, month = 11) => ({ day, month, year: 2026 });

// Formato real devolvido pelo Composio para GOOGLE_BUSINESS_PROFILE_GET_DAILY_METRICS (dados do perfil de teste).
const resposta: RespostaMetricasComposio = {
  metric_time_series: [
    {
      daily_metric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
      dated_values: [
        { date: DIA(1), value: "6" },
        { date: DIA(2), value: null },
      ],
    },
    {
      daily_metric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
      dated_values: [{ date: DIA(2), value: "1" }],
    },
    {
      daily_metric: "BUSINESS_DIRECTION_REQUESTS",
      dated_values: [{ date: DIA(2), value: "2" }],
    },
    {
      daily_metric: "WEBSITE_CLICKS",
      dated_values: [{ date: DIA(6, 12), value: "1" }],
    },
    {
      daily_metric: "METRICA_DESCONHECIDA",
      dated_values: [{ date: DIA(2), value: "9" }],
    },
  ],
};
const janela: IntervaloDatas = { inicio: "2026-11-01", fim: "2026-11-30" };
const doisDias: IntervaloDatas = { inicio: "2026-11-01", fim: "2026-11-02" };

// Resposta em que o Google devolve todas as oito métricas (leitura completa).
const respostaCompleta: RespostaMetricasComposio = {
  metric_time_series: METRICAS_GBP.map((m) => ({ daily_metric: m, dated_values: [{ date: DIA(1), value: "1" }] })),
};

// Dublê do Supabase: registra o que a função mandaria gravar e atualizar.
function sbFalso(opcoes: { erroUpsert?: string } = {}) {
  const upserts: Record<string, unknown>[][] = [];
  const updates: { tabela: string; valores: Record<string, unknown> }[] = [];
  const sb: SbLeitura = {
    from: (tabela) => ({
      upsert: async (linhas) => {
        upserts.push(linhas);
        return { error: opcoes.erroUpsert ? { message: opcoes.erroUpsert } : null };
      },
      update: (valores) => {
        updates.push({ tabela, valores });
        return { eq: async () => ({ error: null }) };
      },
    }),
  };
  return { sb, upserts, updates };
}

test("argumentosMetricas pede todas as métricas no intervalo", () => {
  const a = argumentosMetricas("locations/9", doisDias);
  assert.equal(a.location_name, "locations/9");
  assert.deepEqual(a.daily_metrics, [...METRICAS_GBP]);
  assert.equal(a.start_date, "2026-11-01");
  assert.equal(a.end_date, "2026-11-02");
  assert.equal(SLUG_METRICAS_DIARIAS, "GOOGLE_BUSINESS_PROFILE_GET_DAILY_METRICS");
});

test("lerMetricasDiarias devolve a resposta crua do Google; erro vem com o motivo", async () => {
  const ok = { tools: { execute: async () => ({ successful: true, data: resposta, error: null }) } } as unknown as Composio;
  assert.deepEqual(await lerMetricasDiarias(ok, "conn", "u", "locations/9", doisDias), resposta);
  const recusada = { tools: { execute: async () => ({ successful: false, data: {}, error: "quota" }) } } as unknown as Composio;
  await assert.rejects(lerMetricasDiarias(recusada, "conn", "u", "locations/9", doisDias), /recusou a leitura de métricas: quota/);
});

test("valoresDiarios: cada dia guarda só o número que veio; null não vira zero", () => {
  const { porDia } = valoresDiarios(resposta, doisDias);
  assert.deepEqual(porDia.get("2026-11-01"), { buscaCel: 6 });
  assert.deepEqual(porDia.get("2026-11-02"), { buscaPc: 1, rotas: 2 }, "o null do dia 2 não entra como buscaCel");
  assert.equal(porDia.get("2026-11-02")?.buscaCel, undefined);
});

test("valoresDiarios: recebidas traz as séries devolvidas; métrica desconhecida e datas fora do intervalo ficam de fora", () => {
  const { porDia, recebidas } = valoresDiarios(resposta, doisDias);
  assert.deepEqual(
    [...recebidas].sort(),
    ["BUSINESS_DIRECTION_REQUESTS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH", "WEBSITE_CLICKS"],
  );
  assert.equal(porDia.size, 2, "só os dias 1 e 2; o clique de 06/12 não entra");
  assert.ok([...porDia.values()].every((v) => v.cliquesSite === undefined));
});

test("valoresDiarios: valor não numérico ou negativo é ignorado; dia só com null não entra", () => {
  const r: RespostaMetricasComposio = {
    metric_time_series: [
      {
        daily_metric: "CALL_CLICKS",
        dated_values: [
          { date: DIA(1), value: "abc" },
          { date: DIA(2), value: "-3" },
          { date: DIA(9), value: "4" },
        ],
      },
    ],
  };
  const { porDia, recebidas } = valoresDiarios(r, doisDias);
  assert.equal(porDia.size, 0);
  assert.deepEqual([...recebidas], ["CALL_CLICKS"], "a série chegou, só não tinha número no intervalo");
});

test("metricasFaltando lista as colunas que o Google não trouxe, na ordem do painel", () => {
  const { recebidas } = valoresDiarios(resposta, doisDias);
  assert.deepEqual(metricasFaltando(recebidas), ["maps_cel", "maps_pc", "ligacoes", "reservas"]);
});

test("exigirMetricas: resposta sem nenhuma série conhecida é erro, não zero dias", () => {
  assert.throws(() => exigirMetricas(new Set()), /não devolveu nenhuma métrica/);
});

test("linhasParaGravar: lotes têm o mesmo conjunto de colunas e não trazem dia sem valor", () => {
  const porDia = new Map([
    ["2026-11-01", { mapsPc: 3, buscaCel: 6 }],
    ["2026-11-02", { rotas: 2 }],
    ["2026-11-03", { mapsPc: 1, buscaCel: 2 }],
  ]);
  const lotes = linhasParaGravar(porDia, "cli", "2026-12-26T00:00:00Z");
  assert.equal(lotes.length, 2);
  for (const lote of lotes) {
    const chaves = new Set(lote.map((l) => Object.keys(l).sort().join(",")));
    assert.equal(chaves.size, 1, "mesmas colunas dentro do lote");
  }
  assert.equal(lotes.flat().length, 3);
});

test("métricas que vieram não zeram as outras: a linha grava só as colunas recebidas", async () => {
  const { sb, upserts } = sbFalso();
  const r: RespostaMetricasComposio = {
    metric_time_series: [{ daily_metric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH", dated_values: [{ date: DIA(1), value: "6" }] }],
  };
  await gravarLeituraDiaria(sb, "cli", r, janela, "2026-12-26T00:00:00Z");
  const linha = upserts.flat()[0];
  assert.deepEqual(Object.keys(linha).sort(), ["atualizado_em", "busca_cel", "cliente_id", "dia"]);
});

test("leitura parcial: grava o que veio, registra o que faltou e NÃO atualiza ultima_leitura", async () => {
  const { sb, upserts, updates } = sbFalso();
  const r = await gravarLeituraDiaria(sb, "cli", resposta, janela, "2026-12-26T00:00:00Z");
  assert.equal(r.dias, 2, "dois dias com número");
  assert.ok(r.faltam.includes("ligacoes") && r.faltam.includes("reservas"));
  assert.equal(upserts.flat().length, 2);
  assert.equal(updates[0].tabela, "gbp_conexoes");
  assert.equal("ultima_leitura" in updates[0].valores, false, "leitura parcial não mexe na última leitura completa");
  assert.match(String(updates[0].valores.ultimo_erro), /Google não trouxe: .*reservas/);
});

test("leitura completa: atualiza ultima_leitura e limpa o aviso anterior", async () => {
  const { sb, updates } = sbFalso();
  const r = await gravarLeituraDiaria(sb, "cli", respostaCompleta, janela, "2026-12-26T00:00:00Z");
  assert.deepEqual(r.faltam, []);
  assert.deepEqual(updates[0].valores, { ultima_leitura: "2026-12-26T00:00:00Z", ultimo_erro: null });
});

test("resposta vazia: nada é gravado e a conexão não muda", async () => {
  const { sb, upserts, updates } = sbFalso();
  await assert.rejects(gravarLeituraDiaria(sb, "cli", {}, janela), /não devolveu nenhuma métrica/);
  assert.equal(upserts.length, 0);
  assert.equal(updates.length, 0);
});

test("erro de gravação aparece com o motivo do banco e a conexão não é atualizada", async () => {
  const { sb, updates } = sbFalso({ erroUpsert: "violates check constraint" });
  const r: RespostaMetricasComposio = {
    metric_time_series: [{ daily_metric: "CALL_CLICKS", dated_values: [{ date: DIA(1), value: "2" }] }],
  };
  await assert.rejects(gravarLeituraDiaria(sb, "cli", r, janela), /Não foi possível gravar: violates check constraint/);
  assert.equal(updates.length, 0);
});

// Cliente falso: só o que o executor usa (busca da conexão pela API crua e execução da ação).
function composioFalso(buscar: (id: string) => Promise<unknown>) {
  const execucoes: { slug: string; args: Record<string, unknown> }[] = [];
  const buscas: string[] = [];
  const composio = {
    getClient: () => ({
      connectedAccounts: {
        retrieve: (id: string) => {
          buscas.push(id);
          return buscar(id);
        },
      },
    }),
    tools: {
      execute: async (slug: string, args: Record<string, unknown>) => {
        execucoes.push({ slug, args });
        return { successful: true, data: {} };
      },
    },
  };
  return { composio: composio as unknown as Composio, execucoes, buscas };
}

test("escrita pela conexão leva o dono da API e pula a checagem de versão", async () => {
  const { composio, execucoes } = composioFalso(async (id) => ({ id, user_id: "dono-x" }));
  const executar = executorDoComposio(composio);
  await executar("GOOGLE_BUSINESS_PROFILE_UPDATE_REVIEW_REPLY", { connectedAccountId: "conn_1", arguments: { comment: "Obrigado" } });
  assert.deepEqual(execucoes[0].args, {
    connectedAccountId: "conn_1",
    userId: "dono-x",
    arguments: { comment: "Obrigado" },
    dangerouslySkipVersionCheck: true,
  });
});

test("o dono é buscado uma vez por conexão, não a cada ação", async () => {
  const { composio, buscas } = composioFalso(async (id) => ({ id, user_id: "dono-x" }));
  const executar = executorDoComposio(composio);
  await executar("SLUG_A", { connectedAccountId: "conn_1", arguments: {} });
  await executar("SLUG_B", { connectedAccountId: "conn_1", arguments: {} });
  assert.deepEqual(buscas, ["conn_1"]);
});

test("ação sem conexão passa sem buscar dono e também pula a checagem de versão", async () => {
  const { composio, execucoes, buscas } = composioFalso(async () => ({}));
  const executar = executorDoComposio(composio);
  await executar("SLUG_BUSCA", { arguments: { textQuery: "padaria" } });
  assert.deepEqual(execucoes[0].args, { arguments: { textQuery: "padaria" }, dangerouslySkipVersionCheck: true });
  assert.deepEqual(buscas, []);
});

test("conexão que o Composio não acha: a falha chega a quem chamou", async () => {
  const { composio, execucoes } = composioFalso(async () => {
    throw Object.assign(new Error("404"), { status: 404 });
  });
  const executar = executorDoComposio(composio);
  await assert.rejects(executar("SLUG", { connectedAccountId: "conn_x", arguments: {} }), /não encontrada no Composio/);
  assert.equal(execucoes.length, 0, "nenhuma ação roda sem dono");
});

// Cliente falso que falha ao buscar a conexão com o erro dado.
const composioComConexao = (erro: unknown) =>
  ({ getClient: () => ({ connectedAccounts: { retrieve: () => Promise.reject(erro) } }) }) as unknown as Composio;

test("conexão recusada (401): o texto traz status e id, e o painel ainda reconhece a chave", async () => {
  const erro = Object.assign(new Error("Invalid API key"), { status: 401 });
  await assert.rejects(usuarioDaConexao(composioComConexao(erro), "conn_1"), (e: Error) => {
    assert.match(e.message, /conn_1 no Composio \(HTTP 401\): Invalid API key/);
    assert.match(motivoDaFalha(e.message), /Troque o valor na Vercel/);
    return true;
  });
});

test("429 e 5xx que não são Error mostram o status, o id e a mensagem real", async () => {
  await assert.rejects(usuarioDaConexao(composioComConexao({ status: 429, message: "Too many requests" }), "conn_2"), {
    message: "não foi possível consultar a conexão conn_2 no Composio (HTTP 429): Too many requests",
  });
  await assert.rejects(usuarioDaConexao(composioComConexao({ status: 503, message: "Service unavailable" }), "conn_3"), {
    message: "não foi possível consultar a conexão conn_3 no Composio (HTTP 503): Service unavailable",
  });
});

test("erro sem mensagem nem texto sai como 'erro sem detalhe', sem vazar o objeto", async () => {
  await assert.rejects(usuarioDaConexao(composioComConexao({ status: 500, headers: { authorization: "segredo" } }), "conn_4"), {
    message: "não foi possível consultar a conexão conn_4 no Composio (HTTP 500): erro sem detalhe",
  });
});

test("404 continua com a mensagem de conexão não encontrada", async () => {
  await assert.rejects(usuarioDaConexao(composioComConexao(Object.assign(new Error("404"), { status: 404 })), "conn_x"), /não encontrada no Composio/);
});

function composioQueDevolve(r: { successful: boolean; data: unknown; error: string | null }) {
  return { tools: { execute: async () => r } } as unknown as Composio;
}

test("local sem name falha e não vira local vazio, para não apagar o guardado", async () => {
  await assert.rejects(lerLocalGoogle(composioQueDevolve({ successful: true, data: {}, error: null }), "c", "u", "locations/1"), /sem identificação/);
});

test("local com name passa como veio", async () => {
  const dados = { name: "locations/1", title: "Padaria X", phone_numbers: { primaryPhone: "(43) 3333-0000" } };
  const local = await lerLocalGoogle(composioQueDevolve({ successful: true, data: dados, error: null }), "c", "u", "locations/1");
  assert.equal(local.title, "Padaria X");
});

test("erro vazio do Composio no local sai com 'sem detalhe', não com ': ' vazio", async () => {
  await assert.rejects(lerLocalGoogle(composioQueDevolve({ successful: false, data: {}, error: "" }), "c", "u", "locations/1"), /leitura do local: sem detalhe$/);
});
