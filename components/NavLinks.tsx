"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type Item = { href: string; nome: string };
type Secao = {
  chave: string;
  nome: string;
  href: string;
  // Caminhos que deixam esta seção acesa no menu principal
  ativaEm: string[];
  // Telas que pertencem à seção, na segunda linha (quando a seção está aberta)
  itens: Item[];
};

// Quatro seções no topo. Cada uma abre na segunda linha as telas que lhe pertencem.
const SECOES: Secao[] = [
  { chave: "clientes", nome: "Clientes", href: "/", ativaEm: ["/", "/clientes"], itens: [] },
  {
    chave: "decisoes",
    nome: "Decisões",
    href: "/pendencias",
    ativaEm: ["/pendencias", "/avaliacoes-ruins", "/conteudo", "/diretrizes"],
    itens: [
      { href: "/pendencias", nome: "Pendências" },
      { href: "/avaliacoes-ruins", nome: "Avaliações ruins" },
      { href: "/conteudo", nome: "Conteúdo" },
      { href: "/diretrizes", nome: "Diretrizes" },
    ],
  },
  {
    chave: "numeros",
    nome: "Números",
    href: "/semana",
    ativaEm: ["/semana", "/desempenho"],
    itens: [
      { href: "/semana", nome: "Últimos 7 dias" },
      { href: "/desempenho", nome: "Desempenho" },
    ],
  },
  {
    chave: "sistema",
    nome: "Sistema",
    href: "/rotina",
    ativaEm: ["/rotina", "/madrugada", "/historico", "/equipe", "/novidades"],
    itens: [
      { href: "/rotina", nome: "Rotina" },
      { href: "/madrugada", nome: "Madrugada" },
      { href: "/historico", nome: "Histórico" },
      { href: "/equipe", nome: "Equipe" },
      { href: "/novidades", nome: "Novidades" },
    ],
  },
];

const cai = (atual: string, caminho: string) => (caminho === "/" ? atual === "/" : atual === caminho || atual.startsWith(`${caminho}/`));

function Selo({ n, rotulo }: { n: number; rotulo: string }) {
  return (
    <>
      <span className="nav-selo" aria-hidden="true">
        {n}
      </span>
      <span className="sr-only"> ({rotulo})</span>
    </>
  );
}

export function NavLinks({ novidades = 0, avaliacoesRuins = 0 }: { novidades?: number; avaliacoesRuins?: number }) {
  const atual = usePathname();
  const secaoAtiva = SECOES.find((s) => s.ativaEm.some((p) => cai(atual, p))) ?? null;
  const selos: Record<string, ReactNode> = {
    decisoes: avaliacoesRuins > 0 ? <Selo n={avaliacoesRuins} rotulo={avaliacoesRuins === 1 ? "1 avaliação espera decisão" : `${avaliacoesRuins} avaliações esperam decisão`} /> : null,
    sistema: novidades > 0 ? <Selo n={novidades} rotulo={novidades === 1 ? "1 nova" : `${novidades} novas`} /> : null,
  };
  const seloDoItem = (href: string) => {
    if (href === "/avaliacoes-ruins" && avaliacoesRuins > 0) return selos.decisoes;
    if (href === "/novidades" && novidades > 0) return selos.sistema;
    return null;
  };

  return (
    <div className="nav-bloco">
      <nav aria-label="Principal" className="nav">
        {SECOES.map((s) => {
          const ativa = secaoAtiva?.chave === s.chave;
          return (
            <Link key={s.chave} href={s.href} aria-current={ativa ? "page" : undefined}>
              {s.nome}
              {selos[s.chave]}
            </Link>
          );
        })}
      </nav>
      {secaoAtiva && secaoAtiva.itens.length > 0 && (
        <nav aria-label={`${secaoAtiva.nome}: telas`} className="nav-sub">
          {secaoAtiva.itens.map((i) => {
            const aqui = cai(atual, i.href);
            return (
              <Link key={i.href} href={i.href} aria-current={aqui ? "page" : undefined}>
                {i.nome}
                {seloDoItem(i.href)}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
