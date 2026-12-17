// Nota da conta: um número de 0 a 100 que junta o que o painel precisa para decidir.
// Cinco partes, cada uma com peso fixo: perfil completo, avaliações respondidas, posição no ranking das empresas
// próximas, tendência das aparições e o que ainda pede decisão. Se uma parte não tem dado, ela sai da conta,
// e o número diz quantas partes entraram. Sem pelo menos duas partes, não há nota.

export type Faixa = "em_dia" | "atencao" | "agir" | "sem_dados";

export type ChaveParte = "perfil" | "avaliacoes" | "ranking" | "tendencia" | "pendencias";

export type EntradaSaude = {
  // Quantos campos do perfil estão em ordem (ok), a rever (meio) e faltando
  campos: { ok: number; rever: number; falta: number } | null;
  // Avaliações escritas nos últimos 30 dias, e quantas já têm resposta
  avaliacoes: { recebidas: number; respondidas: number } | null;
  // Posição na nota entre as empresas próximas: 1 é a melhor; empresas conta a própria empresa também
  ranking: { posicao: number; empresas: number } | null;
  // Variação percentual das aparições nos últimos 7 dias contra os 7 anteriores (null quando não dá para comparar)
  tendenciaPct: number | null;
  // O que pede decisão agora
  pendencias: { altas: number; avaliacoesRuins: number };
};

export type Parte = {
  chave: ChaveParte;
  nome: string;
  peso: number;
  // 0 a 1, onde 1 é o melhor possível. null quando a parte ainda não tem dado.
  proporcao: number | null;
  detalhe: string;
};

export type Saude = {
  pontos: number | null;
  faixa: Faixa;
  partes: Parte[];
  usadas: number;
};

export const PESOS: Record<ChaveParte, number> = { perfil: 30, avaliacoes: 25, ranking: 20, tendencia: 15, pendencias: 10 };
export const MINIMO_DE_PARTES = 2;
export const FAIXAS: Record<Faixa, string> = {
  em_dia: "Em dia",
  atencao: "Atenção",
  agir: "Precisa de você",
  sem_dados: "Sem dados suficientes",
};

const limite = (x: number) => Math.min(1, Math.max(0, x));

export function faixaDosPontos(pontos: number | null): Faixa {
  if (pontos === null) return "sem_dados";
  if (pontos >= 80) return "em_dia";
  if (pontos >= 60) return "atencao";
  return "agir";
}

// Conta os níveis dos campos do perfil (vem do diagnóstico da rotina)
export function contarCampos(campos: Record<string, { nivel: string }> | null | undefined): { ok: number; rever: number; falta: number } {
  const lista = Object.values(campos ?? {});
  return {
    ok: lista.filter((c) => c.nivel === "ok").length,
    rever: lista.filter((c) => c.nivel === "rever").length,
    falta: lista.filter((c) => c.nivel === "falta").length,
  };
}

export function pontuarConta(e: EntradaSaude): Saude {
  const partes: Parte[] = [];

  const total = e.campos ? e.campos.ok + e.campos.rever + e.campos.falta : 0;
  partes.push({
    chave: "perfil",
    nome: "Perfil completo",
    peso: PESOS.perfil,
    proporcao: e.campos && total > 0 ? limite((e.campos.ok + 0.5 * e.campos.rever) / total) : null,
    detalhe:
      e.campos && total > 0
        ? `${e.campos.ok} de ${total} campos em ordem${e.campos.falta ? `, ${e.campos.falta} faltando` : ""}`
        : "Perfil ainda não lido",
  });

  const recebidas = e.avaliacoes?.recebidas ?? 0;
  partes.push({
    chave: "avaliacoes",
    nome: "Avaliações respondidas",
    peso: PESOS.avaliacoes,
    proporcao: recebidas > 0 ? limite((e.avaliacoes?.respondidas ?? 0) / recebidas) : null,
    detalhe: recebidas > 0 ? `${e.avaliacoes!.respondidas} de ${recebidas} respondidas nos últimos 30 dias` : "Nenhuma avaliação nova nos últimos 30 dias",
  });

  const ranking = e.ranking && e.ranking.empresas > 1 ? e.ranking : null;
  partes.push({
    chave: "ranking",
    nome: "Posição na nota",
    peso: PESOS.ranking,
    proporcao: ranking ? limite((ranking.empresas - ranking.posicao) / (ranking.empresas - 1)) : null,
    detalhe: ranking ? `${ranking.posicao}.º de ${ranking.empresas} entre as empresas próximas` : "Sem comparação com a concorrência ainda",
  });

  const pct = e.tendenciaPct;
  partes.push({
    chave: "tendencia",
    nome: "Tendência das aparições",
    peso: PESOS.tendencia,
    // +20% ou mais vale a parte toda; -20% ou menos, nada; o meio é proporcional
    proporcao: pct === null ? null : limite(0.5 + pct / 40),
    detalhe:
      pct === null
        ? "Base pequena demais para comparar"
        : pct === 0
          ? "Aparições estáveis em 7 dias"
          : `Aparições ${pct > 0 ? "subiram" : "caíram"} ${Math.abs(pct)}% em 7 dias`,
  });

  const pedem = 1 + e.pendencias.altas + e.pendencias.avaliacoesRuins;
  partes.push({
    chave: "pendencias",
    nome: "Sem decisão parada",
    peso: PESOS.pendencias,
    proporcao: 1 / pedem,
    detalhe:
      e.pendencias.altas === 0 && e.pendencias.avaliacoesRuins === 0
        ? "Nada de prioridade alta nem avaliação ruim sem tratamento"
        : `${e.pendencias.altas} de prioridade alta, ${e.pendencias.avaliacoesRuins} avaliação(ões) ruim(ns) sem tratamento`,
  });

  const usadas = partes.filter((p) => p.proporcao !== null);
  const pesoUsado = usadas.reduce((t, p) => t + p.peso, 0);
  const pontos =
    usadas.length >= MINIMO_DE_PARTES
      ? Math.round((100 * usadas.reduce((t, p) => t + p.peso * (p.proporcao as number), 0)) / pesoUsado)
      : null;

  return { pontos, faixa: faixaDosPontos(pontos), partes, usadas: usadas.length };
}

// Soma as avaliações dos dias: recebidas, respondidas e as que ainda esperam resposta
export function totaisDasAvaliacoes(linhas: { recebidas: number; respondidas: number }[]): { recebidas: number; respondidas: number; pendentes: number } {
  const recebidas = linhas.reduce((t, l) => t + l.recebidas, 0);
  const respondidas = linhas.reduce((t, l) => t + l.respondidas, 0);
  return { recebidas, respondidas, pendentes: recebidas - respondidas };
}
