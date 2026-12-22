import Link from "next/link";
import { ItemPendencia } from "./ItemPendencia";
import { SeloConferencia } from "./SeloConferencia";
import { numeroBR, variacao, diaCurto, type Comparacao, type Totais, type Variacao } from "@/lib/desempenho";
import { TIPO_EVENTO, dataCurta, hora } from "@/lib/rotulos";
import type { posicaoDaEmpresa } from "@/lib/concorrencia";
import type { RetratoDoCliente } from "@/lib/retrato-cliente";
import { FAIXAS } from "@/lib/saude";
import { pontosDoGrafico } from "@/lib/grafico-aparicoes";
import { GbpCartao } from "./GbpCartao";
import type { Otimizacao } from "@/lib/cartao-conta";
import type { DadosPerfil, SituacaoDoEspelho } from "@/lib/perfil";
import { plural as pluralComFormato } from "@/lib/plural";
import type { Cliente, Evento, Pendencia } from "@/lib/tipos";

export type Panorama = {
  cliente: Cliente;
  conta: RetratoDoCliente;
  numeros: { comparacao: Comparacao; ate: string } | null;
  // Aparições por dia nos últimos 30 dias, até o último dia com dado (null = dia sem dado)
  aparicoes30: (number | null)[];
  nota: { nota: number; total: number | null; dia: string } | null;
  feito: { recentes: Evento[]; grupos: { chave: string; nome: string; n: number }[]; conferidos: number; conferiveis: number };
  pendencias: { abertas: Pendencia[]; altas: number };
  avaliacoesRuins: number;
  camposFora: number;
  previa: { capa: string | null; foto: string | null };
  // Perfil lido do Google (null enquanto a rotina não leu) e a situação da otimização dos campos
  perfil: DadosPerfil | null;
  // O que a leitura desta rodada alcançou: o cartão só diz "sem capa" ou "sem avaliações" quando a parte foi lida
  espelho: SituacaoDoEspelho;
  otimizacao: Otimizacao | null;
  podeEditar: boolean;
  concorrencia: {
    dia: string;
    minha: { nota: number | null; total: number | null };
    posicao: ReturnType<typeof posicaoDaEmpresa>;
    top: { nome: string; nota: number | null; total_avaliacoes: number | null }[];
  } | null;
};

const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const nota = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const plural = (n: number, um: string, varios: string) => pluralComFormato(n, um, varios, numeroBR);

// Indicadores da tabela de 7 dias: o nome e o campo de Totais
const INDICADORES: { nome: string; campo: keyof Totais }[] = [
  { nome: "Aparições no Google", campo: "aparicoes" },
  { nome: "Ligações", campo: "ligacoes" },
  { nome: "Pedidos de rota", campo: "rotas" },
  { nome: "Cliques no site", campo: "cliques_site" },
];

// "+30%", "−8%" ou "Igual". Sem base para percentual, usa a diferença em números.
function textoDaVariacao(v: Variacao): string {
  if (v.sentido === "igual") return "Igual";
  const sinal = v.delta > 0 ? "+" : "−";
  return v.pct !== null ? `${sinal}${Math.abs(v.pct)}%` : `${sinal}${numeroBR(Math.abs(v.delta))}`;
}

// Visão geral do cliente. Cada informação aparece em um lugar só: a nota explica o que pesa,
// "Números" traz os indicadores, e as abas de detalhe guardam o resto.
export function DashboardCliente(p: Panorama) {
  const base = `/clientes/${p.cliente.slug}`;
  const comparavel = p.numeros !== null && p.numeros.comparacao.atual.completa && p.numeros.comparacao.anterior.completa;
  const atual: Totais | null = p.numeros?.comparacao.atual.totais ?? null;
  const antes: Totais | null = p.numeros?.comparacao.anterior.totais ?? null;
  const pendencias = p.pendencias.abertas;
  const totalAcoes = p.feito.grupos.reduce((soma, g) => soma + g.n, 0);
  const conferidasDetalhe =
    p.feito.conferiveis > 0
      ? `de ${numeroBR(p.feito.conferiveis)} (${Math.round((100 * p.feito.conferidos) / p.feito.conferiveis)}%)`
      : "nada para conferir ainda";
  const altasDetalhe = p.pendencias.altas > 0 ? `${numeroBR(p.pendencias.altas)} de prioridade alta` : "nenhuma de prioridade alta";
  const avaliacoes = p.conta.avaliacoes;

  return (
    <div className="panorama">
      <section className="panorama-topo" aria-labelledby="t-trabalho">
        <GbpCartao
          cliente={p.cliente}
          dados={p.perfil}
          espelho={p.espelho}
          capaReserva={p.previa.capa}
          fotoReserva={p.previa.foto}
          nota={p.nota}
          status={{ pontos: p.conta.saude.pontos, faixa: p.conta.saude.faixa, rotulo: FAIXAS[p.conta.saude.faixa] }}
          otimizacao={p.otimizacao}
        />
        <div className="panorama-trabalho">
          <h2 id="t-trabalho">Nosso trabalho nesta conta</h2>
          <p className="panorama-nota">Últimos 30 dias: o que fizemos e o que ainda pede decisão.</p>
          <div className="panorama-trabalho-numeros">
            <Numero nome="Ações nossas" valor={totalAcoes} detalhe="nos últimos 30 dias" />
            <Numero nome="Conferidas no Google" valor={p.feito.conferidos} detalhe={conferidasDetalhe} />
            <Numero nome="Pendências abertas" valor={pendencias.length} detalhe={altasDetalhe} href="#t-falta" alerta={p.pendencias.altas > 0} />
          </div>
          <GraficoAparicoes valores={p.aparicoes30} ate={p.numeros?.ate ?? null} />
        </div>
      </section>

      <div className="dois">
        <section className="panorama-bloco" aria-labelledby="t-falta">
          <h2 id="t-falta">O que pede decisão</h2>
          {pendencias.length === 0 ? (
            <p className="vazio">Nenhuma pendência aberta para este cliente.</p>
          ) : (
            <>
              <ul className="lista-pend">
                {pendencias.slice(0, 5).map((pd) => (
                  <ItemPendencia key={pd.id} p={pd} podeEditar={p.podeEditar} mostrarCliente={false} />
                ))}
              </ul>
              <p className="panorama-atalho">
                <Link className="link-secao" href={`${base}/perfil`}>
                  {pendencias.length === 1 ? "Ver a pendência no perfil" : `Ver as ${numeroBR(pendencias.length)} pendências no perfil`}
                </Link>
              </p>
            </>
          )}
        </section>
        <SaudeDaConta conta={p.conta} />
      </div>

      <div className="dois iguais">
        <section className="panorama-bloco" aria-labelledby="t-semana">
          <h2 id="t-semana">Números dos últimos 7 dias</h2>
          {atual && antes ? (
            <>
              <table className="tabela-cliente">
                <thead>
                  <tr>
                    <th scope="col">Indicador</th>
                    <th scope="col" className="tab-n">Esta semana</th>
                    <th scope="col" className="tab-n">Semana anterior</th>
                    <th scope="col" className="tab-n">Variação</th>
                  </tr>
                </thead>
                <tbody>
                  {INDICADORES.map((ind) => {
                    const v = variacao(atual[ind.campo], antes[ind.campo]);
                    const classe = !comparavel || v.sentido === "igual" ? "" : v.sentido === "caiu" ? "tab-queda" : "tab-alta";
                    return (
                      <tr key={ind.campo}>
                        <td>{ind.nome}</td>
                        <td className="tab-n">{numeroBR(atual[ind.campo])}</td>
                        <td className="tab-n">{numeroBR(antes[ind.campo])}</td>
                        <td className={`tab-n ${classe}`}>{comparavel ? textoDaVariacao(v) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="panorama-nota">
                Até {diaCurto(p.numeros!.ate)}.{" "}
                {p.nota ? (
                  <>
                    Nota no Google: <strong>{numero(p.nota.nota)} de 5</strong>
                    {p.nota.total !== null && ` (${plural(p.nota.total, "avaliação", "avaliações")})`}.
                  </>
                ) : (
                  "Ainda sem nota lida."
                )}
              </p>
            </>
          ) : (
            <p className="vazio">Ainda não há números do Google para este perfil.</p>
          )}
        </section>

        <section className="panorama-bloco" aria-labelledby="t-avaliacoes">
          <h2 id="t-avaliacoes">Avaliações dos últimos 30 dias</h2>
          {avaliacoes ? (
            <table className="tabela-cliente">
              <thead>
                <tr>
                  <th scope="col">Situação</th>
                  <th scope="col" className="tab-n">Quantidade</th>
                  <th scope="col">Detalhe</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Recebidas</td>
                  <td className="tab-n">{numeroBR(avaliacoes.recebidas)}</td>
                  <td className="tab-muted">escritas pelas pessoas</td>
                </tr>
                <tr>
                  <td>Respondidas</td>
                  <td className="tab-n">{numeroBR(avaliacoes.respondidas)}</td>
                  <td>
                    {avaliacoes.recebidas > 0 ? (
                      <>
                        <span className="tab-barra" aria-hidden="true">
                          <span style={{ width: `${Math.round((100 * avaliacoes.respondidas) / avaliacoes.recebidas)}%` }} />
                        </span>{" "}
                        <span className="tab-muted">{Math.round((100 * avaliacoes.respondidas) / avaliacoes.recebidas)}% das recebidas</span>
                      </>
                    ) : (
                      <span className="tab-muted">nenhuma recebida</span>
                    )}
                  </td>
                </tr>
                <tr>
                  <td>
                    <Link className="link-secao" href={`${base}/desempenho#t-avaliacoes`}>
                      Pendentes
                    </Link>
                  </td>
                  <td className="tab-n">{numeroBR(avaliacoes.pendentes)}</td>
                  <td className="tab-muted">sem resposta ainda</td>
                </tr>
                <tr>
                  <td>
                    <Link className="link-secao" href="/avaliacoes-ruins">
                      A verificar
                    </Link>
                  </td>
                  <td className={`tab-n${p.conta.avaliacoesRuins > 0 ? " tab-alerta" : ""}`}>{numeroBR(p.conta.avaliacoesRuins)}</td>
                  <td className="tab-muted">notas baixas à espera de decisão</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="vazio">Ainda não há avaliações lidas para este perfil. A rotina lê as avaliações a cada noite.</p>
          )}
          <p className="panorama-atalho">
            <Link className="link-secao" href={`${base}/desempenho`}>
              Ver os números completos
            </Link>
          </p>
        </section>
      </div>

      <section className="panorama-bloco" aria-labelledby="t-feito">
        <h2 id="t-feito">O que foi feito</h2>
        {p.feito.recentes.length === 0 ? (
          <p className="vazio">Nenhuma ação registrada nos últimos 30 dias.</p>
        ) : (
          <>
            <ul className="panorama-grupos" aria-label="Ações por tipo nos últimos 30 dias">
              {p.feito.grupos.map((g) => (
                <li key={g.chave}>
                  <span className="panorama-grupo-n">{numeroBR(g.n)}</span> {g.nome.toLowerCase()}
                </li>
              ))}
            </ul>
            <ul className="eventos panorama-eventos">
              {p.feito.recentes.map((e) => (
                <li key={e.id}>
                  <p className="evento-quando">
                    {dataCurta(e.ocorreu_em)} {hora(e.ocorreu_em)}
                  </p>
                  <p>
                    <span className="etiqueta">{TIPO_EVENTO[e.tipo] ?? e.tipo}</span> <SeloConferencia e={e} /> {e.resumo}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="panorama-atalho">
          <Link className="link-secao" href={`${base}/semana`}>
            Ver as ações dos últimos 7 dias
          </Link>
        </p>
      </section>

      <section className="panorama-bloco" aria-labelledby="t-concorrencia">
        <h2 id="t-concorrencia">Frente à concorrência</h2>
        {p.concorrencia ? (
          <>
            <p className="panorama-nota">
              {p.concorrencia.minha.nota !== null && p.concorrencia.posicao.posicao_nota !== null ? (
                <>
                  Nota <strong>{nota(p.concorrencia.minha.nota)}</strong>, {p.concorrencia.posicao.posicao_nota}.º de{" "}
                  {p.concorrencia.posicao.total_concorrentes + 1} empresas próximas.
                </>
              ) : (
                "Sem nota própria para comparar."
              )}
              {p.concorrencia.minha.total !== null && p.concorrencia.posicao.posicao_avaliacoes !== null && (
                <>
                  {" "}
                  {numeroBR(p.concorrencia.minha.total)} avaliações, {p.concorrencia.posicao.posicao_avaliacoes}.º lugar.
                </>
              )}
            </p>
            {p.concorrencia.posicao.media_nota !== null && (
              <p className="panorama-nota">
                Média dos concorrentes: nota {nota(p.concorrencia.posicao.media_nota)}
                {p.concorrencia.posicao.media_avaliacoes !== null && `, ${numeroBR(p.concorrencia.posicao.media_avaliacoes)} avaliações`}.
              </p>
            )}
            {p.concorrencia.top.length > 0 && (
              <ul className="panorama-falta">
                {p.concorrencia.top.map((t) => (
                  <li key={t.nome}>
                    {t.nome}
                    {t.nota !== null && ` · nota ${nota(t.nota)}`}
                    {t.total_avaliacoes !== null && ` · ${numeroBR(t.total_avaliacoes)} avaliações`}
                  </li>
                ))}
              </ul>
            )}
            <p className="panorama-nota">Levantado em {dataCurta(`${p.concorrencia.dia}T12:00:00Z`)}.</p>
          </>
        ) : (
          <p className="vazio">Ainda sem análise da concorrência. A rotina olha as empresas próximas toda segunda-feira.</p>
        )}
      </section>
    </div>
  );
}

// Aparições no Google por dia, nos últimos 30 dias. A escala começa em zero.
function GraficoAparicoes({ valores, ate }: { valores: (number | null)[]; ate: string | null }) {
  if (!valores.some((v) => v !== null)) {
    return <p className="vazio">Ainda sem aparições lidas para desenhar os últimos 30 dias.</p>;
  }
  const { linha, area } = pontosDoGrafico(valores, 560, 150);
  return (
    <figure className="graf-aparicoes">
      <figcaption>Aparições no Google, por dia</figcaption>
      <svg viewBox="0 0 560 150" role="img" aria-label="Aparições no Google por dia, nos últimos 30 dias">
        <line className="graf-grade" x1="0" y1="0" x2="560" y2="0" />
        <line className="graf-grade" x1="0" y1="75" x2="560" y2="75" />
        <line className="graf-base" x1="0" y1="150" x2="560" y2="150" />
        <polygon className="graf-area" points={area} />
        <polyline className="graf-linha" points={linha} />
      </svg>
      <p className="graf-eixo">
        <span>30 dias atrás</span>
        <span>{ate ? `Até ${diaCurto(ate)}` : ""}</span>
      </p>
    </figure>
  );
}

// A nota da conta: o número em destaque, a faixa e cada parte com o peso e o que a sustenta
function SaudeDaConta({ conta }: { conta: RetratoDoCliente }) {
  const s = conta.saude;
  return (
    <section className={`panorama-bloco panorama-saude saude-${s.faixa}`} aria-labelledby="t-saude">
      <div className="saude-topo">
        <div>
          <h2 id="t-saude">Saúde da conta</h2>
          <p className="panorama-nota">
            Nota com base em {s.usadas} de {s.partes.length} partes. Parte sem dado não entra na conta.
          </p>
        </div>
        <div className="saude-numero" aria-label={s.pontos === null ? "Sem nota ainda" : `Nota ${s.pontos} de 100, ${FAIXAS[s.faixa]}`}>
          <strong>{s.pontos ?? "–"}</strong>
          <span>{FAIXAS[s.faixa]}</span>
        </div>
      </div>
      <ul className="saude-partes">
        {s.partes.map((parte) => (
          <li key={parte.chave} className={parte.proporcao === null ? "saude-parte-sem" : undefined}>
            <span className="saude-parte-nome">
              {parte.nome} <span className="saude-peso">peso {parte.peso}</span>
            </span>
            <span className="saude-parte-barra" aria-hidden="true">
              <span style={{ width: `${Math.round((parte.proporcao ?? 0) * 100)}%` }} />
            </span>
            <span className="saude-parte-detalhe">{parte.detalhe}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Numero({ nome, valor, detalhe, href, alerta }: { nome: string; valor: number; detalhe: string; href?: string; alerta?: boolean }) {
  const conteudo = (
    <>
      <p className="panorama-kpi-nome">{nome}</p>
      <p className="panorama-kpi-valor">{numeroBR(valor)}</p>
      <p className="panorama-kpi-var">{detalhe}</p>
    </>
  );
  return href ? (
    <Link href={href} className={`panorama-kpi panorama-kpi-link${alerta ? " panorama-kpi-alerta" : ""}`}>
      {conteudo}
    </Link>
  ) : (
    <div className={`panorama-kpi${alerta ? " panorama-kpi-alerta" : ""}`}>{conteudo}</div>
  );
}
