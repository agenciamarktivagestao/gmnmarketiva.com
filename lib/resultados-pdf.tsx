import { Document, Image, Page, Rect, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { diaCompleto, diaCurto, numeroBR } from "./desempenho";
import type { Variacao } from "./desempenho";
import { LOGO_PDF, LOGO_PDF_PROPORCAO } from "./logo-pdf";
import type { ResultadoDoMes } from "./resultados";

// O PDF de resultados de um cliente. Só desenha o que montarResultado já calculou.
// Fonte Helvetica (já vem no PDF): cobre todas as letras acentuadas do português. Não usar símbolos como setas.

const COR = {
  preto: "#0a0b10",
  tinta: "#0d1017",
  suave: "#4b5366",
  linha: "#dde2ec",
  fundo: "#f3f6fc",
  azul: "#1457e6",
  azulEscuro: "#0f43b8",
  azulClaro: "#e6efff",
  sobe: "#0b6b3a",
  cai: "#c4161c",
};

const estilos = StyleSheet.create({
  pagina: { paddingTop: 0, paddingBottom: 56, paddingHorizontal: 0, fontFamily: "Helvetica", fontSize: 10, color: COR.tinta, lineHeight: 1.35 },
  topo: { backgroundColor: COR.azulEscuro, paddingHorizontal: 40, paddingVertical: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topoTexto: { color: "#ffffff", textAlign: "right" },
  topoTitulo: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  topoMes: { fontSize: 10, marginTop: 2, color: "#dbe7ff" },
  corpo: { paddingHorizontal: 40, paddingTop: 22 },
  cliente: { fontFamily: "Helvetica-Bold", fontSize: 22, lineHeight: 1.15 },
  sub: { marginTop: 3, fontSize: 11, color: COR.suave },
  lead: { marginTop: 14, fontSize: 11.5, lineHeight: 1.5 },
  kpis: { marginTop: 16, flexDirection: "row" },
  kpi: { flexGrow: 1, flexBasis: 0, borderWidth: 1, borderColor: COR.linha, borderRadius: 4, padding: 10, backgroundColor: COR.fundo },
  kpiNome: { fontSize: 9, color: COR.suave },
  kpiValor: { marginTop: 3, fontFamily: "Helvetica-Bold", fontSize: 24, lineHeight: 1.1 },
  kpiVar: { marginTop: 3, fontSize: 8.5 },
  nota: { marginTop: 8, fontSize: 8.5, color: COR.suave },
  secao: { marginTop: 18 },
  secaoTitulo: { fontFamily: "Helvetica-Bold", fontSize: 12, marginBottom: 2 },
  secaoDica: { fontSize: 8.5, color: COR.suave, marginBottom: 6 },
  eixo: { flexDirection: "row", justifyContent: "space-between", marginTop: 2 },
  eixoTexto: { fontSize: 8, color: COR.suave },
  colunas: { marginTop: 18, flexDirection: "row" },
  coluna: { flexGrow: 1, flexBasis: 0 },
  linhaBarra: { marginBottom: 7 },
  linhaBarraTopo: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  barraFundo: { height: 7, backgroundColor: COR.fundo, borderRadius: 3 },
  barra: { height: 7, backgroundColor: COR.azul, borderRadius: 3 },
  caixa: { marginTop: 18, borderWidth: 1, borderColor: COR.linha, borderRadius: 4, padding: 12 },
  caixaLinha: { flexDirection: "row", alignItems: "flex-end" },
  grande: { fontFamily: "Helvetica-Bold", fontSize: 26, lineHeight: 1.05 },
  grandeTexto: { marginLeft: 10, marginBottom: 3, fontSize: 10.5, flexShrink: 1 },
  tabela: { marginTop: 8, borderTopWidth: 1, borderTopColor: COR.linha },
  tabelaLinha: { flexDirection: "row", paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: COR.linha },
  tabelaCab: { fontFamily: "Helvetica-Bold", fontSize: 8.5, color: COR.suave },
  celula: { paddingRight: 8 },
  rodape: { position: "absolute", left: 40, right: 40, bottom: 24, borderTopWidth: 1, borderTopColor: COR.linha, paddingTop: 6, fontSize: 8, color: COR.suave, lineHeight: 1.4 },
});

const plural = (n: number, um: string, varios: string) => `${numeroBR(n)} ${n === 1 ? um : varios}`;
const dataDeHoje = (d: Date) => diaCompleto(d.toISOString().slice(0, 10));

// "subiu 18% em relação a outubro", "caiu 3", "igual". A palavra diz o mesmo que a cor.
function fraseDaVariacao(v: Variacao, contra: string): { texto: string; cor: string } {
  if (v.sentido === "igual") return { texto: `igual a ${contra}`, cor: COR.suave };
  const quanto = v.pct !== null ? `${Math.abs(v.pct)}%` : numeroBR(Math.abs(v.delta));
  return { texto: `${v.sentido} ${quanto} em relação a ${contra}`, cor: v.sentido === "subiu" ? COR.sobe : COR.cai };
}

const LARGURA_UTIL = 595.28 - 80; // página A4 menos as margens de 40 de cada lado

function GraficoDeBarras({ pontos }: { pontos: { dia: string; valor: number }[] }) {
  const altura = 110;
  const maximo = Math.max(1, ...pontos.map((p) => p.valor));
  const folga = 2;
  const larguraDaBarra = (LARGURA_UTIL - folga * (pontos.length - 1)) / pontos.length;
  return (
    <View wrap={false}>
      <Svg width={LARGURA_UTIL} height={altura} viewBox={`0 0 ${LARGURA_UTIL} ${altura}`}>
        <Rect x={0} y={altura - 0.5} width={LARGURA_UTIL} height={0.5} fill={COR.linha} />
        {pontos.map((p, i) => {
          const h = Math.max(p.valor > 0 ? 1 : 0, (p.valor / maximo) * (altura - 4));
          return <Rect key={p.dia} x={i * (larguraDaBarra + folga)} y={altura - h} width={larguraDaBarra} height={h} fill={COR.azul} />;
        })}
      </Svg>
      <View style={estilos.eixo}>
        <Text style={estilos.eixoTexto}>{diaCurto(pontos[0].dia)}</Text>
        <Text style={estilos.eixoTexto}>Dia mais forte: {numeroBR(maximo)} aparições</Text>
        <Text style={estilos.eixoTexto}>{diaCurto(pontos[pontos.length - 1].dia)}</Text>
      </View>
    </View>
  );
}

export function ResultadosPdf({
  cliente,
  resultado,
  geradoEm,
}: {
  cliente: { nome: string; categoria: string | null; cidade: string | null };
  resultado: ResultadoDoMes;
  geradoEm: Date;
}) {
  const r = resultado;
  const t = r.totais;
  const subtitulo = [cliente.categoria, cliente.cidade].filter(Boolean).join(", ");
  const contra = r.anteriorRotulo.split(" de ")[0]; // "outubro"
  const maiusculo = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const kpis: { nome: string; valor: number; variacao: Variacao | null }[] = [
    { nome: "Aparições no Google", valor: t.aparicoes, variacao: r.comparativo?.aparicoes ?? null },
    { nome: "Ligações", valor: t.ligacoes, variacao: r.comparativo?.ligacoes ?? null },
    { nome: "Pedidos de rota", valor: t.rotas, variacao: r.comparativo?.rotas ?? null },
    { nome: "Cliques no site", valor: t.cliques_site, variacao: r.comparativo?.cliques_site ?? null },
  ];
  const contatos = t.ligacoes + t.rotas + t.cliques_site;
  const av = r.avaliacoes;

  return (
    <Document title={`Resultados de ${cliente.nome} em ${r.rotulo}`} author="Marktiva" subject="Relatório mensal de resultados no Google" language="pt-BR" creator="Marktiva">
      <Page size="A4" style={estilos.pagina}>
        <View style={estilos.topo}>
          <Image src={LOGO_PDF} style={{ height: 24, width: 24 * LOGO_PDF_PROPORCAO }} />
          <View style={estilos.topoTexto}>
            <Text style={estilos.topoTitulo}>Relatório de resultados</Text>
            <Text style={estilos.topoMes}>{maiusculo(r.rotulo)}</Text>
          </View>
        </View>

        <View style={estilos.corpo}>
          <Text style={estilos.cliente}>{cliente.nome}</Text>
          {subtitulo !== "" && <Text style={estilos.sub}>{subtitulo}</Text>}

          <Text style={estilos.lead}>
            Em {r.rotulo}, o perfil de {cliente.nome} apareceu {plural(t.aparicoes, "vez", "vezes")} no Google, na Busca e no Maps.
            {contatos > 0
              ? ` As pessoas entraram em contato ${plural(contatos, "vez", "vezes")}: ${plural(t.ligacoes, "ligação", "ligações")}, ${plural(t.rotas, "pedido de rota", "pedidos de rota")} e ${plural(t.cliques_site, "clique no site", "cliques no site")}.`
              : " Neste mês não houve ligações, pedidos de rota nem cliques no site."}
          </Text>

          <View style={estilos.kpis} wrap={false}>
            {kpis.map((k, i) => {
              const f = k.variacao ? fraseDaVariacao(k.variacao, contra) : null;
              return (
                <View key={k.nome} style={[estilos.kpi, { marginLeft: i === 0 ? 0 : 8 }]}>
                  <Text style={estilos.kpiNome}>{k.nome}</Text>
                  <Text style={estilos.kpiValor}>{numeroBR(k.valor)}</Text>
                  {f && <Text style={[estilos.kpiVar, { color: f.cor }]}>{f.texto}</Text>}
                </View>
              );
            })}
          </View>
          {r.comparativo === null && (
            <Text style={estilos.nota}>
              Este é o primeiro mês acompanhado, por isso ainda não há comparação com {r.anteriorRotulo}. A comparação aparece a partir do próximo relatório.
            </Text>
          )}

          <View style={estilos.secao} wrap={false}>
            <Text style={estilos.secaoTitulo}>Aparições por dia</Text>
            <Text style={estilos.secaoDica}>
              Quantas vezes o perfil apareceu na Busca e no Maps a cada dia, de {diaCurto(r.de)} a {diaCurto(r.ate)}.
            </Text>
            <GraficoDeBarras pontos={r.porDia} />
          </View>

          <View style={estilos.colunas} wrap={false}>
            <View style={[estilos.coluna, { marginRight: 14 }]}>
              <Text style={estilos.secaoTitulo}>Onde as pessoas viram o perfil</Text>
              <Text style={estilos.secaoDica}>Parte das {numeroBR(t.aparicoes)} aparições do mês.</Text>
              {r.origens.map((o) => (
                <View key={o.chave} style={estilos.linhaBarra}>
                  <View style={estilos.linhaBarraTopo}>
                    <Text>{o.nome}</Text>
                    <Text>
                      {numeroBR(o.n)} ({o.pct.toLocaleString("pt-BR")}%)
                    </Text>
                  </View>
                  <View style={estilos.barraFundo}>
                    <View style={[estilos.barra, { width: `${Math.max(o.pct, o.n > 0 ? 1 : 0)}%` }]} />
                  </View>
                </View>
              ))}
            </View>
            <View style={[estilos.coluna, { marginLeft: 14 }]}>
              <Text style={estilos.secaoTitulo}>O que fizeram depois de ver o perfil</Text>
              <Text style={estilos.secaoDica}>Para cada 100 aparições.</Text>
              {r.taxa ? (
                [
                  { nome: "Ligaram", n: r.taxa.ligacoes },
                  { nome: "Pediram rota", n: r.taxa.rotas },
                  { nome: "Abriram o site", n: r.taxa.cliques_site },
                ].map((x) => (
                  <View key={x.nome} style={estilos.linhaBarra}>
                    <View style={estilos.linhaBarraTopo}>
                      <Text>{x.nome}</Text>
                      <Text>{x.n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</Text>
                    </View>
                    <View style={estilos.barraFundo}>
                      <View style={[estilos.barra, { width: `${Math.min(100, Math.max(x.n, x.n > 0 ? 1 : 0))}%` }]} />
                    </View>
                  </View>
                ))
              ) : (
                <Text>Houve poucas aparições no mês (menos de 100) para falar em proporção.</Text>
              )}
            </View>
          </View>

          {av && (
            <View style={estilos.caixa} wrap={false}>
              <Text style={estilos.secaoTitulo}>Avaliações respondidas</Text>
              <View style={estilos.caixaLinha}>
                <Text style={estilos.grande}>{numeroBR(av.respondidas)}</Text>
                <Text style={estilos.grandeTexto}>
                  {av.recebidas === 0
                    ? "Nenhuma avaliação nova chegou neste período."
                    : `de ${plural(av.recebidas, "avaliação recebida", "avaliações recebidas")} ${av.respondidas === av.recebidas ? "(todas respondidas)" : `(${Math.round((av.respondidas / av.recebidas) * 100)}% respondidas)`}`}
                </Text>
              </View>
              <Text style={[estilos.nota, { marginTop: 6 }]}>
                {av.completa
                  ? `Avaliações escritas em ${r.rotulo}.`
                  : `Avaliações escritas de ${diaCurto(av.de)} a ${diaCurto(av.ate)}: o número do mês inteiro fica completo a partir do próximo relatório.`}
              </Text>
            </View>
          )}

          {r.ranking && (
            <View style={estilos.caixa} wrap={false}>
              <Text style={estilos.secaoTitulo}>Posição no Google Maps</Text>
              <View style={estilos.caixaLinha}>
                <Text style={estilos.grande}>{r.ranking.noTop3Medio === null ? "-" : `${r.ranking.noTop3Medio.toLocaleString("pt-BR")}%`}</Text>
                <Text style={estilos.grandeTexto}>da região em que o perfil aparece entre os 3 primeiros, na média das palavras medidas</Text>
              </View>
              <View style={estilos.tabela}>
                <View style={estilos.tabelaLinha}>
                  <Text style={[estilos.tabelaCab, estilos.celula, { flexGrow: 3, flexBasis: 0 }]}>Palavra buscada</Text>
                  <Text style={[estilos.tabelaCab, estilos.celula, { flexGrow: 1, flexBasis: 0 }]}>No top 3</Text>
                  <Text style={[estilos.tabelaCab, estilos.celula, { flexGrow: 1, flexBasis: 0 }]}>Nos 20 primeiros</Text>
                  <Text style={[estilos.tabelaCab, { flexGrow: 2, flexBasis: 0 }]}>Mudança</Text>
                </View>
                {r.ranking.palavras.map((p) => (
                  <View key={p.palavra} style={estilos.tabelaLinha}>
                    <Text style={[estilos.celula, { flexGrow: 3, flexBasis: 0 }]}>{p.palavra}</Text>
                    <Text style={[estilos.celula, { flexGrow: 1, flexBasis: 0 }]}>{p.noTop3 === null ? "-" : `${p.noTop3.toLocaleString("pt-BR")}%`}</Text>
                    <Text style={[estilos.celula, { flexGrow: 1, flexBasis: 0 }]}>{p.aparece === null ? "-" : `${p.aparece.toLocaleString("pt-BR")}%`}</Text>
                    <Text style={{ flexGrow: 2, flexBasis: 0 }}>{p.mudanca}</Text>
                  </View>
                ))}
              </View>
              <Text style={[estilos.nota, { marginTop: 6 }]}>
                Medido em uma grade de pontos ao redor do negócio, como se uma pessoa buscasse de cada ponto. Última medição do mês: {diaCompleto(r.ranking.palavras.reduce((m, p) => (p.dia > m ? p.dia : m), r.ranking.palavras[0].dia))}.
              </Text>
            </View>
          )}
        </View>

        <View style={estilos.rodape} fixed>
          <Text>
            Números do Perfil da Empresa no Google (Busca e Maps). O Google conta cada pessoa uma vez por dia e fecha cada dia com cerca de 3 dias de atraso. Gerado em {dataDeHoje(geradoEm)} pela Marktiva.
          </Text>
        </View>
      </Page>
    </Document>
  );
}
