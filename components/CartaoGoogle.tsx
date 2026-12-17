import type { Cliente } from "@/lib/tipos";
import { iniciais } from "@/lib/identidade";
import { numeroBR } from "@/lib/desempenho";

// Como o perfil aparece no Google, só com o que temos: capa, foto, nome, categoria, cidade e nota.
// Fica claro de propósito, igual ao Google, para ser reconhecido de imediato.
export function CartaoGoogle({
  cliente,
  capa,
  foto,
  nota,
}: {
  cliente: Cliente;
  capa: string | null;
  foto: string | null;
  nota: { nota: number; total: number | null } | null;
}) {
  const estrelas = nota ? Math.max(0, Math.min(5, Math.round(nota.nota))) : 0;
  return (
    <figure className="gperfil" aria-label={`Como ${cliente.nome} aparece no Google`}>
      <div className="gperfil-capa">
        {capa ? <img src={capa} alt="" loading="lazy" /> : <span className="gperfil-semcapa">Sem capa cadastrada</span>}
      </div>
      <div className="gperfil-corpo">
        <span className="gperfil-logo" aria-hidden="true">
          {foto ? <img src={foto} alt="" loading="lazy" /> : iniciais(cliente.nome)}
        </span>
        <p className="gperfil-nome">{cliente.nome}</p>
        <p className="gperfil-sub">{[cliente.categoria, cliente.cidade].filter(Boolean).join(" · ")}</p>
        {nota && (
          <p className="gperfil-nota">
            <strong>{nota.nota.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong>
            <span className="gperfil-estrelas" aria-hidden="true">
              {"★".repeat(estrelas)}
              <span className="gperfil-vazias">{"★".repeat(5 - estrelas)}</span>
            </span>
            {nota.total !== null && <span>({numeroBR(nota.total)})</span>}
          </p>
        )}
        <div className="gperfil-botoes" aria-hidden="true">
          <span>Ligar</span>
          <span>Rota</span>
          <span>Site</span>
        </div>
      </div>
      <figcaption className="gperfil-rodape">Como aparece no Google, com os dados que temos hoje.</figcaption>
    </figure>
  );
}
