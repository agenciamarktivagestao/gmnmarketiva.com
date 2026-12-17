import Link from "next/link";
import { Atencao } from "@/components/Atencao";
import { separarAlertas } from "@/lib/avaliacoes-ruins";
import { Fase } from "@/components/Fase";
import { Matriz } from "@/components/Matriz";
import { situacaoDaConexao, textoDaSituacao } from "@/lib/conexao-gbp";
import {
  contarNovidadesNaoVistas,
  lerAjustesRotina,
  listarAjustesClientes,
  listarAlertasAvaliacao,
  listarClientes,
  listarConexoesGbp,
  listarConteudos,
  listarDiagnosticos,
  listarDiretrizes,
  listarEventosDesde,
  listarMidias,
  listarPendencias,
  listarServicos,
  usuarioAtual,
} from "@/lib/dados";
import { CAMPOS, dataCurta, estaAberta } from "@/lib/rotulos";
import { HORA_LIMITE_DA_ROTINA, calcularAtencao, nadaPedeAtencao } from "@/lib/alertas";
import { FUSO, inicioDaBusca, montarSemana, resumirPorCliente } from "@/lib/semana";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default async function Painel({ searchParams }: { searchParams: Promise<{ ordem?: string }> }) {
  const busca = await searchParams;
  const porNome = busca.ordem === "nome";
  const usuario = await usuarioAtual();
  const novidades = usuario ? await contarNovidadesNaoVistas(usuario.email) : 0;
  const agora = new Date();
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
  const [ajustes, ajustesClientes, conexoes] = await Promise.all([
    lerAjustesRotina().catch(() => null),
    listarAjustesClientes().catch(() => []),
    // Conexões com o Google: complemento, então se a leitura falhar a linha do cliente só deixa de mostrar a fonte
    listarConexoesGbp().catch(() => new Map()),
  ]);
  const porCliente = resumirPorCliente(semana);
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

  // Uma linha por cliente: quantas decisões esperam e o que falta no perfil, em palavras
  const linhas = clientes.map((c) => {
    const campos = CAMPOS.flatMap((x) => {
      const k = diagnosticos.get(c.id)?.campos?.[x.chave];
      return k ? [{ nome: x.nome, nivel: k.nivel }] : [];
    });
    const minhas = esperam.filter((p) => p.cliente_id === c.id);
    // A fonte só aparece quando precisa de atenção: conexão ok não polui a linha
    const situacao = situacaoDaConexao(conexoes.get(c.id) ?? null, agora);
    const fonte = ["erro", "parada", "nunca_lida"].includes(situacao) ? textoDaSituacao(situacao) : null;
    return {
      c,
      lido: campos.length > 0,
      falta: campos.filter((x) => x.nivel === "falta").map((x) => x.nome),
      rever: campos.filter((x) => x.nivel === "rever").map((x) => x.nome),
      esperam: minhas.length,
      altas: minhas.filter((p) => p.prioridade === "alta").length,
      acoes: porCliente[c.id]?.total ?? 0,
      ruins: avaliacoesRuins.filter((a) => a.cliente_id === c.id).length,
      fonte,
    };
  });
  const nome = (a: { c: { nome: string } }, b: { c: { nome: string } }) => a.c.nome.localeCompare(b.c.nome, "pt-BR");
  linhas.sort(porNome ? nome : (a, b) => b.esperam - a.esperam || b.altas - a.altas || b.falta.length - a.falta.length || nome(a, b));
  const clientesNaOrdem = linhas.map((l) => l.c);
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
          {porNome ? "Em ordem alfabética." : "Primeiro os que têm mais decisões esperando."} Toque num cliente para ver o perfil dele e decidir ali.
          {leitura && ` Leitura de ${dataCurta(`${leitura}T12:00:00Z`)}, com dados dos últimos 30 dias.`}
        </p>
        <div className="clientes-caixa">
        <div className="clientes-cabecalho" aria-hidden="true">
          <span>Cliente</span>
          <span>Perfil</span>
          <span>Sinais</span>
          <span>Decisões</span>
        </div>
        <ul className="clientes-lista">
          {geraisEsperam.length > 0 && (
            <li>
              <Link href="/pendencias?quem=voce&cliente=todos" className="cliente-linha">
                <span className="cliente-nome">Pendências gerais</span>
                <span className="cliente-falta">Valem para todos os perfis, não para um só.</span>
                <span className="cliente-conta">
                  <strong>{geraisEsperam.length}</strong>
                  <span>{geraisEsperam.length === 1 ? "decisão" : "decisões"}</span>
                </span>
              </Link>
            </li>
          )}
          {linhas.map((l) => (
            <li key={l.c.id}>
              <Link href={`/clientes/${l.c.slug}`} className="cliente-linha">
                <span className="cliente-nome">{l.c.nome}</span>
                <span className="cliente-sinais">
                  <span>
                    {plural(l.acoes, "ação", "ações")} nos últimos 7 dias
                  </span>
                  {l.ruins > 0 && <span className="cliente-sinal-alerta">{plural(l.ruins, "avaliação ruim sem tratamento", "avaliações ruins sem tratamento")}</span>}
                  {l.fonte && <span className="cliente-sinal-alerta">{l.fonte}</span>}
                </span>
                <span className="cliente-falta">
                  {!l.lido ? (
                    "A rotina ainda não leu este perfil."
                  ) : l.falta.length === 0 && l.rever.length === 0 ? (
                    "Tudo em ordem."
                  ) : (
                    <>
                      {l.falta.length > 0 && (
                        <span>
                          <Fase nivel="falta" /> <strong>Falta:</strong> {l.falta.join(", ")}.
                        </span>
                      )}
                      {l.rever.length > 0 && (
                        <span>
                          <Fase nivel="rever" /> <strong>A rever:</strong> {l.rever.join(", ")}.
                        </span>
                      )}
                    </>
                  )}
                </span>
                <span className={`cliente-conta${l.esperam === 0 ? " cliente-conta-zero" : ""}`}>
                  {l.esperam === 0 ? (
                    <span>Nada espera</span>
                  ) : (
                    <>
                      <strong>{l.esperam}</strong>
                      <span>{l.esperam === 1 ? "decisão" : "decisões"}</span>
                      {l.altas > 0 && <span className="cliente-altas">{l.altas === 1 ? "1 alta" : `${l.altas} altas`}</span>}
                    </>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        </div>
      </section>

      <details className="nova matriz-caixa">
        <summary>Comparar todos os perfis numa tabela</summary>
        <ul className="legenda" aria-label="Legenda">
          <li>
            <Fase nivel="ok" /> Em ordem
          </li>
          <li>
            <Fase nivel="rever" /> A rever
          </li>
          <li>
            <Fase nivel="falta" /> Falta
          </li>
        </ul>
        <Matriz clientes={clientesNaOrdem} diagnosticos={diagnosticos} pendencias={pendencias} soProblema={false} ordenarPorAbertas={false} />
      </details>
    </>
  );
}
