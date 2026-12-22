import { Estrelas } from "./PreviaGoogle";
import { categoriasDoCartao, selosDoPerfil, type Otimizacao, type SeloDoCartao } from "@/lib/cartao-conta";
import { numeroBR } from "@/lib/desempenho";
import { SEM_ESPELHO, capaReal, linkRota, linkTelefone, notaBR, resumoHorario, type DadosPerfil, type SituacaoDoEspelho } from "@/lib/perfil";
import { FAIXAS, type Faixa } from "@/lib/saude";
import { iniciais } from "@/lib/identidade";
import type { Cliente } from "@/lib/tipos";

// Cores do selo de status. Âmbar escurecido para o número branco ter contraste suficiente.
export const COR_DA_FAIXA: Record<Faixa, string> = {
  em_dia: "#137333",
  atencao: "#8a5a00",
  agir: "#b3261e",
  sem_dados: "#5e6b7a",
};

export const ROTULO_DO_SELO: Record<SeloDoCartao, string> = { site: "Site", whatsapp: "WhatsApp" };

// O pino com a nota de saúde, sobre a capa
export function PinoDeSaude({ pontos, faixa }: { pontos: number | null; faixa: Faixa }) {
  const cor = COR_DA_FAIXA[faixa];
  return (
    <svg className="gperfil-pino" viewBox="0 0 48 64" role="img" aria-label={pontos === null ? "Sem nota de saúde ainda" : `Nota de saúde ${pontos} de 100`}>
      <path d="M24 0C10.7 0 0 10.7 0 24c0 17 24 40 24 40s24-23 24-40C48 10.7 37.3 0 24 0z" fill={cor} />
      <text x="24" y="31" textAnchor="middle" fill="#fff" fontFamily="Schibsted Grotesk, sans-serif" fontWeight="700" fontSize="20">
        {pontos ?? "–"}
      </text>
    </svg>
  );
}

// O perfil como aparece no Google, com os dados da última leitura. Sem leitura ainda, mostra só o que o Painel tem.
export function GbpCartao({
  cliente,
  dados,
  espelho = SEM_ESPELHO,
  capaReserva = null,
  fotoReserva = null,
  nota = null,
  status = null,
  otimizacao = null,
}: {
  cliente: Cliente;
  dados: DadosPerfil | null;
  espelho?: SituacaoDoEspelho; // o que a leitura desta rodada alcançou: "sem" só quando a parte foi lida
  capaReserva?: string | null; // capa cadastrada no Painel, usada quando o perfil lido não tem capa
  fotoReserva?: string | null; // foto do perfil cadastrada no Painel, para o logo
  nota?: { nota: number; total: number | null } | null;
  status?: { pontos: number | null; faixa: Faixa; rotulo: string } | null;
  otimizacao?: Otimizacao | null;
}) {
  const titulo = dados?.titulo || cliente.nome;
  const capa = dados ? (capaReal(dados.fotos)?.url ?? capaReserva) : capaReserva;
  // A logo do Google; sem ela, a foto cadastrada no Painel
  const logo = dados?.logo ?? fotoReserva;
  const notaMostrada = dados && dados.nota !== null ? { nota: dados.nota, total: dados.total_avaliacoes } : nota;
  const categoria = dados?.categoria ?? cliente.categoria;
  const { visiveis, restantes } = categoriasDoCartao(dados, 6);
  const selos = selosDoPerfil(dados);
  const ligar = dados ? linkTelefone(dados.telefone) : null;
  const rota = dados ? linkRota(dados) : null;
  const horario = dados ? resumoHorario(dados.horario) : [];

  return (
    <div className="gcartao gcartao-grande" role="group" aria-label={`Como ${titulo} aparece no Google`}>
      <div className="gcartao-caixa-capa">
        {capa ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="gcartao-capa" src={capa} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="gcartao-capa gcartao-sem-capa" title={dados && espelho.capaAoVivo ? "O Google não mostra capa neste perfil." : undefined}>
            {dados ? (espelho.capaAoVivo ? "Capa pendente de revisão" : null) : "Sem capa cadastrada"}
          </div>
        )}
        {status && (
          <div className="gperfil-status">
            <span className="gperfil-chip">
              <i style={{ background: COR_DA_FAIXA[status.faixa] }} aria-hidden="true" />
              {status.rotulo}
            </span>
            <PinoDeSaude pontos={status.pontos} faixa={status.faixa} />
          </div>
        )}
      </div>
      <div className="gcartao-corpo">
        <span className="gcartao-logo" aria-hidden={!!logo || !(dados && espelho.capaAoVivo)}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" />
          ) : dados ? (
            espelho.capaAoVivo ? (
              <span className="gcartao-logo-vazio" title="O Google não mostra logo neste perfil.">Logo pendente de revisão</span>
            ) : null
          ) : (
            iniciais(titulo)
          )}
        </span>
        <p className="gcartao-titulo">{titulo}</p>
        {notaMostrada ? (
          <p className="gcartao-nota">
            <strong>{notaBR(notaMostrada.nota)}</strong> <Estrelas n={Math.round(notaMostrada.nota)} />
            {notaMostrada.total !== null && <span className="gcartao-total">({numeroBR(notaMostrada.total)})</span>}
          </p>
        ) : (
          <p className="gcartao-nota">
            <span className="gcartao-total">{espelho.avaliacoesAoVivo ? "Sem avaliações" : "Avaliações não lidas agora"}</span>
          </p>
        )}
        <p className="gcartao-linha">{[categoria, cliente.cidade].filter(Boolean).join(" · ")}</p>
        {visiveis.length > 0 && (
          <ul className="gcartao-extras" aria-label="Outras categorias">
            {visiveis.map((c) => (
              <li key={c}>{c}</li>
            ))}
            {restantes > 0 && <li>+{restantes}</li>}
          </ul>
        )}
        {selos.length > 0 && (
          <ul className="gcartao-selos" aria-label="Canais do perfil">
            {selos.map((s) => (
              <li key={s}>
                <span aria-hidden="true" />
                {ROTULO_DO_SELO[s]}
              </li>
            ))}
          </ul>
        )}
        {otimizacao && <p className={otimizacao.otimizado ? "gcartao-otimo" : "gcartao-falta"}>{otimizacao.texto}</p>}
        <div className="gcartao-botoes">
          {ligar && (
            <a href={ligar} aria-label={`Ligar para ${dados?.telefone ?? ""}`}>
              Ligar
            </a>
          )}
          {rota && (
            <a href={rota} target="_blank" rel="noreferrer">
              Rota<span className="sr-only"> (abre o Google Maps em nova aba)</span>
            </a>
          )}
          {dados?.site && (
            <a href={dados.site} target="_blank" rel="noreferrer">
              Site<span className="sr-only"> (abre em nova aba)</span>
            </a>
          )}
        </div>
        {espelho.falhou ? (
          <p className="gcartao-falta">Não conseguimos ler o perfil no Google agora. O motivo está no aviso da página.</p>
        ) : dados ? (
          <dl className="gcartao-info">
            {dados.endereco && (
              <div>
                <dt>Endereço</dt>
                <dd>{dados.endereco}</dd>
              </div>
            )}
            {horario.length > 0 && (
              <div>
                <dt>Horário</dt>
                <dd>
                  {horario.map((h) => (
                    <span key={h.dias} className="gcartao-hora">
                      {h.dias}: {h.horas}
                    </span>
                  ))}
                </dd>
              </div>
            )}
            {dados.telefone && (
              <div>
                <dt>Telefone</dt>
                <dd>{dados.telefone}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="gcartao-falta">Ainda não lemos o perfil deste cliente no Google.</p>
        )}
      </div>
      {dados && !espelho.falhou && <p className="gcartao-rodape">Como aparece no Google, com a última leitura da conta.</p>}
      {status && <span className="sr-only">Situação: {status.rotulo}</span>}
    </div>
  );
}
