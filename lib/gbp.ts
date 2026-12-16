// Integração direta com as APIs do Google Business Profile (sem o Windsor).
// Este módulo só monta URLs e interpreta respostas. Não faz chamadas de rede sozinho:
// quem chama passa o `fetch`, o que deixa os testes sem acesso à internet.
// Os nomes de métricas e o formato da resposta seguem a documentação da Business Profile Performance API.
// Conferir com uma resposta real antes de confiar nos números em produção.

export const ESCOPO_GBP = "https://www.googleapis.com/auth/business.manage";

// Métricas diárias pedidas à API. Cada uma vira um campo em `DiaGbp`.
export const METRICAS_GBP = [
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "CALL_CLICKS",
  "BUSINESS_DIRECTION_REQUESTS",
  "WEBSITE_CLICKS",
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

export type ParametrosOAuth = {
  clientId: string;
  redirectUri: string;
  estado: string; // token aleatório, para checar o retorno e evitar CSRF
};

// URL para a equipe autorizar a conta que vai operar o perfil. `access_type=offline` gera o refresh token.
export function urlAutorizacao({ clientId, redirectUri, estado }: ParametrosOAuth): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", ESCOPO_GBP);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", estado);
  return url.toString();
}

// Intervalo de datas no formato que a API pede: ano, mês e dia separados.
export type IntervaloDatas = { inicio: string; fim: string }; // AAAA-MM-DD

function partesData(iso: string) {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return { ano, mes, dia };
}

// Monta a chamada que devolve as métricas diárias de um local (`locations/123...`).
export function urlMetricasDiarias(locationName: string, intervalo: IntervaloDatas): string {
  const base = `https://businessprofileperformance.googleapis.com/v1/${locationName}:fetchMultiDailyMetricsTimeSeries`;
  const url = new URL(base);
  for (const metrica of METRICAS_GBP) url.searchParams.append("dailyMetrics", metrica);
  const ini = partesData(intervalo.inicio);
  const fim = partesData(intervalo.fim);
  url.searchParams.set("dailyRange.startDate.year", String(ini.ano));
  url.searchParams.set("dailyRange.startDate.month", String(ini.mes));
  url.searchParams.set("dailyRange.startDate.day", String(ini.dia));
  url.searchParams.set("dailyRange.endDate.year", String(fim.ano));
  url.searchParams.set("dailyRange.endDate.month", String(fim.mes));
  url.searchParams.set("dailyRange.endDate.day", String(fim.dia));
  return url.toString();
}

type DatedValue = { date: { year: number; month: number; day: number }; value?: string };
type SerieDiaria = { dailyMetric: MetricaGbp; timeSeries?: { datedValues?: DatedValue[] } };
export type RespostaMetricas = {
  multiDailyMetricTimeSeries?: { dailyMetricTimeSeries?: SerieDiaria[] }[];
};

const pad = (n: number) => String(n).padStart(2, "0");

// Transforma a resposta da API em uma linha por dia. Dias sem valor saem zerados,
// para o painel saber que o dia foi lido. A API omite `value` quando a métrica é zero.
export function extrairDiario(resposta: RespostaMetricas, intervalo: IntervaloDatas): DiaGbp[] {
  const porDia = new Map<string, Record<MetricaGbp, number>>();

  const dias = [] as string[];
  for (let t = Date.parse(intervalo.inicio); t <= Date.parse(intervalo.fim); t += 86_400_000) {
    const d = new Date(t);
    const iso = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    dias.push(iso);
    porDia.set(iso, Object.fromEntries(METRICAS_GBP.map((m) => [m, 0])) as Record<MetricaGbp, number>);
  }

  for (const bloco of resposta.multiDailyMetricTimeSeries ?? []) {
    for (const serie of bloco.dailyMetricTimeSeries ?? []) {
      for (const ponto of serie.timeSeries?.datedValues ?? []) {
        const iso = `${ponto.date.year}-${pad(ponto.date.month)}-${pad(ponto.date.day)}`;
        const linha = porDia.get(iso);
        if (!linha || !(serie.dailyMetric in linha)) continue;
        linha[serie.dailyMetric] = Number(ponto.value ?? 0);
      }
    }
  }

  return dias.map((dia) => {
    const l = porDia.get(dia)!;
    return {
      dia,
      mapsPc: l.BUSINESS_IMPRESSIONS_DESKTOP_MAPS,
      mapsCel: l.BUSINESS_IMPRESSIONS_MOBILE_MAPS,
      buscaPc: l.BUSINESS_IMPRESSIONS_DESKTOP_SEARCH,
      buscaCel: l.BUSINESS_IMPRESSIONS_MOBILE_SEARCH,
      ligacoes: l.CALL_CLICKS,
      cliquesSite: l.WEBSITE_CLICKS,
      rotas: l.BUSINESS_DIRECTION_REQUESTS,
      reservas: l.BUSINESS_BOOKINGS,
    };
  });
}

// Troca o código devolvido pelo Google por tokens. O `fetch` é recebido de fora para os testes.
export async function trocarCodigo(
  fetchFn: typeof fetch,
  params: { code: string; clientId: string; clientSecret: string; redirectUri: string },
): Promise<{ accessToken: string; refreshToken: string | null; expiraEm: number }> {
  const corpo = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });
  const r = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: corpo,
  });
  if (!r.ok) throw new Error(`Google recusou o código (HTTP ${r.status})`);
  const j = (await r.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token ?? null,
    expiraEm: Date.now() + j.expires_in * 1000,
  };
}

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
