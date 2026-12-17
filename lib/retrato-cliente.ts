// O retrato de uma conta: tudo o que o cartão da home e a página do cliente mostram, a partir dos dados já lidos.
// Não consulta nada: quem chama já trouxe os dados do banco, então a conta é a mesma em todas as telas.

import { comparar, podeComparar, ultimoDiaComDado, variacao, type DiaDesempenho, type Variacao } from "./desempenho.ts";
import { contarCampos, pontuarConta, totaisDasAvaliacoes, type Saude } from "./saude.ts";

export type RetratoDoCliente = {
  saude: Saude;
  // Aparições nos últimos 7 dias e a variação contra os 7 anteriores (null quando não dá para comparar)
  aparicoes: number | null;
  variacao: Variacao | null;
  // Último dia com número do Google
  ate: string | null;
  // Nota e quantas avaliações o Google contava na leitura mais recente
  nota: { nota: number; total: number | null; dia: string } | null;
  // Avaliações escritas nos últimos 30 dias (null enquanto a rotina não leu nenhuma)
  avaliacoes: { recebidas: number; respondidas: number; pendentes: number } | null;
  ranking: { posicao: number; empresas: number } | null;
  decisoes: number;
  altas: number;
  avaliacoesRuins: number;
};

export type EntradaDoRetrato = {
  hoje: string;
  // Dias de desempenho do cliente (pelo menos as últimas três semanas)
  dias: DiaDesempenho[];
  // Avaliações do cliente por dia, nos últimos 30 dias
  avaliacoesDias: { recebidas: number; respondidas: number }[];
  // Níveis dos campos do perfil (do diagnóstico da rotina)
  campos: Record<string, { nivel: string }> | null | undefined;
  nota: { nota: number; total: number | null; dia: string } | null;
  // Posição na nota entre as empresas próximas (null quando não há retrato da concorrência)
  posicaoNota: number | null;
  concorrentes: number;
  decisoes: number;
  altas: number;
  avaliacoesRuins: number;
};

export function montarRetrato(e: EntradaDoRetrato): RetratoDoCliente {
  const ate = ultimoDiaComDado(e.dias);
  const comparacao = ate === null ? null : comparar(e.dias, ate);
  const comparavel = comparacao !== null && podeComparar(comparacao);
  const aparicoes = comparacao ? comparacao.atual.totais.aparicoes : null;
  const var_ = comparavel && comparacao ? variacao(comparacao.atual.totais.aparicoes, comparacao.anterior.totais.aparicoes) : null;

  const avaliacoes = e.avaliacoesDias.length > 0 ? totaisDasAvaliacoes(e.avaliacoesDias) : null;
  const ranking = e.posicaoNota !== null && e.concorrentes > 0 ? { posicao: e.posicaoNota, empresas: e.concorrentes + 1 } : null;

  const saude = pontuarConta({
    campos: contarCampos(e.campos ?? null),
    avaliacoes: avaliacoes ? { recebidas: avaliacoes.recebidas, respondidas: avaliacoes.respondidas } : null,
    ranking,
    tendenciaPct: var_ ? var_.pct : null,
    pendencias: { altas: e.altas, avaliacoesRuins: e.avaliacoesRuins },
  });

  return {
    saude,
    aparicoes,
    variacao: var_,
    ate,
    nota: e.nota,
    avaliacoes,
    ranking,
    decisoes: e.decisoes,
    altas: e.altas,
    avaliacoesRuins: e.avaliacoesRuins,
  };
}
