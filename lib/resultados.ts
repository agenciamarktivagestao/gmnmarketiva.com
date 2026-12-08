// Relatório mensal de resultados: o que um cliente teve no Google em um mês fechado, contra o mês anterior.
// Funções puras (sem banco, sem React), para poder testar. O PDF e a tela só desenham o que sai daqui.
// Os dias são "AAAA-MM-DD" (o dia em que o Google contou) e os meses são "AAAA-MM".

import {
  aparicoesDoDia,
  diasEntre,
  mesPorExtenso,
  origensDasAparicoes,
  porCemAparicoes,
  somar,
  somarDiasNaData,
  variacao,
} from "./desempenho.ts";
import type { DiaDesempenho, TaxaPorCem, Totais, Variacao } from "./desempenho.ts";
import { agruparPorPalavra, fraseDaMudanca } from "./ranking.ts";
import type { Medicao } from "./ranking.ts";

// ---------------------------------------------------------------------------
// Meses
// ---------------------------------------------------------------------------
export const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

export const primeiroDiaDoMes = (mes: string): string => `${mes}-01`;

// O último dia do mês, já contando ano bissexto: o dia 0 do mês seguinte é o último deste
export function ultimoDiaDoMes(mes: string): string {
  const ano = Number(mes.slice(0, 4));
  const numero = Number(mes.slice(5, 7));
  return new Date(Date.UTC(ano, numero, 0)).toISOString().slice(0, 10);
}

export function mesAnterior(mes: string): string {
  return somarDiasNaData(primeiroDiaDoMes(mes), -1).slice(0, 7);
}

export const rotuloDoMes = (mes: string): string => mesPorExtenso(primeiroDiaDoMes(mes));

export const diasNoMes = (mes: string): number => diasEntre(primeiroDiaDoMes(mes), ultimoDiaDoMes(mes)) + 1;

// ---------------------------------------------------------------------------
// Cobertura: o mês só vale como relatório quando o Google contou todos os dias dele
// ---------------------------------------------------------------------------
export type Cobertura = { diasComDado: number; diasDoMes: number; completa: boolean };

export function coberturaDoMes(dias: { dia: string }[], mes: string): Cobertura {
  const de = primeiroDiaDoMes(mes);
  const ate = ultimoDiaDoMes(mes);
  const comDado = new Set(dias.filter((d) => d.dia >= de && d.dia <= ate).map((d) => d.dia)).size;
  const total = diasNoMes(mes);
  return { diasComDado: comDado, diasDoMes: total, completa: comDado === total };
}

// Os meses que dá para entregar a este cliente (todos os dias contados), do mais novo para o mais antigo
export function mesesDisponiveis(dias: { dia: string }[]): string[] {
  const meses = [...new Set(dias.map((d) => d.dia.slice(0, 7)))];
  return meses.filter((m) => coberturaDoMes(dias, m).completa).sort((a, b) => b.localeCompare(a));
}

// ---------------------------------------------------------------------------
// Avaliações: recebidas e respondidas, dia a dia (desempenho_avaliacoes)
// ---------------------------------------------------------------------------
export type AvaliacoesDoDia = { dia: string; recebidas: number; respondidas: number };

export type AvaliacoesDoMes = {
  recebidas: number;
  respondidas: number;
  de: string; // primeiro dia lido dentro do mês
  ate: string; // último dia lido dentro do mês
  completa: boolean; // todos os dias do mês foram lidos
};

export function avaliacoesDoMes(linhas: AvaliacoesDoDia[], mes: string): AvaliacoesDoMes | null {
  const de = primeiroDiaDoMes(mes);
  const ate = ultimoDiaDoMes(mes);
  const doMes = linhas.filter((l) => l.dia >= de && l.dia <= ate);
  if (doMes.length === 0) return null;
  const dias = doMes.map((l) => l.dia).sort();
  return {
    recebidas: doMes.reduce((t, l) => t + l.recebidas, 0),
    respondidas: doMes.reduce((t, l) => t + l.respondidas, 0),
    de: dias[0],
    ate: dias[dias.length - 1],
    completa: new Set(dias).size === diasNoMes(mes),
  };
}

// ---------------------------------------------------------------------------
// Ranking no Google Maps: a medição mais recente de cada palavra até o fim do mês
// ---------------------------------------------------------------------------
export type PalavraDoMes = {
  palavra: string;
  dia: string; // dia da medição
  noTop3: number | null; // % dos pontos da região em que o perfil está entre os 3 primeiros
  aparece: number | null; // % dos pontos em que está entre os 20 primeiros
  posicaoMedia: number | null;
  mudanca: string; // "subiu 4 pontos no top 3", "primeira medição"...
};

export type RankingDoMes = {
  palavras: PalavraDoMes[];
  noTop3Medio: number | null; // média das palavras
};

export function rankingDoMes(medicoes: Medicao[], mes: string): RankingDoMes | null {
  const de = primeiroDiaDoMes(mes);
  const ate = ultimoDiaDoMes(mes);
  const palavras = agruparPorPalavra(medicoes.filter((m) => m.dia <= ate))
    .filter((p) => p.atual.dia >= de)
    .map((p): PalavraDoMes => ({
      palavra: p.palavra,
      dia: p.atual.dia,
      noTop3: p.resumo.solv,
      aparece: p.resumo.apareceEmPct,
      posicaoMedia: p.resumo.arp,
      mudanca: p.mudanca === null ? "primeira medição" : p.mudanca.comparavel ? fraseDaMudanca(p.mudanca) : "sem como comparar com a medição anterior",
    }));
  if (palavras.length === 0) return null;
  const valores = palavras.flatMap((p) => (p.noTop3 === null ? [] : [p.noTop3]));
  const medio = valores.length === 0 ? null : Math.round((valores.reduce((s, v) => s + v, 0) / valores.length) * 10) / 10;
  return { palavras, noTop3Medio: medio };
}

// ---------------------------------------------------------------------------
// O relatório do mês
// ---------------------------------------------------------------------------
export type Comparativo = {
  aparicoes: Variacao;
  ligacoes: Variacao;
  rotas: Variacao;
  cliques_site: Variacao;
  contatos: Variacao;
};

export type ResultadoDoMes = {
  mes: string;
  rotulo: string; // "novembro de 2026"
  de: string;
  ate: string;
  totais: Totais;
  anteriorMes: string;
  anteriorRotulo: string;
  anterior: Totais | null; // null = o mês anterior não está completo, então não há comparação
  comparativo: Comparativo | null;
  porDia: { dia: string; valor: number }[];
  origens: { chave: string; nome: string; n: number; pct: number }[];
  taxa: TaxaPorCem | null;
  avaliacoes: AvaliacoesDoMes | null;
  ranking: RankingDoMes | null;
};

// Devolve null quando o mês não está completo: relatório com dia faltando engana o cliente
export function montarResultado(entrada: {
  mes: string;
  dias: DiaDesempenho[];
  avaliacoes?: AvaliacoesDoDia[];
  medicoes?: Medicao[];
}): ResultadoDoMes | null {
  const { mes, dias } = entrada;
  if (!MES_VALIDO.test(mes) || !coberturaDoMes(dias, mes).completa) return null;

  const de = primeiroDiaDoMes(mes);
  const ate = ultimoDiaDoMes(mes);
  const doMes = dias.filter((d) => d.dia >= de && d.dia <= ate);
  const totais = somar(doMes);

  const mesAntes = mesAnterior(mes);
  const antesCompleto = coberturaDoMes(dias, mesAntes).completa;
  const anterior = antesCompleto ? somar(dias.filter((d) => d.dia >= primeiroDiaDoMes(mesAntes) && d.dia <= ultimoDiaDoMes(mesAntes))) : null;

  const porDia = doMes
    .map((d) => ({ dia: d.dia, valor: aparicoesDoDia(d) }))
    .sort((a, b) => a.dia.localeCompare(b.dia));

  const origens = origensDasAparicoes(totais).map((o) => ({
    chave: o.chave,
    nome: o.nome,
    n: o.n,
    pct: totais.aparicoes > 0 ? Math.round((o.n / totais.aparicoes) * 1000) / 10 : 0,
  }));

  return {
    mes,
    rotulo: rotuloDoMes(mes),
    de,
    ate,
    totais,
    anteriorMes: mesAntes,
    anteriorRotulo: rotuloDoMes(mesAntes),
    anterior,
    comparativo: anterior
      ? {
          aparicoes: variacao(totais.aparicoes, anterior.aparicoes),
          ligacoes: variacao(totais.ligacoes, anterior.ligacoes),
          rotas: variacao(totais.rotas, anterior.rotas),
          cliques_site: variacao(totais.cliques_site, anterior.cliques_site),
          contatos: variacao(totais.contatos, anterior.contatos),
        }
      : null,
    porDia,
    origens,
    taxa: porCemAparicoes(totais),
    avaliacoes: avaliacoesDoMes(entrada.avaliacoes ?? [], mes),
    ranking: rankingDoMes(entrada.medicoes ?? [], mes),
  };
}

// O nome do arquivo que o navegador baixa: só letras sem acento, números e hífen
export function nomeDoArquivo(slug: string, mes: string): string {
  const limpo = slug.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return `resultados-${mes}-${limpo || "cliente"}.pdf`;
}
