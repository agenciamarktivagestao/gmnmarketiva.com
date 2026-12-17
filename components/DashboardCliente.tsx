import Link from "next/link";
import { ItemPendencia } from "./ItemPendencia";
import { SeloConferencia } from "./SeloConferencia";
import { fraseDaVariacao, numeroBR, variacao, diaCurto, type Comparacao, type Totais } from "@/lib/desempenho";
import { TIPO_EVENTO, dataCurta, hora } from "@/lib/rotulos";
import type { posicaoDaEmpresa } from "@/lib/concorrencia";
import type { RetratoDoCliente } from "@/lib/retrato-cliente";
import { FAIXAS } from "@/lib/saude";
import { CartaoGoogle } from "./CartaoGoogle";
import type { Cliente, Evento, Pendencia } from "@/lib/tipos";

export type Panorama = {
  cliente: Cliente;
  conta: RetratoDoCliente;
  numeros: { comparacao: Comparacao; ate: string } | null;
  nota: { nota: number; total: number | null; dia: string } | null;
  feito: { recentes: Evento[]; grupos: { chave: string; nome: string; n: number }[]; conferidos: number; conferiveis: number };
  pendencias: { abertas: Pendencia[]; altas: number };
  avaliacoesRuins: number;
  camposFora: number;
  previa: { capa: string | null; foto: string | null };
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
const plural = (n: number, um: string, varios: string) => `${numeroBR(n)} ${n === 1 ? um : varios}`;
const CONTRA = "em relação aos 7 dias anteriores";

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

  return (
    <div className="panorama">
      <section className="panorama-topo" aria-labelledby="t-trabalho">
        <CartaoGoogle cliente={p.cliente} capa={p.previa.capa} foto={p.previa.foto} nota={p.nota} />
        <div className="panorama-trabalho">
          <h2 id="t-trabalho">Nosso trabalho nesta conta</h2>
          <p className="panorama-nota">Últimos 30 dias: o que fizemos e o que ainda pede decisão.</p>
          <div className="panorama-trabalho-numeros">
            <Numero nome="Ações nossas" valor={totalAcoes} detalhe="nos últimos 30 dias" />
            <Numero nome="Conferidas no Google" valor={p.feito.conferidos} detalhe={conferidasDetalhe} />
            <Numero nome="Pendências abertas" valor={pendencias.length} detalhe={altasDetalhe} href="#t-falta" alerta={p.pendencias.altas > 0} />
          </div>
        </div>
      </section>
      <SaudeDaConta conta={p.conta} />

      <section className="panorama-bloco" aria-labelledby="t-falta">
        <h2 id="t-falta">O que falta</h2>
        {pendencias.length === 0 ? (
          <p className="vazio">Nenhuma pendência aberta para este cliente.</p>
        ) : (
          <>
            <ul className="lista-pend">
              {pendencias.slice(0, 5).map((pd) => (
                <ItemPendencia key={pd.id} p={pd} podeEditar={p.podeEditar} mostrarCliente={false} />
              ))}
            </ul>
            {pendencias.length > 5 && (
              <p className="panorama-atalho">
                <Link className="link-secao" href={`${base}/perfil`}>
                  Ver todas as {pendencias.length} pendências no perfil
                </Link>
              </p>
            )}
          </>
        )}
      </section>

      <section className="panorama-bloco" aria-labelledby="t-numeros">
        <h2 id="t-numeros">Números</h2>
        <h3 className="panorama-subtitulo">Google, últimos 7 dias</h3>
        {atual && antes ? (
          <>
            <div className="panorama-kpis">
              <Kpi nome="Aparições no Google" atual={atual.aparicoes} antes={antes.aparicoes} comparavel={comparavel} />
              <Kpi nome="Ligações" atual={atual.ligacoes} antes={antes.ligacoes} comparavel={comparavel} />
              <Kpi nome="Pedidos de rota" atual={atual.rotas} antes={antes.rotas} comparavel={comparavel} />
              <Kpi nome="Cliques no site" atual={atual.cliques_site} antes={antes.cliques_site} comparavel={comparavel} />
            </div>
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

        <h3 className="panorama-subtitulo">Avaliações, últimos 30 dias</h3>
        {p.conta.avaliacoes ? (
          <div className="panorama-kpis">
            <Numero nome="Recebidas" valor={p.conta.avaliacoes.recebidas} detalhe="escritas pelas pessoas" />
            <Numero
              nome="Respondidas"
              valor={p.conta.avaliacoes.respondidas}
              detalhe={
                p.conta.avaliacoes.recebidas > 0
                  ? `${Math.round((100 * p.conta.avaliacoes.respondidas) / p.conta.avaliacoes.recebidas)}% das recebidas`
                  : "nenhuma recebida"
              }
            />
            <Numero nome="Pendentes" valor={p.conta.avaliacoes.pendentes} detalhe="sem resposta ainda" href={`${base}/desempenho#t-avaliacoes`} />
            <Numero
              nome="A verificar"
              valor={p.conta.avaliacoesRuins}
              detalhe="notas baixas à espera de decisão"
              href="/avaliacoes-ruins"
              alerta={p.conta.avaliacoesRuins > 0}
            />
          </div>
        ) : (
          <p className="vazio">Ainda não há avaliações lidas para este perfil. A rotina lê as avaliações a cada noite.</p>
        )}
        <p className="panorama-atalho">
          <Link className="link-secao" href={`${base}/desempenho`}>
            Ver os números completos
          </Link>
        </p>
      </section>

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

function Kpi({ nome, atual, antes, comparavel }: { nome: string; atual: number; antes: number; comparavel: boolean }) {
  return (
    <div className="panorama-kpi">
      <p className="panorama-kpi-nome">{nome}</p>
      <p className="panorama-kpi-valor">{numeroBR(atual)}</p>
      <p className="panorama-kpi-var">{comparavel ? fraseDaVariacao(variacao(atual, antes), CONTRA) : "Sem comparação ainda"}</p>
    </div>
  );
}
