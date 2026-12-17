// Ponte entre o Composio e o painel. O Composio fala com a API do Google Business Profile usando a conta
// que o cliente autorizou; aqui só montamos a chamada e convertemos a resposta para as colunas do banco.
import { Composio } from "@composio/core";
import { METRICAS_GBP, type DiaGbp, type IntervaloDatas, type MetricaGbp } from "./gbp.ts";

export const SLUG_METRICAS_DIARIAS = "GOOGLE_BUSINESS_PROFILE_GET_DAILY_METRICS";

// Cliente do Composio. A chave vem de COMPOSIO_API_KEY, cadastrada na Vercel; nunca fica no código.
export function clienteComposio(): Composio {
  const chave = process.env.COMPOSIO_API_KEY;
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
  locationName: string,
  intervalo: IntervaloDatas,
): Promise<DiaGbp[]> {
  const r = await composio.tools.execute(SLUG_METRICAS_DIARIAS, {
    connectedAccountId,
    arguments: argumentosMetricas(locationName, intervalo),
  });
  if (!r.successful) throw new Error(`Composio recusou a leitura: ${r.error ?? "erro sem detalhe"}`);
  return extrairDiario(r.data as RespostaMetricasComposio, intervalo);
}
