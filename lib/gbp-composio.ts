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
  type AtributoGoogle,
  type AvaliacaoGoogle,
  type LocalGoogle,
  type MidiaGoogle,
} from "./espelho-gbp.ts";
import type { Executor } from "./gbp-publicar.ts";

// Dono da conexão no Composio. Com connectedAccountId, a chamada exige o usuário dono: 'default' não serve
// para a conexão do painel. O SDK esconde esse campo na resposta, então lemos da API crua (user_id).
// A busca é direta pelo id: a listagem traz uma página e, sem filtro, só as conexões privadas.
export async function usuarioDaConexao(composio: Composio, conexaoId: string): Promise<string> {
  const conexao = await composio
    .getClient()
    .connectedAccounts.retrieve(conexaoId)
    .catch((e: unknown) => {
      if ((e as { status?: number } | null)?.status === 404) throw new Error(`conexão ${conexaoId} não encontrada no Composio`);
      throw e;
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

// Uma linha por dia do intervalo. Dias sem valor (a API manda null) saem como zero.
export function extrairDiario(resposta: RespostaMetricasComposio, intervalo: IntervaloDatas): DiaGbp[] {
  const dias: string[] = [];
  for (let t = Date.parse(intervalo.inicio); t <= Date.parse(intervalo.fim); t += 86_400_000) {
    const d = new Date(t);
    dias.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`);
  }

  const linhas = new Map<string, DiaGbp>(
    dias.map((dia) => [
      dia,
      { dia, mapsPc: 0, mapsCel: 0, buscaPc: 0, buscaCel: 0, ligacoes: 0, cliquesSite: 0, rotas: 0, reservas: 0 },
    ]),
  );

  for (const serie of resposta.metric_time_series ?? []) {
    const coluna = COLUNA[serie.daily_metric as MetricaGbp];
    if (!coluna) continue;
    for (const ponto of serie.dated_values ?? []) {
      const iso = `${ponto.date.year}-${pad(ponto.date.month)}-${pad(ponto.date.day)}`;
      const linha = linhas.get(iso);
      if (linha) linha[coluna] = Number(ponto.value ?? 0);
    }
  }

  return dias.map((dia) => linhas.get(dia)!);
}

// Executa a leitura de métricas pela conta do cliente no Composio e devolve uma linha por dia.
export async function lerMetricasDiarias(
  composio: Composio,
  connectedAccountId: string,
  usuario: string,
  locationName: string,
  intervalo: IntervaloDatas,
): Promise<DiaGbp[]> {
  const r = await composio.tools.execute(SLUG_METRICAS_DIARIAS, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: argumentosMetricas(locationName, intervalo),
  });
  if (!r.successful) throw new Error(`Composio recusou a leitura: ${r.error ?? "erro sem detalhe"}`);
  return extrairDiario(r.data as RespostaMetricasComposio, intervalo);
}

// Lê o local pela conta do cliente: título, categorias, endereço, telefone, site e horário. Só leitura.
export async function lerLocalGoogle(composio: Composio, connectedAccountId: string, usuario: string, localId: string): Promise<LocalGoogle> {
  const r = await composio.tools.execute(SLUG_LOCAL_GOOGLE, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: { location_name: localId, read_mask: CAMPOS_LOCAL_GOOGLE },
  });
  if (!r.successful) throw new Error(`Composio recusou a leitura do local: ${r.error ?? "erro sem detalhe"}`);
  return r.data as LocalGoogle;
}

// Mídias do perfil (capa, fachada e fotos) pela conta do cliente. Uma página, com até 2500 itens. Só leitura.
export async function lerMidiasGoogle(composio: Composio, connectedAccountId: string, usuario: string, nomeLocal: string): Promise<MidiaGoogle[]> {
  const r = await composio.tools.execute(SLUG_MIDIAS_GOOGLE, {
    connectedAccountId,
    dangerouslySkipVersionCheck: true, // leitura (ver comentário acima)
    userId: usuario,
    arguments: { location_name: nomeLocal, source: "MERCHANT", page_size: 2500 },
  });
  if (!r.successful) throw new Error(`Composio recusou a leitura das mídias: ${r.error ?? "erro sem detalhe"}`);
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
  if (!r.successful || !r.data) throw new Error(`Composio recusou a leitura dos atributos: ${r.error ?? "resposta vazia"}`);
  const dados = r.data as { attributes?: AtributoGoogle[] | null };
  return dados.attributes ?? [];
}

// Primeira página das avaliações (até 50, as mais recentes), com a média e o total do perfil. Só leitura.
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
  if (!r.successful || !r.data) throw new Error(`Composio recusou a leitura das avaliações: ${r.error ?? "resposta vazia"}`);
  const dados = r.data as { reviews?: AvaliacaoGoogle[] | null; average_rating?: number | null; total_review_count?: number | null };
  return { reviews: dados.reviews ?? [], media: dados.average_rating ?? null, total: dados.total_review_count ?? 0 };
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
