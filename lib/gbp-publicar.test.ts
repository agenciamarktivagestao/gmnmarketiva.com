import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  comPrazo,
  executarSeguro,
  executorComPrazo,
  falhasDaRodada,
  motivoDeFalhaComposio,
  ORIGEM_DRIVE,
  publicarFotos,
  publicarRespostas,
  rodarEtapa,
  type Executor,
} from "./gbp-publicar.ts";
import { importarDoDrive, SLUG_BAIXAR_DRIVE, SLUG_LISTAR_DRIVE } from "./drive-imagens.ts";

// Erro igual ao que o SDK do Composio lança quando a versão do toolkit não está fixada (escrita sem a flag)
const VERSAO = Object.assign(
  new Error("Toolkit version not specified. For manual execution of the tool please pass a specific toolkit version"),
  { name: "ComposioToolVersionRequiredError" },
);
const MOTIVO_VERSAO = "publicação no Google indisponível: versão do toolkit não configurada";
const MOTIVO_DRIVE = "leitura do Drive indisponível: versão do toolkit não configurada";
const AGORA = new Date("2026-12-22T12:00:00Z");

type Linha = Record<string, unknown>;
type Erros = Record<string, string>; // "tabela.select" | "tabela.insert" | "tabela.update" | "storage.upload" -> mensagem

// Cliente falso do Supabase. Filtra (eq, in, like, or), respeita limit, grava de verdade (insert e update),
// anota cada gravação em `gravacoes` e faz falhar a operação indicada em `erros`.
function fakeSupabase(tabelas: Record<string, Linha[]>, erros: Erros = {}) {
  const gravacoes: { tabela: string; op: "insert" | "update"; valor: Linha }[] = [];
  const subidos: string[] = [];
  const removidos: string[] = [];
  const storage = {
    subidos,
    removidos,
    from: () => ({
      upload: async (caminho: string) => {
        if (erros["storage.upload"]) return { error: { message: erros["storage.upload"] } };
        subidos.push(caminho);
        return { error: null };
      },
      getPublicUrl: (caminho: string) => ({ data: { publicUrl: `https://publico.exemplo/${caminho}` } }),
      remove: async (caminhos: string[]) => {
        removidos.push(...caminhos);
        return { error: null };
      },
    }),
  };
  return {
    gravacoes,
    tabelas,
    storage,
    from(tabela: string) {
      const filtros: ((l: Linha) => boolean)[] = [];
      let limite: number | undefined;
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
        like: (coluna: string, padrao: string) => {
          const inicio = padrao.replace(/%$/, "");
          filtros.push((l) => String(l[coluna] ?? "").startsWith(inicio));
          return consulta;
        },
        or: (expressao: string) => {
          filtros.push((l) => expressao.split(",").some((c) => clausula(l, c)));
          return consulta;
        },
        not: () => consulta,
        order: () => consulta,
        limit: (n: number) => {
          limite = n;
          return consulta;
        },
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
        then: (ok: (r: { data: unknown; error: { message: string } | null }) => unknown) => {
          const erro = erros[`${tabela}.${op}`];
          const linhas = tabelas[tabela] ?? [];
          const casadas = linhas.filter((l) => filtros.every((f) => f(l)));
          if (op === "select") {
            if (erro) return Promise.resolve({ data: null, error: { message: erro } }).then(ok);
            return Promise.resolve({ data: limite === undefined ? casadas : casadas.slice(0, limite), error: null }).then(ok);
          }
          gravacoes.push({ tabela, op, valor });
          if (erro) return Promise.resolve({ data: null, error: { message: erro } }).then(ok);
          if (op === "insert") {
            tabelas[tabela] = [...linhas, { id: `novo-${linhas.length + 1}`, ...valor }];
          } else {
            casadas.forEach((l) => Object.assign(l, valor));
          }
          return Promise.resolve({ data: null, error: null }).then(ok);
        },
      };
      return consulta;
    },
  };
}

// Uma cláusula do or(): "coluna.is.null" ou "coluna.neq.valor"
function clausula(l: Linha, c: string): boolean {
  const [coluna, operador, ...resto] = c.split(".");
  const valor = l[coluna];
  const vazio = valor === null || valor === undefined;
  if (operador === "is") return vazio;
  if (operador === "neq") return !vazio && String(valor) !== resto.join(".");
  throw new Error(`cláusula não suportada no fake: ${c}`);
}

const CLIENTE_C1 = { id: "c1", nome: "Loja", gbp_location: "locations/456" };
const CONEXAO_C1 = { cliente_id: "c1", composio_conexao_id: "conn_1", conta_gbp: "accounts/123" };
const foto = (id: string, extra: Linha = {}): Linha => ({
  id,
  cliente_id: "c1",
  url: `https://exemplo.com/${id}.jpg`,
  categoria: "ADDITIONAL",
  status: "na_fila",
  criado_em: "2026-12-01T00:00:00Z",
  criado_por: null,
  ...extra,
});
const resposta = (id: string, extra: Linha = {}): Linha => ({
  id,
  cliente_id: "c1",
  avaliador: "Ana",
  estrelas: 5,
  review_id: `rev-${id}`,
  texto: "Obrigado!",
  substitui_resposta: false,
  tipo: "resposta",
  status: "aprovado",
  ...extra,
});
const ok: Executor = async () => ({ successful: true });
const nunca: Executor = () => new Promise(() => {});

// Drive: a busca acha uma foto e o download devolve o link
const executarDrive = (): Executor => async (slug) =>
  slug === SLUG_LISTAR_DRIVE
    ? { successful: true, data: { files: [{ id: "f1", name: "fachada.jpg", mimeType: "image/jpeg", size: "48000" }] } }
    : { successful: true, data: { downloaded_file_content: { s3url: "https://s3.exemplo/f1" } } };

// Download de mentira: devolve um arquivo de 12 KB sem rede
async function comDownload(fn: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(new Uint8Array(12 * 1024), { status: 200 })) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = original;
  }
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
  assert.equal(falha.incerto, undefined, "erro antes do envio não é incerto");

  const recusa: Executor = async () => ({ successful: false, error: "Google 403" });
  const recusada = await executarSeguro(recusa, "SLUG", { arguments: {} }, "publicação no Google");
  assert.equal(recusada.error, "publicação no Google recusada: Google 403");

  assert.equal((await executarSeguro(ok, "SLUG", { arguments: {} }, "publicação no Google")).successful, true);
});

test("T1: chamada sem resposta no prazo vira incerto, e erro comum continua falha simples", async () => {
  const expirou = await executarSeguro(nunca, "SLUG", { arguments: {} }, "publicação no Google", 20);
  assert.equal(expirou.successful, false);
  assert.equal(expirou.incerto, true);
  assert.equal(expirou.error, "publicação no Google: sem resposta do Google em 20 ms; conferir no perfil antes de reenviar");

  const comum = await executarSeguro(
    async () => {
      throw new Error("conexão caiu");
    },
    "SLUG",
    { arguments: {} },
    "publicação no Google",
  );
  assert.equal(comum.incerto, undefined);
});

test("T1: comPrazo e executorComPrazo cortam a espera com PrazoEstourado", async () => {
  await assert.rejects(comPrazo(new Promise(() => {}), 20), /sem resposta do Google em 20 ms/);
  await assert.rejects(executorComPrazo(nunca, 20)("SLUG", { arguments: {} }), /sem resposta do Google/);
  assert.equal(await comPrazo(Promise.resolve("ok"), 1000), "ok");
});

test("uma etapa que falha não impede as seguintes, e a lista diz o que falhou", async () => {
  let fotosRodou = false;
  const rodada = {
    drive: await rodarEtapa(async () => {
      throw new Error("falha de rede");
    }),
    fotos: await rodarEtapa(async () => {
      fotosRodou = true;
      return { publicadas: 1, recusadas: 0, falhas: 2, puladas: 0, motivos: [MOTIVO_VERSAO], avisos: [] };
    }),
  };
  assert.equal(fotosRodou, true);
  assert.equal(rodada.drive.ok, false);
  assert.deepEqual(falhasDaRodada(rodada), ["drive: falha de rede", `fotos: 2 ação(ões) não concluída(s) - ${MOTIVO_VERSAO}`]);
});

test("D3: duas respostas aprovadas para a mesma avaliação não saem na mesma rodada", async () => {
  const sb = fakeSupabase({
    conteudos: [resposta("r1", { review_id: "rev-x" }), resposta("r2", { review_id: "rev-x" })],
    clientes: [CLIENTE_C1],
    gbp_conexoes: [CONEXAO_C1],
    alertas_avaliacao: [],
  });
  let envios = 0;
  const executar: Executor = async () => (envios++, { successful: true });
  const r = await publicarRespostas(sb as unknown as SupabaseClient, executar, AGORA);
  assert.equal(envios, 1, "só a primeira resposta vai ao Google");
  assert.equal(r.puladas, 1);
  assert.ok(r.avisos.some((a) => a.includes("mesma avaliação")));
});

test("publicarRespostas: sem versão, cada resposta falha com motivo legível, sem flag, e a rodada tenta todas", async () => {
  const sb = fakeSupabase({
    conteudos: [resposta("r1", { texto: "Obrigado!" }), resposta("r2", { avaliador: "Bia", estrelas: 4, texto: "Valeu!" })],
    clientes: [CLIENTE_C1],
    gbp_conexoes: [CONEXAO_C1],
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
  const sb = fakeSupabase({ midias: [foto("m1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1] });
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

test("S1: erro de leitura de gbp_conexoes vira erro com o motivo real, não 'perfil sem conexão'", async () => {
  const sb = fakeSupabase(
    { conteudos: [resposta("r1")], clientes: [CLIENTE_C1], alertas_avaliacao: [] },
    { "gbp_conexoes.select": "tempo esgotado na leitura" },
  );
  let enviados = 0;
  await assert.rejects(
    publicarRespostas(sb as unknown as SupabaseClient, async () => (enviados++, { successful: true }), AGORA),
    /leitura de gbp_conexoes: tempo esgotado na leitura/,
  );
  assert.equal(enviados, 0);
  assert.ok(!sb.gravacoes.some((g) => g.tabela === "historico"), "nada foi registrado como sem conexão");

  const r = await rodarEtapa(() => publicarRespostas(sb as unknown as SupabaseClient, ok, AGORA));
  assert.deepEqual(falhasDaRodada({ respostas: r }), ["respostas: leitura de gbp_conexoes: tempo esgotado na leitura"]);
});

test("S1: erro de leitura de clientes em publicarFotos também aparece com o motivo real", async () => {
  const sb = fakeSupabase({ midias: [foto("m1")], gbp_conexoes: [CONEXAO_C1] }, { "clientes.select": "conexão recusada" });
  await assert.rejects(publicarFotos(sb as unknown as SupabaseClient, ok, AGORA), /leitura de clientes: conexão recusada/);
});

test("S2: falha ao gravar o histórico de um item pulado vai para avisos, não some", async () => {
  const sb = fakeSupabase(
    { conteudos: [resposta("r1")], clientes: [CLIENTE_C1], gbp_conexoes: [], alertas_avaliacao: [] },
    { "historico.insert": "disco cheio" },
  );
  const r = await publicarRespostas(sb as unknown as SupabaseClient, ok, AGORA);
  assert.equal(r.puladas, 1);
  assert.match(r.avisos.join(" "), /histórico não gravou \(disco cheio\)/);
});

test("S2: alerta que não atualiza depois do envio vira aviso, e a publicação continua contando", async () => {
  const sb = fakeSupabase(
    { conteudos: [resposta("r1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1], alertas_avaliacao: [{ cliente_id: "c1", review_id: "rev-r1", resposta_atual: null }] },
    { "alertas_avaliacao.update": "timeout" },
  );
  const r = await publicarRespostas(sb as unknown as SupabaseClient, ok, AGORA);
  assert.equal(r.publicadas, 1);
  assert.equal(r.falhas, 0);
  assert.match(r.avisos.join(" "), /alerta da avaliação não atualizado \(timeout\)/);
});

test("A2: pedido explícito sem ids não envia capa nem logo da fila", async () => {
  const sb = fakeSupabase({
    midias: [foto("capa", { categoria: "COVER" }), foto("logo", { categoria: "PROFILE" })],
    clientes: [CLIENTE_C1],
    gbp_conexoes: [CONEXAO_C1],
  });
  let chamadas = 0;
  const executar: Executor = async () => (chamadas++, { successful: true });

  const sem = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA, 10, { explicito: true });
  assert.equal(chamadas, 0);
  assert.equal(sem.falhas, 1);
  assert.match(sem.motivos[0], /sem ids: nada foi enviado/);

  const com = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA, 10, { explicito: true, ids: ["capa"] });
  assert.equal(chamadas, 1, "com id, o clique da equipe envia a capa");
  assert.equal(com.publicadas, 1);
});

test("T1: Google sem resposta vira incerto: a foto não é reenviada na rodada seguinte e a equipe fica avisada", async () => {
  const sb = fakeSupabase({ midias: [foto("m1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1] });
  let chamadas = 0;
  const executar: Executor = () => (chamadas++, nunca());

  const primeira = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA, 10, { prazoChamadaMs: 20 });
  assert.equal(chamadas, 1);
  assert.equal(primeira.falhas, 1);
  assert.match(primeira.motivos[0], /sem resposta do Google em 20 ms/);
  assert.ok(
    sb.gravacoes.some((g) => g.tabela === "historico" && g.valor.ok === false && String(g.valor.resumo).startsWith("[incerto:midias:m1]")),
    "o envio incerto fica marcado no histórico",
  );

  const segunda = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA, 10, { prazoChamadaMs: 20 });
  assert.equal(chamadas, 1, "a rodada seguinte não reenvia");
  assert.equal(segunda.falhas, 0);
  assert.match(segunda.avisos.join(" "), /1 foto\(s\) com envio incerto não foram reenviadas/);
});

test("T1: resposta com envio incerto não sai de novo, mesmo com 'Publicar agora'", async () => {
  const sb = fakeSupabase({ conteudos: [resposta("r1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1], alertas_avaliacao: [] });
  let chamadas = 0;
  const executar: Executor = () => (chamadas++, nunca());
  await publicarRespostas(sb as unknown as SupabaseClient, executar, AGORA, 1, { prazoChamadaMs: 20 });
  const clique = await publicarRespostas(sb as unknown as SupabaseClient, ok, AGORA, 1, { ids: ["r1"] });
  assert.equal(clique.publicadas, 0);
  assert.equal(clique.motivos[0], "envio anterior incerto: conferir no perfil e no histórico antes de reenviar");
  assert.equal(chamadas, 1);
});

test("D2: foto enviada e estado não gravado: não reenvia e fica para conferência", async () => {
  const sb = fakeSupabase({ midias: [foto("m1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1] }, { "midias.update": "conexão caiu" });
  let chamadas = 0;
  const executar: Executor = async () => (chamadas++, { successful: true });

  const primeira = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA);
  assert.equal(chamadas, 1);
  assert.equal(primeira.publicadas, 1);
  assert.equal(primeira.falhas, 1);
  assert.match(primeira.motivos[0], /estado não foi gravado \(conexão caiu\)/);

  const segunda = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA);
  assert.equal(chamadas, 1, "não reenvia: a criação de mídia não é idempotente");
  assert.match(segunda.avisos.join(" "), /envio incerto/);
});

test("D2: resposta enviada e estado não gravado: não reenvia e fica para conferência", async () => {
  const sb = fakeSupabase(
    { conteudos: [resposta("r1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1], alertas_avaliacao: [] },
    { "conteudos.update": "conexão caiu" },
  );
  let chamadas = 0;
  const executar: Executor = async () => (chamadas++, { successful: true });

  const primeira = await publicarRespostas(sb as unknown as SupabaseClient, executar, AGORA);
  assert.equal(chamadas, 1);
  assert.equal(primeira.falhas, 1);
  assert.match(primeira.motivos[0], /estado não foi gravado \(conexão caiu\)/);

  const segunda = await publicarRespostas(sb as unknown as SupabaseClient, executar, AGORA);
  assert.equal(chamadas, 1, "não reenvia na rodada seguinte");
  assert.match(segunda.avisos.join(" "), /envio incerto/);
});

test("D2: se nem a marca do envio incerto grava, o aviso diz que o item pode sair de novo", async () => {
  const sb = fakeSupabase(
    { midias: [foto("m1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1] },
    { "midias.update": "conexão caiu", "historico.insert": "disco cheio" },
  );
  const r = await publicarFotos(sb as unknown as SupabaseClient, ok, AGORA);
  assert.equal(r.falhas, 1);
  assert.match(r.avisos.join(" "), /envio incerto sem registro no histórico \(disco cheio\): o item pode sair de novo na próxima rodada/);
});

test("T2: a rodada para quando o prazo estoura e registra o que ficou", async () => {
  const sb = fakeSupabase({ midias: [foto("m1"), foto("m2")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1] });
  let chamadas = 0;
  const executar: Executor = async () => {
    chamadas += 1;
    await new Promise((r) => setTimeout(r, 40));
    return { successful: true };
  };
  const r = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA, 10, { prazo: Date.now() + 20 });
  assert.equal(chamadas, 1, "a segunda foto não é tentada");
  assert.equal(r.publicadas, 1);
  assert.match(r.avisos[0], /Tempo da rodada esgotado: 1 foto\(s\) não tentada\(s\) ficam para a próxima rodada/);
});

test("T2: prazo já vencido não envia nada, em respostas", async () => {
  const sb = fakeSupabase({ conteudos: [resposta("r1")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1], alertas_avaliacao: [] });
  let chamadas = 0;
  const r = await publicarRespostas(sb as unknown as SupabaseClient, async () => (chamadas++, { successful: true }), AGORA, 20, { prazo: Date.now() - 1 });
  assert.equal(chamadas, 0);
  assert.match(r.avisos[0], /Tempo da rodada esgotado: 1 resposta\(s\)/);
});

test("T2: a importação do Drive para no prazo, sem listar as pastas", async () => {
  const sb = fakeSupabase({ clientes: [{ id: "c1", drive_pasta_id: "pasta1" }] });
  let chamadas = 0;
  const r = await importarDoDrive(sb as unknown as SupabaseClient, async () => (chamadas++, { successful: true }), "conn_drive", AGORA, {
    prazo: Date.now() - 1,
  });
  assert.equal(chamadas, 0);
  assert.equal(r.importadas, 0);
  assert.match(r.avisos[0], /Tempo da rodada esgotado/);
});

test("T3: busca de arquivos do Drive sem resposta no prazo vira falha, e a rodada segue com a próxima pasta", async () => {
  const sb = fakeSupabase({ clientes: [{ id: "c1", drive_pasta_id: "pasta1" }, { id: "c2", drive_pasta_id: "pasta2" }] });
  const r = await importarDoDrive(sb as unknown as SupabaseClient, nunca, "conn_drive", AGORA, { prazoChamadaMs: 20 });
  assert.equal(r.falhas, 2);
  assert.match(r.motivos[0], /sem resposta do Google em 20 ms/);
});

test("T3: download do Drive sem resposta no prazo vira falha e não trava a rodada", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = ((_: unknown, init?: RequestInit) =>
    new Promise((_, rejeita) => {
      const sinal = init?.signal;
      sinal?.addEventListener("abort", () => rejeita(sinal.reason));
    })) as typeof fetch;
  // O timer do AbortSignal não segura o processo; este mantém o teste vivo até o prazo estourar
  const vivo = setTimeout(() => {}, 5_000);
  try {
    const sb = fakeSupabase({ clientes: [{ id: "c1", drive_pasta_id: "pasta1" }] });
    const r = await importarDoDrive(sb as unknown as SupabaseClient, executarDrive(), "conn_drive", AGORA, { prazoDownloadMs: 20 });
    assert.equal(r.falhas, 1);
    assert.match(r.motivos[0], /download sem resposta em 20 ms ou interrompido/);
    assert.equal(sb.storage.subidos.length, 0);
  } finally {
    clearTimeout(vivo);
    globalThis.fetch = original;
  }
});

test("Drive: falha ao gravar o arquivo aparece como motivo, e nada é cadastrado", async () => {
  await comDownload(async () => {
    const sb = fakeSupabase({ clientes: [{ id: "c1", drive_pasta_id: "pasta1" }] }, { "storage.upload": "bucket cheio" });
    const r = await importarDoDrive(sb as unknown as SupabaseClient, executarDrive(), "conn_drive", AGORA);
    assert.equal(r.falhas, 1);
    assert.equal(r.motivos[0], "gravação do arquivo falhou (bucket cheio)");
    assert.ok(!sb.gravacoes.some((g) => g.tabela === "midias"));
  });
});

test("Drive: logo, capa e foto de perfil nunca entram na galeria, mesmo com formato e tamanho válidos", async () => {
  await comDownload(async () => {
    const sb = fakeSupabase({ clientes: [{ id: "c1", drive_pasta_id: "pasta1" }] });
    const comLogo: Executor = async (slug) =>
      slug === SLUG_LISTAR_DRIVE
        ? { successful: true, data: { files: [{ id: "f9", name: "logo-cliente.png", mimeType: "image/png", size: "48000" }] } }
        : { successful: true, data: { downloaded_file_content: { s3url: "https://s3.exemplo/f9" } } };
    const r = await importarDoDrive(sb as unknown as SupabaseClient, comLogo, "conn_drive", AGORA);
    assert.equal(r.importadas, 0);
    assert.ok(r.avisos.some((a) => a.includes("logo-cliente.png") && a.includes("Recusada")));
    assert.ok(!sb.gravacoes.some((g) => g.tabela === "midias"));
  });
});

test("Drive: pasta sem imagens não consulta o banco e não conta como falha", async () => {
  const sb = fakeSupabase({ clientes: [{ id: "c1", drive_pasta_id: "pasta1" }] }, { "midias.select": "não deveria consultar" });
  const vazia: Executor = async () => ({ successful: true, data: { files: [] } });
  const r = await importarDoDrive(sb as unknown as SupabaseClient, vazia, "conn_drive", AGORA);
  assert.equal(r.falhas, 0);
  assert.equal(r.importadas, 0);
});

test("Drive: foto importada fica pendente; a rotina não envia, e só o clique 'Publicar agora' envia", async () => {
  await comDownload(async () => {
    const sb = fakeSupabase({
      midias: [foto("painel")],
      clientes: [{ ...CLIENTE_C1, drive_pasta_id: "pasta1" }],
      gbp_conexoes: [CONEXAO_C1],
    });
    let envios = 0;
    const executar: Executor = async () => (envios++, { successful: true });

    // 1) a foto cadastrada pela equipe sai na rotina, como antes
    const rotina1 = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA);
    assert.equal(rotina1.publicadas, 1);
    assert.equal(envios, 1);

    // 2) o Drive traz uma foto nova: entra na fila como pendente
    const importou = await importarDoDrive(sb as unknown as SupabaseClient, executarDrive(), "conn_drive", AGORA);
    assert.equal(importou.importadas, 1);
    const doDrive = sb.tabelas.midias.find((m) => m.criado_por === ORIGEM_DRIVE);
    assert.ok(doDrive, "a foto do Drive foi cadastrada com a origem drive");
    assert.equal(doDrive.status, "na_fila");
    assert.equal(doDrive.categoria, "ADDITIONAL");

    // 3) a rotina não envia a foto do Drive
    const rotina2 = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA);
    assert.equal(envios, 1, "a foto do Drive não sai sem aprovação");
    assert.equal(rotina2.falhas, 0);
    assert.equal(rotina2.publicadas, 0);

    // 4) o clique da equipe, com id, envia
    const clique = await publicarFotos(sb as unknown as SupabaseClient, executar, AGORA, 1, { ids: [String(doDrive.id)], explicito: true });
    assert.equal(clique.publicadas, 1);
    assert.equal(envios, 2);
  });
});

test("S3: falhasDaRodada lista itens pulados, avisos e Drive sem conexão; rodada limpa não gera linhas", () => {
  assert.deepEqual(
    falhasDaRodada({
      drive: { ok: true, valor: { motivo: "Falta COMPOSIO_DRIVE_CONEXAO_ID.", falha: true } },
      respostas: { ok: true, valor: { publicadas: 0, puladas: 3, falhas: 0, motivos: [], avisos: [] } },
      fotos: {
        ok: true,
        valor: { publicadas: 1, puladas: 0, falhas: 0, motivos: [], avisos: ["Tempo da rodada esgotado: 2 foto(s) não tentada(s) ficam para a próxima rodada."] },
      },
    }),
    [
      "drive: Falta COMPOSIO_DRIVE_CONEXAO_ID.",
      "respostas: 3 item(ns) pulado(s) sem conexão ou conta do Google",
      "fotos: Tempo da rodada esgotado: 2 foto(s) não tentada(s) ficam para a próxima rodada.",
    ],
  );
  assert.deepEqual(
    falhasDaRodada({
      fotos: { ok: true, valor: { publicadas: 2, puladas: 0, falhas: 0, motivos: [], avisos: [] } },
      concorrencia: { ok: true, valor: { motivo: "Só roda na segunda-feira." } },
    }),
    [],
  );
});

test("S4: itens sem conta do Google são pulados e reportados, sem tampar a resposta nova", async () => {
  const travadas = Array.from({ length: 25 }, (_, i) => resposta(`t${i}`, { cliente_id: "sem-conta", review_id: `rt${i}` }));
  const sb = fakeSupabase({
    conteudos: [...travadas, resposta("nova")],
    clientes: [CLIENTE_C1, { id: "sem-conta", nome: "Sem conta", gbp_location: "locations/9" }],
    gbp_conexoes: [CONEXAO_C1],
    alertas_avaliacao: [],
  });
  let enviados = 0;
  const executar: Executor = async () => (enviados++, { successful: true });
  const r = await publicarRespostas(sb as unknown as SupabaseClient, executar, AGORA);
  assert.equal(enviados, 1, "a resposta nova sai mesmo com 25 travadas na frente");
  assert.equal(r.publicadas, 1);
  assert.equal(r.puladas, 25);
  assert.match(falhasDaRodada({ respostas: { ok: true, valor: r } })[0], /^respostas: 25 item\(ns\) pulado\(s\)/);
});

test("S4: fotos de capa paradas na fila não tampam as fotos da galeria", async () => {
  const paradas = Array.from({ length: 25 }, (_, i) => foto(`cap${i}`, { categoria: "COVER" }));
  const sb = fakeSupabase({ midias: [...paradas, foto("galeria")], clientes: [CLIENTE_C1], gbp_conexoes: [CONEXAO_C1] });
  let enviados = 0;
  const r = await publicarFotos(sb as unknown as SupabaseClient, async () => (enviados++, { successful: true }), AGORA);
  assert.equal(enviados, 1);
  assert.equal(r.publicadas, 1);
});
