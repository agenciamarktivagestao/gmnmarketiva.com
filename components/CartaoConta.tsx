import Link from "next/link";
import { COR_DA_FAIXA, ROTULO_DO_SELO } from "./GbpCartao";
import { Estrelas } from "./PreviaGoogle";
import { categoriasDoCartao, principalDiferente, selosDoPerfil, type Otimizacao } from "@/lib/cartao-conta";
import { numeroBR } from "@/lib/desempenho";
import { SEM_ESPELHO, capaReal, notaBR, type DadosPerfil, type SituacaoDoEspelho } from "@/lib/perfil";
import { textoDasDecisoes } from "@/lib/painel-contas";
import { iniciais } from "@/lib/identidade";
import { FAIXAS, type Faixa } from "@/lib/saude";
import type { Cliente } from "@/lib/tipos";

// Um cartão por conta, no formato do perfil do Google: capa, logo, nome, nota, categorias e canais. Clicar abre a conta.
export function CartaoConta({
  cliente,
  dados,
  espelho = SEM_ESPELHO,
  capaReserva = null,
  fotoReserva = null,
  nota = null,
  status,
  otimizacao = null,
  decisoes,
  altas,
}: {
  cliente: Cliente;
  dados: DadosPerfil | null;
  espelho?: SituacaoDoEspelho; // só "sem capa" e "sem logo" quando a leitura de mídias deu certo ao vivo
  capaReserva?: string | null;
  fotoReserva?: string | null;
  nota?: { nota: number; total: number | null } | null;
  status: { pontos: number | null; faixa: Faixa };
  otimizacao?: Otimizacao | null;
  decisoes: number;
  altas: number;
}) {
  const titulo = dados?.titulo || cliente.nome;
  const capa = dados ? (capaReal(dados.fotos)?.url ?? capaReserva) : capaReserva;
  // A logo do Google; sem ela, a foto cadastrada no Painel
  const logo = dados?.logo ?? fotoReserva;
  const notaMostrada = dados && dados.nota !== null ? { nota: dados.nota, total: dados.total_avaliacoes } : nota;
  const { visiveis, restantes } = categoriasDoCartao(dados, 3);
  const selos = selosDoPerfil(dados);
  const principal = principalDiferente(cliente.categoria, dados?.categoria);

  return (
    <Link href={`/clientes/${cliente.slug}`} className="conta-cartao">
      <span className="conta-capa">
        {capa ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={capa} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : dados ? (
          <span className="conta-capa-vazia conta-capa-texto" title={espelho.capaAoVivo ? "O Google não mostra capa neste perfil." : undefined}>
            {espelho.capaAoVivo ? "Capa pendente de revisão" : null}
          </span>
        ) : (
          <span className="conta-capa-vazia" aria-hidden="true" />
        )}
        <span className="conta-pino" style={{ background: COR_DA_FAIXA[status.faixa] }}>
          {status.pontos ?? "–"}
        </span>
        <span className="sr-only">{FAIXAS[status.faixa]}</span>
      </span>
      <span className="conta-corpo">
        <span className="conta-logo" aria-hidden={!!logo || !(dados && espelho.capaAoVivo)}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" loading="lazy" />
          ) : dados ? (
            espelho.capaAoVivo ? (
              <span className="conta-logo-vazio" title="O Google não mostra logo neste perfil.">Logo pendente de revisão</span>
            ) : null
          ) : (
            iniciais(titulo)
          )}
        </span>
        <span className="conta-nome">{titulo}</span>
        <span className="conta-nicho">{[cliente.categoria, cliente.cidade].filter(Boolean).join(" · ")}</span>
        {notaMostrada && (
          <span className="conta-nota">
            <strong>{notaBR(notaMostrada.nota)}</strong>
            <Estrelas n={Math.round(notaMostrada.nota)} />
            {notaMostrada.total !== null && <span className="conta-total">({numeroBR(notaMostrada.total)})</span>}
          </span>
        )}
        {principal && <span className="conta-principal">{principal}</span>}
        {visiveis.length > 0 && (
          <span className="conta-extras">
            {visiveis.map((c) => (
              <span key={c} className="conta-extra">
                {c}
              </span>
            ))}
            {restantes > 0 && <span className="conta-extra">+{restantes}</span>}
          </span>
        )}
        {selos.length > 0 && (
          <span className="conta-selos">
            {selos.map((s) => (
              <span key={s} className="conta-selo">
                <i aria-hidden="true" />
                {ROTULO_DO_SELO[s]}
              </span>
            ))}
          </span>
        )}
      </span>
      <span className="conta-rodape">
        {otimizacao ? (
          <span className={otimizacao.otimizado ? "conta-otimo" : "conta-falta"}>{otimizacao.texto}</span>
        ) : (
          <span className="conta-falta">
            {!dados ? "Perfil ainda não lido" : espelho.falhou ? "Não deu para ler o Google agora" : "Sem diagnóstico do perfil ainda"}
          </span>
        )}
        <span className={decisoes > 0 ? "conta-pede" : "conta-em-dia"}>{textoDasDecisoes(decisoes, altas)}</span>
      </span>
    </Link>
  );
}
