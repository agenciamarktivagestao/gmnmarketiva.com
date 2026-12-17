import type { Cliente } from "@/lib/tipos";
import { iniciais } from "@/lib/identidade";
import { numeroBR } from "@/lib/desempenho";
import type { Faixa } from "@/lib/saude";

// Cores do selo de status. Âmbar escurecido para o número branco ter contraste suficiente.
const COR_DA_FAIXA: Record<Faixa, string> = {
  em_dia: "#137333",
  atencao: "#8a5a00",
  agir: "#b3261e",
  sem_dados: "#5e6b7a",
};

// Como o perfil aparece no Google, só com o que temos: capa, foto, nome, categoria, cidade e nota.
// Fica claro de propósito, igual ao Google, para ser reconhecido de imediato.
export function CartaoGoogle({
  cliente,
  capa,
  foto,
  nota,
  status,
}: {
  cliente: Cliente;
  capa: string | null;
  foto: string | null;
  nota: { nota: number; total: number | null } | null;
  status?: { pontos: number | null; faixa: Faixa; rotulo: string } | null;
}) {
  const estrelas = nota ? Math.max(0, Math.min(5, Math.round(nota.nota))) : 0;
  const cor = status ? COR_DA_FAIXA[status.faixa] : null;
  return (
    <figure className="gperfil" aria-label={`Como ${cliente.nome} aparece no Google`}>
      <div className="gperfil-capa">
        {capa ? <img src={capa} alt="" loading="lazy" /> : <span className="gperfil-semcapa">Sem capa cadastrada</span>}
        {status && cor && (
          <div className="gperfil-status">
            <span className="gperfil-chip">
              <i style={{ background: cor }} aria-hidden="true" />
              {status.rotulo}
            </span>
            <svg
              className="gperfil-pino"
              viewBox="0 0 48 64"
              role="img"
              aria-label={status.pontos === null ? "Sem nota de saúde ainda" : `Nota de saúde ${status.pontos} de 100`}
            >
              <path d="M24 0C10.7 0 0 10.7 0 24c0 17 24 40 24 40s24-23 24-40C48 10.7 37.3 0 24 0z" fill={cor} />
              <text x="24" y="31" textAnchor="middle" fill="#fff" fontFamily="Schibsted Grotesk, sans-serif" fontWeight="700" fontSize="20">
                {status.pontos ?? "–"}
              </text>
            </svg>
          </div>
        )}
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
