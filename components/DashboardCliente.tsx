import Link from "next/link";
import { ItemPendencia } from "./ItemPendencia";
import { SeloConferencia } from "./SeloConferencia";
import { fraseDaVariacao, numeroBR, variacao, diaCurto, type Comparacao, type Totais } from "@/lib/desempenho";
import { TIPO_EVENTO, dataCurta, hora } from "@/lib/rotulos";
import type { posicaoDaEmpresa } from "@/lib/concorrencia";
import type { Cliente, Evento, Pendencia } from "@/lib/tipos";

export type Panorama = {
  cliente: Cliente;
  numeros: { comparacao: Comparacao; ate: string } | null;
  nota: { nota: number; total: number | null; dia: string } | null;
  feito: { recentes: Evento[]; grupos: { chave: string; nome: string; n: number }[]; conferidos: number; conferiveis: number };
  pendencias: { abertas: Pendencia[]; altas: number };
  avaliacoesRuins: number;
  camposFora: number;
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

// Visão geral do cliente: como está, o que foi feito e o que falta. Os detalhes ficam nas outras abas.
export function DashboardCliente(p: Panorama) {
  const base = `/clientes/${p.cliente.slug}`;
  const comparavel = p.numeros !== null && p.numeros.comparacao.atual.completa && p.numeros.comparacao.anterior.completa;
  const atual: Totais | null = p.numeros?.comparacao.atual.totais ?? null;
  const antes: Totais | null = p.numeros?.comparacao.anterior.totais ?? null;
  const faltaTotal = p.pendencias.abertas.length + p.avaliacoesRuins + p.camposFora;

  return (
    <div className="panorama">
      <section className="panorama-bloco panorama-bloco-destaque" aria-labelledby="t-falta">
        <h2 id="t-falta">O que falta</h2>
        {faltaTotal === 0 ? (
          <p className="vazio">Nada pendente para este cliente.</p>
        ) : (
          <ul className="panorama-falta">
            {p.pendencias.abertas.length > 0 && (
              <li>
                <strong>{plural(p.pendencias.abertas.length, "pendência aberta", "pendências abertas")}</strong>
                {p.pendencias.altas > 0 && ` · ${numeroBR(p.pendencias.altas)} de prioridade alta`}
              </li>
            )}
            {p.avaliacoesRuins > 0 && (
              <li>
                <Link className="link-secao" href="/avaliacoes-ruins">
                  {plural(p.avaliacoesRuins, "avaliação ruim sem tratamento", "avaliações ruins sem tratamento")}
                </Link>
              </li>
            )}
            {p.camposFora > 0 && (
              <li>
                <Link className="link-secao" href={`${base}/perfil`}>
                  {plural(p.camposFora, "campo do perfil a rever", "campos do perfil a rever")}
                </Link>
              </li>
            )}
          </ul>
        )}
        {p.pendencias.abertas.length > 0 && (
          <ul className="lista-pend">
            {p.pendencias.abertas.slice(0, 5).map((pd) => (
              <ItemPendencia key={pd.id} p={pd} podeEditar={p.podeEditar} mostrarCliente={false} />
            ))}
          </ul>
        )}
        {p.pendencias.abertas.length > 5 && (
          <p className="panorama-atalho">
            <Link className="link-secao" href={`${base}/perfil`}>
              Ver todas as {p.pendencias.abertas.length} pendências no perfil
            </Link>
          </p>
        )}
      </section>

      <section className="panorama-bloco" aria-labelledby="t-como-esta">
        <h2 id="t-como-esta">Como está</h2>
        {atual && antes ? (
          <>
            <div className="panorama-kpis">
              <Kpi nome="Aparições no Google" atual={atual.aparicoes} antes={antes.aparicoes} comparavel={comparavel} />
              <Kpi nome="Ligações" atual={atual.ligacoes} antes={antes.ligacoes} comparavel={comparavel} />
              <Kpi nome="Pedidos de rota" atual={atual.rotas} antes={antes.rotas} comparavel={comparavel} />
              <Kpi nome="Cliques no site" atual={atual.cliques_site} antes={antes.cliques_site} comparavel={comparavel} />
            </div>
            <p className="panorama-nota">
              Últimos 7 dias, até {diaCurto(p.numeros!.ate)}.{" "}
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
            {p.feito.conferiveis > 0 && (
              <p className="panorama-nota">
                {p.feito.conferidos} de {p.feito.conferiveis} ações já foram relidas no Google.
              </p>
            )}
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
                  Nota <strong>{nota(p.concorrencia.minha.nota)}</strong>: {p.concorrencia.posicao.posicao_nota}.º lugar entre{" "}
                  {p.concorrencia.posicao.total_concorrentes + 1} empresas próximas
                  {p.concorrencia.posicao.media_nota !== null && `. Média dos concorrentes: ${nota(p.concorrencia.posicao.media_nota)}`}.
                </>
              ) : (
                "Sem nota própria para comparar."
              )}
            </p>
            <p className="panorama-nota">
              {p.concorrencia.minha.total !== null && p.concorrencia.posicao.posicao_avaliacoes !== null ? (
                <>
                  {numeroBR(p.concorrencia.minha.total)} avaliações: {p.concorrencia.posicao.posicao_avaliacoes}.º lugar
                  {p.concorrencia.posicao.media_avaliacoes !== null && `. Média dos concorrentes: ${numeroBR(p.concorrencia.posicao.media_avaliacoes)}`}.
                </>
              ) : null}
            </p>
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

function Kpi({ nome, atual, antes, comparavel }: { nome: string; atual: number; antes: number; comparavel: boolean }) {
  return (
    <div className="panorama-kpi">
      <p className="panorama-kpi-nome">{nome}</p>
      <p className="panorama-kpi-valor">{numeroBR(atual)}</p>
      <p className="panorama-kpi-var">{comparavel ? fraseDaVariacao(variacao(atual, antes), CONTRA) : "Sem comparação ainda"}</p>
    </div>
  );
}
