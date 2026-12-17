import Link from "next/link";
import { FAIXAS, type ChaveParte } from "@/lib/saude";
import { fraseDaVariacao, numeroBR } from "@/lib/desempenho";
import type { RetratoDoCliente } from "@/lib/retrato-cliente";

// Um cartão por cliente: a nota da conta no topo e, embaixo, o que sustenta a nota e o que ainda espera decisão.
export function CartaoCliente({
  slug,
  nome,
  categoria,
  cidade,
  retrato,
  fonte,
}: {
  slug: string;
  nome: string;
  categoria: string | null;
  cidade: string | null;
  retrato: RetratoDoCliente;
  fonte: string | null;
}) {
  const s = retrato.saude;
  const parte = (chave: ChaveParte) => s.partes.find((p) => p.chave === chave)?.detalhe ?? "";
  const linhas: { rotulo: string; texto: string }[] = [
    { rotulo: "Ranking", texto: parte("ranking") },
    { rotulo: "Perfil", texto: parte("perfil") },
    { rotulo: "Avaliações", texto: parte("avaliacoes") },
    {
      rotulo: "Aparições (7 dias)",
      texto:
        retrato.aparicoes === null
          ? "Sem número ainda"
          : `${numeroBR(retrato.aparicoes)}${retrato.variacao ? `, ${fraseDaVariacao(retrato.variacao, "contra os 7 dias anteriores")}` : ""}`,
    },
  ];
  const decisoes = retrato.decisoes;

  return (
    <Link href={`/clientes/${slug}`} className={`cartao-cliente cartao-${s.faixa}`}>
      <span className="cartao-cabeca">
        <span className="cartao-titulo">
          <span className="cartao-nome">{nome}</span>
          <span className="cartao-sub">{[categoria, cidade].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="cartao-nota">
          <strong>{s.pontos ?? "–"}</strong>
          <span>{FAIXAS[s.faixa]}</span>
        </span>
      </span>

      <span
        className="cartao-barra"
        role="img"
        aria-label={s.pontos === null ? "Sem nota ainda" : `Nota ${s.pontos} de 100`}
      >
        <span style={{ width: `${s.pontos ?? 0}%` }} />
      </span>

      <span className="cartao-linhas">
        {linhas.map((l) => (
          <span key={l.rotulo} className="cartao-linha">
            <span className="cartao-rotulo">{l.rotulo}</span>
            <span className="cartao-texto">{l.texto || "Sem dado ainda"}</span>
          </span>
        ))}
      </span>

      <span className="cartao-rodape">
        <span className={decisoes > 0 ? "cartao-espera" : "cartao-tudo-certo"}>
          {decisoes === 0 ? "Nada espera a sua decisão" : `${decisoes} ${decisoes === 1 ? "decisão espera" : "decisões esperam"} por você`}
          {retrato.altas > 0 && ` · ${retrato.altas} de prioridade alta`}
        </span>
        {retrato.avaliacoesRuins > 0 && (
          <span className="cartao-alerta">
            {retrato.avaliacoesRuins === 1 ? "1 avaliação ruim sem tratamento" : `${retrato.avaliacoesRuins} avaliações ruins sem tratamento`}
          </span>
        )}
        {fonte && <span className="cartao-alerta">{fonte}</span>}
        <span className="cartao-base">
          Nota com base em {s.usadas} de {s.partes.length} partes
        </span>
      </span>
    </Link>
  );
}
