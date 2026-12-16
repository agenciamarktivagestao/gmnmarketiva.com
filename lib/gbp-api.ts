// Chamadas às APIs do Google Business Profile: renovar acesso, ler métricas e avaliações, responder e publicar.
// Cada função recebe o `fetch` de fora, então os testes rodam sem rede e sem credenciais.
import { type DiaGbp, type IntervaloDatas, extrairDiario, urlMetricasDiarias, type RespostaMetricas } from "./gbp.ts";

export const API_CONTA = "https://mybusiness.googleapis.com/v4";

export class ErroGoogle extends Error {
  status: number;
  detalhe: string;
  constructor(status: number, detalhe: string) {
    super(`Google respondeu HTTP ${status}: ${detalhe}`);
    this.status = status;
    this.detalhe = detalhe;
  }
}

async function pedir<T>(fetchFn: typeof fetch, url: string, init: RequestInit & { token: string }): Promise<T> {
  const { token, ...resto } = init;
  const r = await fetchFn(url, {
    ...resto,
    headers: {
      authorization: `Bearer ${token}`,
      ...(resto.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (!r.ok) {
    const texto = await r.text().catch(() => "");
    throw new ErroGoogle(r.status, texto.slice(0, 300));
  }
  return (r.status === 204 ? {} : await r.json()) as T;
}

// Gera um access token novo a partir do refresh token guardado. Vale por cerca de uma hora.
export async function renovarAcesso(
  fetchFn: typeof fetch,
  params: { clientId: string; clientSecret: string; refreshToken: string },
): Promise<{ accessToken: string; expiraEm: number }> {
  const r = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      refresh_token: params.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!r.ok) throw new ErroGoogle(r.status, "não foi possível renovar o acesso; pode ser preciso conectar de novo");
  const j = (await r.json()) as { access_token: string; expires_in: number };
  return { accessToken: j.access_token, expiraEm: Date.now() + j.expires_in * 1000 };
}

// Métricas diárias de um perfil. `locationName` é `locations/123`.
export async function buscarMetricas(
  fetchFn: typeof fetch,
  token: string,
  locationName: string,
  intervalo: IntervaloDatas,
): Promise<DiaGbp[]> {
  const resposta = await pedir<RespostaMetricas>(fetchFn, urlMetricasDiarias(locationName, intervalo), {
    method: "GET",
    token,
  });
  return extrairDiario(resposta, intervalo);
}

export type AvaliacaoGbp = {
  name: string; // accounts/x/locations/y/reviews/z
  comentario: string | null;
  nota: number;
  criadaEm: string;
  respondidaEm: string | null;
};

// Lista as avaliações de um perfil, com paginação. `parent` é `accounts/x/locations/y`.
export async function listarAvaliacoes(fetchFn: typeof fetch, token: string, parent: string): Promise<AvaliacaoGbp[]> {
  const saida: AvaliacaoGbp[] = [];
  let pagina: string | undefined;
  do {
    const url = new URL(`${API_CONTA}/${parent}/reviews`);
    url.searchParams.set("pageSize", "50");
    if (pagina) url.searchParams.set("pageToken", pagina);
    const j = await pedir<{
      reviews?: {
        name: string;
        comment?: string;
        starRating?: string;
        createTime: string;
        reviewReply?: { updateTime: string };
      }[];
      nextPageToken?: string;
    }>(fetchFn, url.toString(), { method: "GET", token });
    for (const r of j.reviews ?? []) {
      saida.push({
        name: r.name,
        comentario: r.comment ?? null,
        nota: ESTRELAS[r.starRating ?? "FIVE_STAR"] ?? 0,
        criadaEm: r.createTime,
        respondidaEm: r.reviewReply?.updateTime ?? null,
      });
    }
    pagina = j.nextPageToken;
  } while (pagina);
  return saida;
}

const ESTRELAS: Record<string, number> = { ONE_STAR: 1, TWO_STAR: 2, THREE_STAR: 3, FOUR_STAR: 4, FIVE_STAR: 5 };

// Responde uma avaliação. Substitui a resposta anterior, se houver.
export async function responderAvaliacao(
  fetchFn: typeof fetch,
  token: string,
  nomeAvaliacao: string,
  comentario: string,
): Promise<void> {
  const texto = comentario.trim();
  if (!texto) throw new Error("A resposta não pode estar vazia");
  if (texto.length > 4096) throw new Error("A resposta passa do limite de 4096 caracteres");
  await pedir(fetchFn, `${API_CONTA}/${nomeAvaliacao}/reply`, {
    method: "PUT",
    token,
    body: JSON.stringify({ comment: texto }),
  });
}

// Publica uma postagem local. `parent` é `accounts/x/locations/y`.
export async function criarPostagem(
  fetchFn: typeof fetch,
  token: string,
  parent: string,
  postagem: { resumo: string; idioma?: string },
): Promise<{ name: string }> {
  return pedir<{ name: string }>(fetchFn, `${API_CONTA}/${parent}/localPosts`, {
    method: "POST",
    token,
    body: JSON.stringify({
      languageCode: postagem.idioma ?? "pt-BR",
      summary: postagem.resumo,
      topicType: "STANDARD",
    }),
  });
}

// Contas de negócio que a conta Google autorizada consegue operar. Usado logo após conectar o perfil.
export async function listarContas(fetchFn: typeof fetch, token: string): Promise<string[]> {
  const j = await pedir<{ accounts?: { name: string }[] }>(
    fetchFn,
    "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
    { method: "GET", token },
  );
  return (j.accounts ?? []).map((a) => a.name);
}
