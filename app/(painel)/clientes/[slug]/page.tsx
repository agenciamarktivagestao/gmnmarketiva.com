import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AvisoEspelho } from "@/components/AvisoEspelho";
import { DashboardCliente, type Panorama } from "@/components/DashboardCliente";
import { estadoConferencia } from "@/lib/conferencia";
import { contarPorGrupo } from "@/lib/semana";
import { posicaoDaEmpresa, soConcorrentes } from "@/lib/concorrencia";
import { estaAberta, ordenarPendencias } from "@/lib/rotulos";
import { comparar, reputacaoMaisRecente, somarDiasNaData, ultimoDiaComDado } from "@/lib/desempenho";
import { montarRetrato } from "@/lib/retrato-cliente";
import { midiaDaCategoria } from "@/lib/identidade";
import { serieDeAparicoes } from "@/lib/grafico-aparicoes";
import {
  lerPerfil,
  listarAlertasAvaliacao,
  listarAvaliacoesPorDia,
  listarClientes,
  listarConcorrentes,
  listarDesempenho,
  listarDiagnosticos,
  listarEventosDesde,
  listarMidias,
  listarPendencias,
  listarReputacao,
  usuarioAtual,
} from "@/lib/dados";
import { otimizacaoDoPerfil } from "@/lib/cartao-conta";
import { situacaoDoEspelho } from "@/lib/perfil";
import { diaChave, inicioDaBusca, paraOCliente } from "@/lib/semana";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const cliente = (await listarClientes()).find((c) => c.slug === slug);
  return { title: cliente?.nome ?? "Cliente" };
}

const DIAS_DO_FEITO = 30;

// Visão geral do cliente: a nota da conta, o que falta, como está, o que foi feito e a concorrência.
export default async function PaginaCliente({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const agora = new Date();
  const hoje = diaChave(agora);
  const [usuario, clientes, pendencias, diagnosticos, eventos, alertas, reputacao, midias] = await Promise.all([
    usuarioAtual(),
    listarClientes(),
    listarPendencias(),
    listarDiagnosticos(),
    listarEventosDesde(inicioDaBusca(agora, DIAS_DO_FEITO)),
    listarAlertasAvaliacao(),
    listarReputacao(somarDiasNaData(hoje, -45)),
    listarMidias(),
  ]);
  const cliente = clientes.find((c) => c.slug === slug);
  if (!cliente) notFound();

  // Números: 30 dias do Google, para o gráfico, e as duas semanas que a comparação de 7 dias precisa
  const dias = await listarDesempenho(somarDiasNaData(hoje, -35), cliente.id);
  const ate = ultimoDiaComDado(dias);
  const comparacao = ate === null ? null : comparar(dias, ate);
  const aparicoes30 = ate === null ? [] : serieDeAparicoes(dias, ate, 30);
  const rep = reputacaoMaisRecente(reputacao).get(cliente.id);
  const retrato = await listarConcorrentes(cliente.id).catch(() => null);
  const avaliacoesDias = await listarAvaliacoesPorDia(somarDiasNaData(hoje, -29), cliente.id).catch(() => []);
  const concorrentes = retrato ? soConcorrentes(retrato.lugares.map((l) => ({ lugar_id: l.nome, ...l })), cliente.nome) : [];
  const minha = { nota: rep?.nota ?? null, total: rep?.total_avaliacoes ?? null };
  const posicao = posicaoDaEmpresa(minha, concorrentes);

  const feitos = paraOCliente(eventos.filter((e) => e.cliente_id === cliente.id)).sort((a, b) => b.ocorreu_em.localeCompare(a.ocorreu_em));
  const conferiveis = feitos.filter((e) => estadoConferencia(e) !== null).length;
  const conferidos = feitos.filter((e) => estadoConferencia(e) === "conferido").length;

  const abertas = ordenarPendencias(pendencias.filter((p) => p.cliente_id === cliente.id && estaAberta(p)));
  const diagnostico = diagnosticos.get(cliente.id);
  const perfil = await lerPerfil(cliente, diagnostico);
  const otimizacao = otimizacaoDoPerfil(diagnostico?.campos);
  const ruins = alertas.filter((a) => a.cliente_id === cliente.id && a.situacao === "nova").length;
  const altas = abertas.filter((p) => p.prioridade === "alta").length;

  const conta = montarRetrato({
    hoje,
    dias,
    avaliacoesDias,
    campos: diagnostico?.campos,
    nota: rep && rep.nota !== null ? { nota: rep.nota, total: rep.total_avaliacoes, dia: rep.dia } : null,
    posicaoNota: posicao.posicao_nota,
    concorrentes: posicao.total_concorrentes,
    decisoes: abertas.length,
    altas,
    avaliacoesRuins: ruins,
  });

  const panorama: Panorama = {
    cliente,
    numeros: comparacao && ate ? { comparacao, ate } : null,
    aparicoes30,
    nota: rep && rep.nota !== null ? { nota: rep.nota, total: rep.total_avaliacoes, dia: rep.dia } : null,
    feito: {
      recentes: feitos.slice(0, 5),
      grupos: contarPorGrupo(feitos).filter((g) => g.n > 0),
      conferidos,
      conferiveis,
    },
    pendencias: { abertas, altas },
    avaliacoesRuins: ruins,
    camposFora: Object.values(diagnostico?.campos ?? {}).filter((c) => c.nivel !== "ok").length,
    podeEditar: usuario?.papel === "admin" || usuario?.papel === "editor",
    concorrencia: retrato
      ? {
          dia: retrato.dia,
          minha,
          posicao,
          top: [...concorrentes].sort((a, b) => (b.total_avaliacoes ?? 0) - (a.total_avaliacoes ?? 0)).slice(0, 3),
        }
      : null,
    conta,
    previa: { capa: midiaDaCategoria(midias, cliente.id, "COVER"), foto: midiaDaCategoria(midias, cliente.id, "PROFILE") },
    perfil: perfil?.dados ?? null,
    espelho: situacaoDoEspelho(perfil),
    otimizacao,
  };

  return (
    <>
      <AvisoEspelho clienteId={cliente.id} perfil={perfil} />
      <DashboardCliente {...panorama} />
    </>
  );
}
