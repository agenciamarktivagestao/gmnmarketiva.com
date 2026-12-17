// Leitura diária do Perfil da Empresa no Google. A chamada à API passa pelo Composio (ver gbp-composio.ts).

// Métricas diárias lidas do perfil. A ordem não importa; o mapeamento para colunas fica em gbp-composio.ts.
export const METRICAS_GBP = [
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "CALL_CLICKS",
  "WEBSITE_CLICKS",
  "BUSINESS_DIRECTION_REQUESTS",
  "BUSINESS_BOOKINGS",
] as const;

export type MetricaGbp = (typeof METRICAS_GBP)[number];

// Mesmos campos da tabela `desempenho_diario`, para gravar sem conversão.
export type DiaGbp = {
  dia: string; // AAAA-MM-DD
  mapsPc: number;
  mapsCel: number;
  buscaPc: number;
  buscaCel: number;
  ligacoes: number;
  cliquesSite: number;
  rotas: number;
  reservas: number;
};

export type IntervaloDatas = { inicio: string; fim: string }; // AAAA-MM-DD

// Janela que a rotina lê: termina três dias antes de hoje (o Google demora para fechar o dia) e cobre `dias` dias.
// A data de hoje é a de Brasília, igual ao resto do painel.
export function janelaSincronia(agora: Date, dias = 30): IntervaloDatas {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora); // AAAA-MM-DD
  const fim = new Date(`${hoje}T00:00:00Z`);
  fim.setUTCDate(fim.getUTCDate() - 3);
  const inicio = new Date(fim);
  inicio.setUTCDate(inicio.getUTCDate() - (dias - 1));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { inicio: iso(inicio), fim: iso(fim) };
}
