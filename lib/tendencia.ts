// Variação entre dois períodos e direção da tendência.
// Função pura: sem rede, sem banco, sem imports.
// Entradas: números não negativos (contagens ou porcentagens de 0 a 100). Nulo, ausente, NaN, infinito ou
// negativo viram "sem dado" e nunca lançam erro.

// Diferença de até ±2 pontos percentuais, inclusive, é "estável". Acima disso, "subindo"; abaixo, "caindo".
export const LIMIAR_ESTABILIDADE_PP = 2;

export type Direcao = "subindo" | "caindo" | "estável" | "sem dado";

// Número com a variação relativa em %, ou o motivo de não haver variação calculável
export type Variacao = number | "sem base de comparação" | "sem dado";

export type Tendencia = {
  variacaoPct: Variacao; // (atual - anterior) / anterior * 100, 1 casa decimal
  deltaPontos: number | null; // atual - anterior, em pontos percentuais; não depende da base
  direcao: Direcao;
};

const valido = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

// Arredonda e troca -0 por 0 para não mostrar "-0%"
const arredondar = (n: number, casas: number): number => {
  const f = 10 ** casas;
  const r = Math.round(n * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

export function variacaoPercentual(atual: number | null | undefined, anterior: number | null | undefined): Variacao {
  if (!valido(atual) || !valido(anterior)) return "sem dado";
  if (anterior === 0) return "sem base de comparação";
  return arredondar(((atual - anterior) / anterior) * 100, 1);
}

// Arredonda a 6 casas para que 52,1 - 50,1 (que dá 2,0000000000000036 em ponto flutuante) conte como 2
export function deltaPontos(atual: number | null | undefined, anterior: number | null | undefined): number | null {
  if (!valido(atual) || !valido(anterior)) return null;
  return arredondar(atual - anterior, 6);
}

export function direcao(atual: number | null | undefined, anterior: number | null | undefined): Direcao {
  const delta = deltaPontos(atual, anterior);
  if (delta === null) return "sem dado";
  if (Math.abs(delta) <= LIMIAR_ESTABILIDADE_PP) return "estável";
  return delta > 0 ? "subindo" : "caindo";
}

export function analisarTendencia(atual: number | null | undefined, anterior: number | null | undefined): Tendencia {
  return {
    variacaoPct: variacaoPercentual(atual, anterior),
    deltaPontos: deltaPontos(atual, anterior),
    direcao: direcao(atual, anterior),
  };
}
