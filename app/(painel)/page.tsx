import Link from "next/link";
import { Atencao } from "@/components/Atencao";
import { CartaoCliente } from "@/components/CartaoCliente";
import { Matriz } from "@/components/Matriz";
import { separarAlertas } from "@/lib/avaliacoes-ruins";
import { posicaoDaEmpresa, soConcorrentes } from "@/lib/concorrencia";
import { situacaoDaConexao, textoDaSituacao } from "@/lib/conexao-gbp";
import {
  contarNovidadesNaoVistas,
  lerAjustesRotina,
  listarAjustesClientes,
  listarAlertasAvaliacao,
  listarAvaliacoesPorDia,
  listarClientes,
  listarConcorrentes,
  listarConexoesGbp,
  listarConteudos,
  listarDesempenho,
  listarDiagnosticos,
  listarDiretrizes,
  listarEventosDesde,
  listarMidias,
  listarPendencias,
  listarReputacao,
  listarServicos,
  usuarioAtual,
} from "@/lib/dados";
import { fotoDoPerfil } from "@/lib/identidade";
import { dataCurta, estaAberta } from "@/lib/rotulos";
import { HORA_LIMITE_DA_ROTINA, calcularAtencao, nadaPedeAtencao } from "@/lib/alertas";
import { FUSO, diaChave, inicioDaBusca, montarSemana } from "@/lib/semana";
import { reputacaoMaisRecente, somarDiasNaData, type DiaDesempenho, type DiaDoCliente } from "@/lib/desempenho";
import { montarRetrato } from "@/lib/retrato-cliente";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default async function Painel({ searchParams }: { searchParams: Promise<{ ordem?: string }> }) {
  const busca = await searchParams;
  const porNome = busca.ordem === "nome";
  const usuario = await usuarioAtual();
  const novidades = usuario ? await contarNovidadesNaoVistas(usuario.email) : 0;
  const agora = new Date();
  const hoje = diaChave(agora);
  const [clientes, diagnosticos, pendencias, conteudos, midias, servicos, diretrizes, eventosDaSemana] = await Promise.all([
    listarClientes(),
    listarDiagnosticos(),
    listarPendencias(),
    listarConteudos(),
    listarMidias(),
    listarServicos(),
    listarDiretrizes(),
    listarEventosDesde(inicioDaBusca(agora)),
  ]);
  const semana = montarSemana(eventosDaSemana, agora);
  // Avaliações ruins sem decisão: é um complemento, então se a leitura falhar (tabela ainda não criada, por exemplo) o Painel segue sem elas
  const alertasAvaliacao = await listarAlertasAvaliacao().catch(() => []);
  const idsDosClientes = new Set(clientes.map((c) => c.id));
  const avaliacoesRuins = separarAlertas(
    alertasAvaliacao.filter((a) => idsDosClientes.has(a.cliente_id)),
    agora,
  ).novas;
  // Ajustes da rotina (aviso de rotina pausada e clientes pausados): é um complemento, então se a leitura falhar o Painel segue sem eles
  const [ajustes, ajustesClientes, conexoes, reputacao, dias30] = await Promise.all([
    lerAjustesRotina().catch(() => null),
    listarAjustesClientes().catch(() => []),
    // Conexões com o Google: complemento, então se a leitura falhar o cartão só deixa de mostrar a fonte
    listarConexoesGbp().catch(() => new Map()),
    listarReputacao(somarDiasNaData(hoje, -45)).catch(() => []),
    listarDesempenho(somarDiasNaData(hoje, -21)).catch(() => [] as DiaDoCliente[]),
  ]);
  const rotinaPausada = ajustes ? !ajustes.ativa : false;
  const horaEmBrasilia = Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hourCycle: "h23" }).format(agora));
  const atencao = calcularAtencao({
    semana,
    clienteIds: clientes.map((c) => c.id),
    pausados: new Set(ajustesClientes.filter((a) => a.pausada).map((a) => a.cliente_id)),
    rotinaAtiva: !rotinaPausada,
    passouDoPrazo: horaEmBrasilia >= HORA_LIMITE_DA_ROTINA,
    avaliacoesRuins,
  });
  const textosEsperam = conteudos.filter((c) => c.status === "rascunho").length;
  const imagensNaFila = midias.filter((m) => m.status === "na_fila").length;
  const servicosEsperam = servicos.filter((s) => s.status === "sugerido").length;
  const tonsParaRever = diretrizes.filter((d) => d.cliente_id && !d.revisado).length;
  // Serviços e imagens são por cliente: o atalho leva ao cliente que tem mais itens esperando
  const maisFrequente = (ids: string[]) => {
    const contagem = new Map<string, number>();
    ids.forEach((id) => contagem.set(id, (contagem.get(id) ?? 0) + 1));
    const [id] = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    return clientes.find((c) => c.id === id);
  };
  const clienteServicos = maisFrequente(servicos.filter((s) => s.status === "sugerido").map((s) => s.cliente_id));
  const clienteImagens = maisFrequente(midias.filter((m) => m.status === "na_fila").map((m) => m.cliente_id));
  const resumo = [
    { href: "/conteudo?situacao=rascunho", n: textosEsperam, um: "texto espera aprovação", varios: "textos esperam aprovação" },
    {
      href: clienteServicos ? `/clientes/${clienteServicos.slug}/servicos` : "",
      n: servicosEsperam,
      um: "serviço sugerido espera decisão",
      varios: "serviços sugeridos esperam decisão",
    },
    {
      href: clienteImagens ? `/clientes/${clienteImagens.slug}/imagens` : "",
      n: imagensNaFila,
      um: "imagem na fila para o Google",
      varios: "imagens na fila para o Google",
    },
    { href: "/diretrizes", n: tonsParaRever, um: "tom de cliente para revisar", varios: "tons de clientes para revisar" },
  ];
  // Contadores zerados não aparecem: só entra o que precisa de você
  const resumoVisivel = resumo.filter((r) => r.n > 0);
  const abertas = pendencias.filter(estaAberta);
  const esperam = pendencias.filter((p) => p.quem === "voce" && p.status === "aberta");
  const altasEsperam = esperam.filter((p) => p.prioridade === "alta").length;
  // O resto das abertas não precisa de você agora
  const aprovadas = abertas.filter((p) => p.status === "aprovada").length;
  const rotinaFaz = abertas.filter((p) => p.status === "aberta" && p.quem === "eu").length;
  const bloqueadas = abertas.filter((p) => p.status === "aberta" && p.quem === "bloq").length;
  const outras = [
    aprovadas > 0 && `${plural(aprovadas, "já aprovada aguarda", "já aprovadas aguardam")} a rotina`,
    rotinaFaz > 0 && `${plural(rotinaFaz, "a rotina faz sozinha", "a rotina faz sozinhas")}`,
    bloqueadas > 0 && `${plural(bloqueadas, "depende", "dependem")} de Chrome ou de plano pago`,
  ].filter((t): t is string => !!t);
  const geraisEsperam = esperam.filter((p) => !p.cliente_id);
  const leitura = [...diagnosticos.values()].map((d) => d.lido_em).sort().at(-1);

  // Dados do Google por cliente: desempenho dos últimos 21 dias, avaliações dos últimos 30, concorrência e nota
  const diasDoCliente = new Map<string, DiaDesempenho[]>();
  dias30.forEach((d) => {
    const lista = diasDoCliente.get(d.cliente_id) ?? [];
    lista.push(d);
    diasDoCliente.set(d.cliente_id, lista);
  });
  const retratos = await Promise.all(
    clientes.map(async (c) => {
      const [avaliacoesDias, retrato] = await Promise.all([
        listarAvaliacoesPorDia(somarDiasNaData(hoje, -29), c.id).catch(() => []),
        listarConcorrentes(c.id).catch(() => null),
      ]);
      const rep = reputacaoMaisRecente(reputacao).get(c.id);
      const minha = { nota: rep?.nota ?? null, total: rep?.total_avaliacoes ?? null };
      const posicao = retrato
        ? posicaoDaEmpresa(minha, soConcorrentes(retrato.lugares.map((l) => ({ lugar_id: l.nome, ...l })), c.nome))
        : null;
      const minhas = esperam.filter((p) => p.cliente_id === c.id);
      const conexao = situacaoDaConexao(conexoes.get(c.id) ?? null, agora);
      return {
        c,
        fonte: ["erro", "parada", "nunca_lida"].includes(conexao) ? textoDaSituacao(conexao) : null,
        decisoes: minhas.length,
        altas: minhas.filter((p) => p.prioridade === "alta").length,
        ruins: avaliacoesRuins.filter((a) => a.cliente_id === c.id).length,
        retrato: montarRetrato({
          hoje,
          dias: diasDoCliente.get(c.id) ?? [],
          avaliacoesDias,
          campos: diagnosticos.get(c.id)?.campos,
          nota: rep && rep.nota !== null ? { nota: rep.nota, total: rep.total_avaliacoes, dia: rep.dia } : null,
          posicaoNota: posicao?.posicao_nota ?? null,
          concorrentes: posicao?.total_concorrentes ?? 0,
          decisoes: minhas.length,
          altas: minhas.filter((p) => p.prioridade === "alta").length,
          avaliacoesRuins: avaliacoesRuins.filter((a) => a.cliente_id === c.id).length,
        }),
      };
    }),
  );
  // A conta que mais pede atenção vem primeiro; sem nota, vai para o fim
  const nome = (a: { c: { nome: string } }, b: { c: { nome: string } }) => a.c.nome.localeCompare(b.c.nome, "pt-BR");
  const pior = (a: (typeof retratos)[number], b: (typeof retratos)[number]) =>
    (a.retrato.saude.pontos ?? 101) - (b.retrato.saude.pontos ?? 101) || b.decisoes - a.decisoes || nome(a, b);
  const cartoes = [...retratos].sort(porNome ? nome : pior);
  const clientesNaOrdem = cartoes.map((x) => x.c);
  const href = (ordem?: string) => (ordem ? `/?ordem=${ordem}` : "/");

  return (
    <>
      {novidades > 0 && (
        <p className="aviso-novidades">
          <span>
            {novidades === 1 ? "1 novidade no sistema desde a sua última visita." : `${novidades} novidades no sistema desde a sua última visita.`}
          </span>
          <Link href="/novidades">Ver o que mudou</Link>
        </p>
      )}
      {rotinaPausada && (
        <p className="aviso-novidades">
          <span>A rotina da madrugada está pausada: ela não altera nenhum perfil até você ligar de novo.</span>
          <Link href="/rotina">Abrir Rotina</Link>
        </p>
      )}
      <section className="abertura">
        <h1>
          {esperam.length === 0
            ? "Nada espera a sua decisão"
            : `${plural(esperam.length, "decisão espera", "decisões esperam")} por você`}
        </h1>
        <p className="lead">
          {esperam.length > 0 && altasEsperam > 0 && `Destas, ${plural(altasEsperam, "é de prioridade alta", "são de prioridade alta")}. `}
          {outras.length > 0
            ? `Outras ${abertas.length - esperam.length} não precisam de você agora: ${outras.join("; ")}.`
            : esperam.length === 0
              ? "A rotina segue com o que já foi aprovado."
              : ""}
        </p>
        {esperam.length > 0 && (
          <p className="abertura-acoes">
            <Link className="btn btn-primario" href="/pendencias/triagem?quem=voce">
              Decidir uma por vez
            </Link>
            <Link className="link-secao" href="/pendencias?quem=voce">
              Ver a lista das {esperam.length}
            </Link>
          </p>
        )}
      </section>

      {/* Avaliações ruins aparecem em cada cliente, então este bloco só cuida do que é do sistema: rotina, falhas e clientes sem ação */}
      {!rotinaPausada && !nadaPedeAtencao({ ...atencao, avaliacoesRuins: { total: 0, recentes: [] } }) && (
        <Atencao atencao={{ ...atencao, avaliacoesRuins: { total: 0, recentes: [] } }} clientes={clientes} dias={semana.dias} />
      )}

      {resumoVisivel.length > 0 && (
        <section className="faixa-numeros" aria-label="Também esperam você">
          {resumoVisivel.map((r) => {
            const conteudo = (
              <>
                <strong>{r.n}</strong>
                <span>{r.n === 1 ? r.um : r.varios}</span>
              </>
            );
            return r.href ? (
              <Link key={r.um} href={r.href} className="faixa-numero">
                {conteudo}
              </Link>
            ) : (
              <div key={r.um} className="faixa-numero">
                {conteudo}
              </div>
            );
          })}
        </section>
      )}

      <section aria-labelledby="t-clientes">
        <div className="secao-topo">
          <h2 id="t-clientes">Seus clientes</h2>
          <Link href={href(porNome ? undefined : "nome")} className="chip" aria-current={porNome ? "true" : undefined}>
            Ordem alfabética
          </Link>
        </div>
        <p className="dica-secao">
          Cada cartão é uma conta: a nota junta perfil completo, avaliações respondidas, posição entre as empresas próximas, tendência das aparições e o que pede decisão.{" "}
          {porNome ? "Em ordem alfabética." : "As contas que mais pedem atenção aparecem primeiro."}
          {leitura && ` Leitura de ${dataCurta(`${leitura}T12:00:00Z`)}, com dados dos últimos 30 dias.`}
        </p>

        {geraisEsperam.length > 0 && (
          <p className="aviso-novidades">
            <span>
              {plural(geraisEsperam.length, "decisão geral espera", "decisões gerais esperam")} você. Valem para todos os perfis, não para um só.
            </span>
            <Link href="/pendencias?quem=voce&cliente=todos">Ver</Link>
          </p>
        )}

        <ul className="cartoes-clientes">
          {cartoes.map((x) => (
            <li key={x.c.id}>
              <CartaoCliente
                slug={x.c.slug}
                nome={x.c.nome}
                categoria={x.c.categoria}
                cidade={x.c.cidade}
                retrato={x.retrato}
                fonte={x.fonte}
                foto={fotoDoPerfil(midias, x.c.id)}
              />
            </li>
          ))}
        </ul>
      </section>

      <details className="nova matriz-caixa">
        <summary>Comparar todos os perfis numa tabela</summary>
        <Matriz clientes={clientesNaOrdem} diagnosticos={diagnosticos} pendencias={pendencias} soProblema={false} ordenarPorAbertas={false} />
      </details>
    </>
  );
}
