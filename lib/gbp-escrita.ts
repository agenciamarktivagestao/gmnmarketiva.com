// Regras para escrever no Perfil da Empresa do Google. Sem imports: os testes rodam direto no Node.

export const SLUG_RESPONDER = "GOOGLE_BUSINESS_PROFILE_UPDATE_REVIEW_REPLY";
export const SLUG_NOVA_FOTO = "GOOGLE_BUSINESS_PROFILE_CREATE_MEDIA";

// Logo e capa só mudam com pedido explícito. Nunca entram na publicação automática.
export const CATEGORIAS_SO_COM_PEDIDO = ["COVER", "PROFILE", "LOGO"];

// O Google aceita até 4096 bytes na resposta
export const LIMITE_RESPOSTA_BYTES = 4096;

const NOME_AVALIACAO = /^accounts\/[^/?#\s]+\/locations\/[^/?#\s]+\/reviews\/[^/?#\s]+$/;
const NOME_LOCAL = /^accounts\/[^/?#\s]+\/locations\/[^/?#\s]+$/;

// accounts/{conta}/locations/{local}. Aceita a conta com ou sem o prefixo "accounts/"; o local vem de clientes.gbp_location.
export function nomeDoLocal(conta: string | null, localGbp: string | null): string | null {
  if (!conta || !localGbp) return null;
  const id = localGbp.match(/locations\/([^/?#\s]+)$/)?.[1];
  if (!id) return null;
  const nome = `${conta.startsWith("accounts/") ? conta : `accounts/${conta}`}/locations/${id}`;
  return NOME_LOCAL.test(nome) ? nome : null;
}

// Nome completo da avaliação no Google. Se o review_id já vier completo, ele é usado como está.
export function nomeDaAvaliacao(conta: string | null, localGbp: string | null, reviewId: string): string | null {
  const id = reviewId.trim();
  if (NOME_AVALIACAO.test(id)) return id;
  const local = nomeDoLocal(conta, localGbp);
  if (!local || !id) return null;
  const nome = `${local}/reviews/${id}`;
  return NOME_AVALIACAO.test(nome) ? nome : null;
}

export const bytesDe = (texto: string) => new TextEncoder().encode(texto).length;

// Uma resposta só vai ao Google se a equipe aprovou, o texto cabe e a avaliação não tem outra resposta (ou a troca foi pedida)
export function decidirResposta(r: { texto: string; substitui: boolean; respostaAtual: string | null }): { publicar: true } | { publicar: false; motivo: string } {
  if (!r.texto.trim()) return { publicar: false, motivo: "A resposta está vazia." };
  if (bytesDe(r.texto) > LIMITE_RESPOSTA_BYTES) return { publicar: false, motivo: "A resposta passa do limite de 4096 bytes do Google." };
  if (!r.substitui && (r.respostaAtual ?? "").trim()) {
    return { publicar: false, motivo: "A avaliação já tem resposta no Google. Peça a troca no painel para substituir." };
  }
  return { publicar: true };
}

// Foto só vai sozinha se a categoria não for de logo ou capa
export const podeEnviarFoto = (categoria: string) => !CATEGORIAS_SO_COM_PEDIDO.includes(categoria);

export const argsResponder = (nomeDaAvaliacaoGoogle: string, texto: string) => ({ review_name: nomeDaAvaliacaoGoogle, comment: texto });

export const argsNovaFoto = (nomeDoLocalGoogle: string, url: string, categoria: string) => ({
  location_name: nomeDoLocalGoogle,
  media_format: "PHOTO",
  source_url: url,
  location_association: { category: categoria },
});
