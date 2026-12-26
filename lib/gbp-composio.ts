// Ponte entre o Composio e o painel. O Composio fala com a API do Google Business Profile usando a conta
// que o cliente autorizou; aqui só montamos a chamada e convertemos a resposta para as colunas do banco.
import { Composio } from "@composio/core";
import { METRICAS_GBP, type DiaGbp, type IntervaloDatas, type MetricaGbp } from "./gbp.ts";
import {
  CAMPOS_LOCAL_GOOGLE,
  SLUG_ATRIBUTOS_GOOGLE,
  SLUG_AVALIACOES_GOOGLE,
  SLUG_LOCAL_GOOGLE,
  SLUG_MIDIAS_GOOGLE,
  mensagemDoErro,
  type AtributoGoogle,
  type AvaliacaoGoogle,
  type LocalGoogle,
  type MidiaGoogle,
} from "./espelho-gbp.ts";
import type { Executor } from "./gbp-publicar.ts";

type RespostaComposio = { successful: boolean; data: unknown; error: string | null };

// Sucesso sem corpo ou erro sem texto viram mensagem com contexto. Usa `||` (não `??`) para que erro vazio também caia no padrão.
export function corpoDaResposta<T extends object>(r: RespostaComposio, rotulo: string): T {
  if (!r.successful) throw new Error(`Composio recusou a leitura ${rotulo}: ${r.error || "sem detalhe"}`);
  if (!r.data || typeof r.data !== "object") throw new Error(`Composio devolveu a leitura ${rotulo} sem corpo`);
  return r.data as T;
}

// Dono da conexão no Composio. Com connectedAccountId, a chamada exige o usuário dono: 'default' não serve
// para a conexão do painel. O SDK esconde esse campo na resposta, então lemos da API crua (user_id).
// A busca é direta pelo id: a listagem traz uma página e, sem filtro, só as conexões privadas.
// Erro de HTTP: 404 vira "não encontrada". Os outros trazem o status e o id da conexão. O texto original fica no fim,
// então o mapeamento de motivoDaFalha ("invalid api key") ainda vale.
export async function usuarioDaConexao(composio: Composio, conexaoId: string): Promise<string> {
  const conexao = await composio
    .getClient()
    .connectedAccounts.retrieve(conexaoId)
    .catch((e: unknown) => {
      const status = (e as { status?: number } | null)?.status;
      if (status === 404) throw new Error(`conexão ${conexaoId} não encontrada no Composio`);
      throw new Error(`não foi possível consultar a conexão ${conexaoId} no Composio${status ? ` (HTTP ${status})` : ""}: ${mensagemDoErro(e)}`);
    });
  if (!conexao.user_id) throw new Error(`conexão ${conexaoId} sem usuário dono na API`);
  return conexao.user_id;
}

// O Composio exige a versão do toolkit em chamadas manuais, e a versão não está fixada no código.
// As leituras já foram conferidas na API atual, então pedem a versão corrente. As escritas (publicar resposta e foto)
// não usam esta opção: continuam barradas pelo Composio até a versão ser fixada.
export const SLUG_METRICAS_DIARIAS = "GOOGLE_BUSINESS_PROFILE_GET_DAILY_METRICS";

// Cliente do Composio. A chave vem de COMPOSIO_API_KEY, cadastrada na Vercel; nunca fica no código.
export function clienteComposio(): Composio {
  const chave = process.env.COMPOSIO_API_KEY?.trim(); // o espaço colado no painel da Vercel também derruba a chave
  if (!chave) throw new Error("COMPOSIO_API_KEY não configurada");
  return new Composio({ apiKey: chave });
}

// Argumentos da chamada de métricas diárias para um local (`locations/123`).
export function argumentosMetricas(locationName: string, intervalo: IntervaloDatas) {
  return {
    location_name: locationName,
    daily_metrics: [...METRICAS_GBP],
    start_date: intervalo.inicio,
    end_date: intervalo.fim,
  };
}

type DataGoogle = { day: number; month: number; year: number };
export type RespostaMetricasComposio = {
  metric_time_series?: { daily_metric: MetricaGbp | string; dated_values?: { date: DataGoogle; value: string | null }[] }[];
};
export type ValoresDia = Partial<Record<keyof Omit<DiaGbp, "dia">, number>>;

const pad = (n: number) => String(n).padStart(2, "0");

// Coluna do painel para cada métrica do Google.
const COLUNA: Partial<Record<MetricaGbp, keyof Omit<DiaGbp, "dia">>> = {
  BUSINESS_IMPRESSIONS_DESKTOP_MAPS: "mapsPc",
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: "mapsCel",
  BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: "buscaPc",
  BUSINESS_IMPRESSIONS_MOBILE_SEARCH: "buscaCel",
  CALL_CLICKS: "ligacoes",
  WEBSITE_CLICKS: "cliquesSite",
  BUSINESS_DIRECTION_REQUESTS: "rotas",
  BUSINESS_BOOKINGS: "reservas",
};
// Nome da coluna em desempenho_diario
const COLUNA_BANCO: Record<keyof Omit<DiaGbp, "dia">, string> = {
  mapsPc: "maps_pc",
  buscaPc: "busca_pc",
  mapsCel: "maps_cel",
  buscaCel: "busca_cel",
  ligacoes: "ligacoes",
  cliquesSite: "cliques_site",
  rotas: "rotas",
  reservas: "reservas",
};

// Executa a leitura de métricas pela conta do cliente no Composio. Devolve a resposta como veio do Google.
export async function lerMetricasDiarias(
  composio: Composio,
  connectedAccountId: string,
  usuario: string,
  locationName: string,
  intervalo: IntervaloDatas,
): Promise<RespostaMetricasComposio> {
  const r = await composio.tools.execute(SLUG_METRICAS_DIARIAS, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: argumentosMetricas(locationName, intervalo),
  });
  return corpoDaResposta<RespostaMetricasComposio>(r as RespostaComposio, "de métricas");
}

// Lê o local pela conta do cliente: título, categorias, endereço, telefone, site e horário. Só leitura.
export async function lerLocalGoogle(composio: Composio, connectedAccountId: string, usuario: string, localId: string): Promise<LocalGoogle> {
  const r = await composio.tools.execute(SLUG_LOCAL_GOOGLE, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: { location_name: localId, read_mask: CAMPOS_LOCAL_GOOGLE },
  });
  const local = corpoDaResposta<LocalGoogle>(r as RespostaComposio, "do local");
  // Sem o nome do recurso a resposta não é um local. Gravar assim apagaria telefone, endereço, site e horário guardados.
  if (typeof local.name !== "string" || !local.name.trim()) throw new Error("Google devolveu o local sem identificação");
  return local;
}

// Mídias do perfil (capa, fachada e fotos) pela conta do cliente. Só leitura.
// TODO(paginação): a chamada pede uma página só (page_size 2500). Se o Google tiver mais mídias, a lista sai cortada.
// Falta confirmar o nome do campo de paginação no schema do Composio (não achado em node_modules/@composio).
// Não chutar o nome: quando for confirmado, buscar as páginas seguintes aqui.
export async function lerMidiasGoogle(composio: Composio, connectedAccountId: string, usuario: string, nomeLocal: string): Promise<MidiaGoogle[]> {
  const r = await composio.tools.execute(SLUG_MIDIAS_GOOGLE, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: { location_name: nomeLocal, source: "MERCHANT", page_size: 2500 },
  });
  if (!r.successful) throw new Error(`Composio recusou a leitura das mídias: ${r.error || "sem detalhe"}`);
  const dados = r.data as { media_items?: MidiaGoogle[] | null };
  return dados.media_items ?? [];
}

// Atributos marcados pelo cliente (fonte MERCHANT, a mesma que o painel mostra). Só leitura.
export async function lerAtributosGoogle(composio: Composio, connectedAccountId: string, usuario: string, localId: string): Promise<AtributoGoogle[]> {
  const r = await composio.tools.execute(SLUG_ATRIBUTOS_GOOGLE, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: { location_name: localId, source: "MERCHANT" },
  });
  if (!r.successful || !r.data) throw new Error(`Composio recusou a leitura dos atributos: ${r.error || "resposta vazia"}`);
  const dados = r.data as { attributes?: AtributoGoogle[] | null };
  return dados.attributes ?? [];
}

// Primeira página das avaliações (até 50, as mais recentes), com a média e o total do perfil. Só leitura.
// TODO(paginação): se total_review_count for maior que a quantidade de reviews devolvida, a lista está cortada.
// Falta confirmar no schema do Composio o nome do campo de paginação (não achado em node_modules/@composio).
// Não chutar o nome: quando for confirmado, buscar as páginas seguintes aqui.
export async function lerAvaliacoesGoogle(
  composio: Composio,
  connectedAccountId: string,
  usuario: string,
  nomeLocal: string,
): Promise<{ reviews: AvaliacaoGoogle[]; media: number | null; total: number }> {
  const r = await composio.tools.execute(SLUG_AVALIACOES_GOOGLE, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: { location_name: nomeLocal, page_size: 50, order_by: "updateTime desc" },
  });
  if (!r.successful || !r.data) throw new Error(`Composio recusou a leitura das avaliações: ${r.error || "resposta vazia"}`);
  const dados = r.data as { reviews?: AvaliacaoGoogle[] | null; average_rating?: number | null; total_review_count?: number | null };
  return { reviews: dados.reviews ?? [], media: dados.average_rating ?? null, total: dados.total_review_count ?? 0 };
}

// --- Métricas diárias: só o que o Google devolveu é gravado. Dia ou métrica sem número não vira zero.

// Devolve só os valores que vieram (por dia e por métrica) e quais métricas apareceram na resposta.
export function valoresDiarios(
  resposta: RespostaMetricasComposio,
  intervalo: IntervaloDatas,
): { porDia: Map<string, ValoresDia>; recebidas: Set<MetricaGbp> } {
  const porDia = new Map<string, ValoresDia>();
  const recebidas = new Set<MetricaGbp>();
  for (const serie of resposta.metric_time_series ?? []) {
    const metrica = serie.daily_metric as MetricaGbp;
    const coluna = COLUNA[metrica];
    if (!coluna) continue;
    recebidas.add(metrica);
    for (const ponto of serie.dated_values ?? []) {
      if (!ponto.date) continue;
      const iso = `${ponto.date.year}-${pad(ponto.date.month)}-${pad(ponto.date.day)}`;
      if (iso < intervalo.inicio || iso > intervalo.fim) continue; // AAAA-MM-DD compara como texto
      if (ponto.value === null || ponto.value === undefined || ponto.value === "") continue; // null = sem dado, não zero
      const n = Number(ponto.value);
      if (!Number.isFinite(n) || n < 0) continue;
      const linha = porDia.get(iso) ?? {};
      linha[coluna] = n;
      porDia.set(iso, linha);
    }
  }
  return { porDia, recebidas };
}

// O upsert do PostgREST usa as mesmas colunas em todas as linhas de um lote; por isso agrupa por conjunto de colunas.
// Coluna que não veio fica fora do lote, então o valor guardado dela não é tocado.
export function linhasParaGravar(porDia: Map<string, ValoresDia>, clienteId: string, agora: string): Record<string, unknown>[][] {
  const grupos = new Map<string, Record<string, unknown>[]>();
  for (const [dia, valores] of porDia) {
    const linha: Record<string, unknown> = { cliente_id: clienteId, dia, atualizado_em: agora };
    for (const [campo, valor] of Object.entries(valores)) linha[COLUNA_BANCO[campo as keyof typeof COLUNA_BANCO]] = valor;
    const chave = Object.keys(linha).sort().join(",");
    grupos.set(chave, [...(grupos.get(chave) ?? []), linha]);
  }
  return [...grupos.values()];
}

// Resposta sem nenhuma série conhecida não é "zero dias": é leitura que não veio. Não grava nada.
export function exigirMetricas(recebidas: Set<MetricaGbp>): void {
  if (recebidas.size === 0) throw new Error("Google não devolveu nenhuma métrica do período");
}

// Colunas de métricas que o Google não devolveu nesta leitura (nomes do banco).
export function metricasFaltando(recebidas: Set<MetricaGbp>): string[] {
  return METRICAS_GBP.filter((m) => COLUNA[m] && !recebidas.has(m)).map((m) => COLUNA_BANCO[COLUNA[m]!]);
}

// Tipo mínimo do Supabase que esta função usa (o dublê implementa só isto).
export type SbLeitura = {
  from(tabela: string): {
    upsert(linhas: Record<string, unknown>[], opcoes: { onConflict: string }): PromiseLike<{ error: { message: string } | null }>;
    update(valores: Record<string, unknown>): { eq(coluna: string, valor: string): PromiseLike<{ error: { message: string } | null }> };
  };
};

// Núcleo da rota: valida, grava por lote e atualiza o estado da conexão. O retorno diz quantos dias tiveram número.
export async function gravarLeituraDiaria(
  sb: SbLeitura,
  clienteId: string,
  resposta: RespostaMetricasComposio,
  intervalo: IntervaloDatas,
  agora: string = new Date().toISOString(),
): Promise<{ ok: true; dias: number; faltam: string[] }> {
  const { porDia, recebidas } = valoresDiarios(resposta, intervalo);
  exigirMetricas(recebidas);
  for (const lote of linhasParaGravar(porDia, clienteId, agora)) {
    const { error } = await sb.from("desempenho_diario").upsert(lote, { onConflict: "cliente_id,dia" });
    if (error) throw new Error(`Não foi possível gravar: ${error.message}`);
  }
  const faltam = metricasFaltando(recebidas);
  // Só leitura completa atualiza a "última leitura". Leitura parcial registra o que faltou e mantém a data anterior.
  const estado = faltam.length === 0 ? { ultima_leitura: agora, ultimo_erro: null } : { ultimo_erro: `Google não trouxe: ${faltam.join(", ")}` };
  const { error } = await sb.from("gbp_conexoes").update(estado).eq("cliente_id", clienteId);
  if (error) console.error("gbp_conexoes (leitura):", error.message);
  return { ok: true, dias: porDia.size, faltam };
}

// Executor das escritas, da leitura do Drive e da busca de concorrentes. Quando a ação usa uma conexão, o dono
// (userId) vem da API, como nas leituras. dangerouslySkipVersionCheck: o painel não fixa versão de toolkit,
// então o Composio não exige a variável COMPOSIO_TOOLKIT_VERSION_*. Quem lê a resposta precisa conferir os campos.
export function executorDoComposio(composio: Composio): Executor {
  const donos = new Map<string, Promise<string>>();
  return (slug, args) => {
    const conexao = args.connectedAccountId;
    if (!conexao) return composio.tools.execute(slug, { arguments: args.arguments, dangerouslySkipVersionCheck: true });
    let dono = donos.get(conexao);
    if (!dono) {
      dono = usuarioDaConexao(composio, conexao);
      donos.set(conexao, dono);
    }
    return dono.then((userId) =>
      composio.tools.execute(slug, { connectedAccountId: conexao, userId, arguments: args.arguments, dangerouslySkipVersionCheck: true }),
    );
  };
}
