// A grade de contas da home: filtros por situação e o texto das decisões de cada cartão.
// Só funções puras, sem banco: quem chama (app/(painel)/page.tsx) já trouxe os dados.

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

export function textoDasDecisoes(decisoes: number, altas: number): string {
  if (decisoes === 0) return "Nada espera você";
  const quantas = decisoes === 1 ? "1 decisão" : `${decisoes} decisões`;
  return altas > 0 ? `${quantas}, ${altas} de prioridade alta` : quantas;
}
