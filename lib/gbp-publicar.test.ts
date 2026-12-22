import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { falhasDaRodada, executarSeguro, motivoDeFalhaComposio, publicarFotos, publicarRespostas, rodarEtapa, type Executor } from "./gbp-publicar.ts";
import { importarDoDrive } from "./drive-imagens.ts";

// Erro igual ao que o SDK do Composio lança quando a versão do toolkit não está fixada (escrita sem a flag)
const VERSAO = Object.assign(
  new Error("Toolkit version not specified. For manual execution of the tool please pass a specific toolkit version"),
  { name: "ComposioToolVersionRequiredError" },
);
const MOTIVO_VERSAO = "publicação no Google indisponível: versão do toolkit não configurada";
const MOTIVO_DRIVE = "leitura do Drive indisponível: versão do toolkit não configurada";
const AGORA = new Date("2026-12-22T12:00:00Z");

type Linha = Record<string, unknown>;

// Cliente falso do Supabase: filtra as linhas pelos eq e in, e anota cada insert e update
function fakeSupabase(tabelas: Record<string, Linha[]>) {
  const gravacoes: { tabela: string; op: "insert" | "update"; valor: Linha }[] = [];
  return {
    gravacoes,
    from(tabela: string) {
      const filtros: ((l: Linha) => boolean)[] = [];
      let op: "select" | "insert" | "update" = "select";
      let valor: Linha = {};
      const consulta = {
        select: () => consulta,
        eq: (coluna: string, v: unknown) => {
          filtros.push((l) => l[coluna] === v);
          return consulta;
        },
        in: (coluna: string, vs: unknown[]) => {
          filtros.push((l) => vs.includes(l[coluna]));
          return consulta;
        },
        not: () => consulta,
        order: () => consulta,
        limit: () => consulta,
        insert: (v: Linha) => {
          op = "insert";
          valor = v;
          return consulta;
        },
        update: (v: Linha) => {
          op = "update";
          valor = v;
          return consulta;
        },
        then: (ok: (r: { data: unknown; error: null }) => unknown) => {
          if (op === "select") {
            const data = (tabelas[tabela] ?? []).filter((l) => filtros.every((f) => f(l)));
            return Promise.resolve({ data, error: null }).then(ok);
          }
          gravacoes.push({ tabela, op, valor });
          return Promise.resolve({ data: null, error: null }).then(ok);
        },
      };
      return consulta;
    },
  };
}

test("motivo legível para cada falha do Composio", () => {
  const acao = "publicação no Google";
  assert.equal(motivoDeFalhaComposio(VERSAO, acao), MOTIVO_VERSAO);
  assert.equal(
    motivoDeFalhaComposio(new Error("User ID is required with connected account"), acao),
    "publicação no Google indisponível: usuário dono da conexão não informado",
  );
  assert.equal(
    motivoDeFalhaComposio(new Error("Invalid API key"), acao),
    "publicação no Google indisponível: a chave do Composio foi recusada",
  );
  assert.equal(
    motivoDeFalhaComposio(new Error("conexão conn_1 não encontrada no Composio"), acao),
    "publicação no Google indisponível: conexão do Google não encontrada no Composio",
  );
  assert.equal(
    motivoDeFalhaComposio(new Error("COMPOSIO_API_KEY não configurada"), acao),
    "publicação no Google indisponível: a COMPOSIO_API_KEY não está configurada na Vercel",
  );
  assert.match(motivoDeFalhaComposio(new Error("boom"), acao), /^publicação no Google indisponível: erro inesperado \(boom\)$/);
});

test("executarSeguro: erro lançado vira falha legível, e recusa do Composio ganha o nome da ação", async () => {
  const lanca: Executor = async () => {
    throw VERSAO;
  };
  const falha = await executarSeguro(lanca, "SLUG", { arguments: {} }, "publicação no Google");
  assert.equal(falha.successful, false);
  assert.equal(falha.error, MOTIVO_VERSAO);

  const recusa: Executor = async () => ({ successful: false, error: "Google 403" });
  const recusada = await executarSeguro(recusa, "SLUG", { arguments: {} }, "publicação no Google");
  assert.equal(recusada.error, "publicação no Google recusada: Google 403");

  const ok: Executor = async () => ({ successful: true });
  assert.equal((await executarSeguro(ok, "SLUG", { arguments: {} }, "publicação no Google")).successful, true);
});

test("uma etapa que falha não impede as seguintes, e a lista diz o que falhou", async () => {
  let fotosRodou = false;
  const rodada = {
    drive: await rodarEtapa(async () => {
      throw new Error("falha de rede");
    }),
    fotos: await rodarEtapa(async () => {
      fotosRodou = true;
      return { publicadas: 1, recusadas: 0, falhas: 2, puladas: 0, motivos: [MOTIVO_VERSAO] };
    }),
  };
  assert.equal(fotosRodou, true);
  assert.equal(rodada.drive.ok, false);
  assert.deepEqual(falhasDaRodada(rodada), [
    "drive: falha de rede",
    `fotos: 2 ação(ões) não concluída(s) - ${MOTIVO_VERSAO}`,
  ]);
});

test("publicarRespostas: sem versão, cada resposta falha com motivo legível, sem flag, e a rodada tenta todas", async () => {
  const sb = fakeSupabase({
    conteudos: [
      { id: "r1", cliente_id: "c1", avaliador: "Ana", estrelas: 5, review_id: "rev1", texto: "Obrigado!", substitui_resposta: false, tipo: "resposta", status: "aprovado" },
      { id: "r2", cliente_id: "c1", avaliador: "Bia", estrelas: 4, review_id: "rev2", texto: "Valeu!", substitui_resposta: false, tipo: "resposta", status: "aprovado" },
    ],
    clientes: [{ id: "c1", nome: "Loja", gbp_location: "locations/456" }],
    gbp_conexoes: [{ cliente_id: "c1", composio_conexao_id: "conn_1", conta_gbp: "accounts/123" }],
    alertas_avaliacao: [],
  });
  const enviados: unknown[] = [];
  const executar: Executor = async (_slug, args) => {
    enviados.push(args);
    throw VERSAO;
  };
  const resumo = await publicarRespostas(sb as unknown as SupabaseClient, executar, AGORA);

  assert.equal(enviados.length, 2);
  assert.deepEqual(Object.keys(enviados[0] as object).sort(), ["arguments", "connectedAccountId"]);
  assert.equal(resumo.falhas, 2);
  assert.equal(resumo.publicadas, 0);
  assert.deepEqual(resumo.motivos, [MOTIVO_VERSAO, MOTIVO_VERSAO]);
  assert.ok(!sb.gravacoes.some((g) => g.tabela === "historico"), "falha de publicação não entra no histórico enquanto a versão não é fixada");
  assert.ok(!sb.gravacoes.some((g) => g.tabela === "conteudos"), "nenhuma resposta marcada como publicada");
});

test("publicarFotos: sem versão, a foto falha com motivo legível e continua na fila", async () => {
  const sb = fakeSupabase({
    midias: [{ id: "m1", cliente_id: "c1", url: "https://exemplo.com/1.jpg", categoria: "ADDITIONAL", status: "na_fila", criado_em: "2026-12-01T00:00:00Z" }],
    clientes: [{ id: "c1", gbp_location: "locations/456" }],
    gbp_conexoes: [{ cliente_id: "c1", composio_conexao_id: "conn_1", conta_gbp: "accounts/123" }],
  });
  let chamadas = 0;
  const executar: Executor = async () => {
    chamadas += 1;
    throw VERSAO;
  };
  const resumo = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA);

  assert.equal(chamadas, 1);
  assert.equal(resumo.falhas, 1);
  assert.deepEqual(resumo.motivos, [MOTIVO_VERSAO]);
  assert.ok(!sb.gravacoes.some((g) => g.tabela === "midias"), "a foto não sai da fila");
  assert.ok(!sb.gravacoes.some((g) => g.tabela === "historico"), "falha de envio não entra no histórico enquanto a versão não é fixada");
});

test("importarDoDrive: sem versão, cada pasta conta como falha com motivo legível e a rodada segue", async () => {
  const sb = fakeSupabase({
    clientes: [
      { id: "c1", drive_pasta_id: "pasta1" },
      { id: "c2", drive_pasta_id: "pasta2" },
    ],
  });
  const executar: Executor = async () => {
    throw VERSAO;
  };
  const resumo = await importarDoDrive(sb as unknown as SupabaseClient, executar, "conn_drive", AGORA);

  assert.equal(resumo.falhas, 2);
  assert.deepEqual(resumo.motivos, [MOTIVO_DRIVE, MOTIVO_DRIVE]);
});
