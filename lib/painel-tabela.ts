// A tabela de contas da home: filtros por situação, os textos de cada linha e a última ação de cada conta.
// Só funções puras, sem banco: quem chama (app/(painel)/page.tsx) já trouxe os dados.

import { numeroBR, type Variacao } from "./desempenho.ts";
import type { Faixa } from "./saude.ts";

export const FILTROS_DO_PAINEL = ["agir", "atencao", "em_dia", "sem_dados"] as const;
export type FiltroDaSituacao = "todas" | (typeof FILTROS_DO_PAINEL)[number];

// Lê o ?faixa= da URL: o que não for uma situação conhecida vira "todas"
export function filtroDaUrl(valor: string | undefined): FiltroDaSituacao {
  return (FILTROS_DO_PAINEL as readonly string[]).includes(valor ?? "") ? (valor as FiltroDaSituacao) : "todas";
}

// Quantas contas há em cada situação, mais o total em "todas"
export function contarPorSituacao(faixas: Faixa[]): Record<FiltroDaSituacao, number> {
  const contagem: Record<FiltroDaSituacao, number> = { todas: faixas.length, agir: 0, atencao: 0, em_dia: 0, sem_dados: 0 };
  faixas.forEach((f) => (contagem[f] += 1));
  return contagem;
}

export function filtrarPorSituacao<T extends { faixa: Faixa }>(itens: T[], filtro: FiltroDaSituacao): T[] {
  return filtro === "todas" ? itens : itens.filter((i) => i.faixa === filtro);
}

// A ação mais recente de cada cliente, como instante ISO (quem chama formata para a tela)
export function ultimaAcaoPorCliente(eventos: { cliente_id: string | null; ocorreu_em: string }[]): Map<string, string> {
  const ultima = new Map<string, string>();
  eventos.forEach((e) => {
    if (!e.cliente_id) return;
    const atual = ultima.get(e.cliente_id);
    if (!atual || Date.parse(e.ocorreu_em) > Date.parse(atual)) ultima.set(e.cliente_id, e.ocorreu_em);
  });
  return ultima;
}

// "+30%", "−8%" ou "Igual". Sem base para comparar, "—" e cor neutra.
export function textoDaVariacao(v: Variacao | null): { texto: string; tom: "alta" | "queda" | "igual" | "sem" } {
  if (!v) return { texto: "—", tom: "sem" };
  if (v.sentido === "igual") return { texto: "Igual", tom: "igual" };
  const sinal = v.sentido === "subiu" ? "+" : "−";
  const quanto = v.pct !== null ? `${Math.abs(v.pct)}%` : numeroBR(Math.abs(v.delta));
  return { texto: `${sinal}${quanto}`, tom: v.sentido === "subiu" ? "alta" : "queda" };
}

// Avaliações dos últimos 30 dias: quantas foram respondidas e quantas ainda esperam resposta
export function textoDasAvaliacoes(a: { recebidas: number; respondidas: number; pendentes: number } | null): {
  texto: string;
  pendentes: number;
} {
  if (!a) return { texto: "Sem dado ainda", pendentes: 0 };
  if (a.recebidas === 0) return { texto: "Nenhuma nova", pendentes: 0 };
  return { texto: `${a.respondidas} de ${a.recebidas} respondidas`, pendentes: a.pendentes };
}

export function textoDasDecisoes(decisoes: number, altas: number): string {
  if (decisoes === 0) return "Nada espera você";
  const quantas = decisoes === 1 ? "1 decisão" : `${decisoes} decisões`;
  return altas > 0 ? `${quantas}, ${altas} de prioridade alta` : quantas;
}
