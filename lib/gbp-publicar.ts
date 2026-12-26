import type { SupabaseClient } from "@supabase/supabase-js";
import { SLUG_NOVA_FOTO, SLUG_RESPONDER, argsNovaFoto, argsResponder, decidirResposta, nomeDaAvaliacao, nomeDoLocal, podeEnviarFoto } from "./gbp-escrita.ts";

// Quem executa uma ação no Google pelo Composio (o cliente real é criado na rota)
export type Executor = (
  slug: string,
  args: { connectedAccountId?: string; arguments: Record<string, unknown> },
) => Promise<{ successful: boolean; error?: unknown; data?: unknown }>;

// motivos: o texto de cada ação que falhou (o painel mostra o primeiro)
// avisos: o que a rodada deixou de registrar ou deixou para trás (gravação, histórico, tempo, envio incerto)
export type Resumo = { publicadas: number; recusadas: number; falhas: number; puladas: number; motivos: string[]; avisos: string[] };

const vazio = (): Resumo => ({ publicadas: 0, recusadas: 0, falhas: 0, puladas: 0, motivos: [], avisos: [] });

// Fotos que vieram do Drive têm esta origem (midias.criado_por). A rotina não as envia: só o clique
// "Publicar agora" da equipe. O banco só aceita os status na_fila, enviada e cancelada, então a pendência fica aqui.
export const ORIGEM_DRIVE = "drive";

// Prazo de cada chamada ao Composio. Passado disso o resultado é "incerto": a chamada pode ter chegado ao Google.
export const PRAZO_CHAMADA_MS = 30_000;

// A busca traz mais itens que o limite da rodada. Itens pulados (sem conta do Google) não podem tampar os novos (S4).
const JANELA = 5;

// Capa, logo e foto de perfil ficam de fora da rotina; só saem por pedido explícito (ver podeEnviarFoto)
const CATEGORIAS_DA_ROTINA = ["ADDITIONAL", "COVER", "PROFILE"].filter((c) => podeEnviarFoto(c));

const MOTIVO_INCERTO = "envio anterior incerto: conferir no perfil e no histórico antes de reenviar";

export const formatarPrazo = (ms: number) => (ms >= 1000 ? `${Math.round(ms / 1000)} s` : `${ms} ms`);

// Sinal de prazo estourado. Promise.race não cancela a chamada, então quem recebe isto não sabe se o Google recebeu.
export class PrazoEstourado extends Error {
  constructor(ms: number) {
    super(`sem resposta do Google em ${formatarPrazo(ms)}`);
    this.name = "PrazoEstourado";
  }
}

export function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rejeita) => {
    timer = setTimeout(() => rejeita(new PrazoEstourado(ms)), ms);
  });
  return Promise.race([promessa, limite]).finally(() => clearTimeout(timer));
}

// Executor com prazo em cada chamada (usado onde a chamada não passa por executarSeguro)
export function executorComPrazo(executar: Executor, ms = PRAZO_CHAMADA_MS): Executor {
  return (slug, args) => comPrazo(Promise.resolve().then(() => executar(slug, args)), ms);
}

export const mensagemDeErro = (erro: unknown) => (erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "o Google não aceitou");

// Texto legível para o painel e o histórico quando o Composio recusa ou não consegue executar uma ação
export function motivoDeFalhaComposio(erro: unknown, acao: string): string {
  const texto = erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "";
  const cabeca = `${acao} indisponível`;
  if ((erro as { name?: string } | null)?.name === "ComposioToolVersionRequiredError" || /Toolkit version not specified/i.test(texto)) {
    return `${cabeca}: versão do toolkit não configurada`;
  }
  if (/User ID is required/i.test(texto)) return `${cabeca}: usuário dono da conexão não informado`;
  if (/COMPOSIO_API_KEY não configurada/.test(texto)) return `${cabeca}: a COMPOSIO_API_KEY não está configurada na Vercel`;
  if (/invalid api key/i.test(texto)) return `${cabeca}: a chave do Composio foi recusada`;
  if (/não encontrada no Composio|No connected account found/i.test(texto)) return `${cabeca}: conexão do Google não encontrada no Composio`;
  if (/sem usuário dono/.test(texto)) return `${cabeca}: a conexão não informa o usuário dono`;
  return `${cabeca}: erro inesperado${texto ? ` (${texto.slice(0, 120)})` : ""}`;
}

export type ResultadoAcao = { successful: boolean; error?: unknown; data?: unknown; incerto?: boolean };

// Uma ação que falha (erro lançado, recusa do Composio ou prazo estourado) vira resultado com texto legível.
// Prazo estourado é "incerto": não é falha simples, porque o Google pode ter aceitado. Quem chama não reenvia.
export async function executarSeguro(
  executar: Executor,
  slug: string,
  args: Parameters<Executor>[1],
  acao: string,
  prazoMs = PRAZO_CHAMADA_MS,
): Promise<ResultadoAcao> {
  try {
    const r = await comPrazo(Promise.resolve().then(() => executar(slug, args)), prazoMs);
    return r.successful ? r : { successful: false, error: `${acao} recusada: ${mensagemDeErro(r.error)}` };
  } catch (e) {
    if (e instanceof PrazoEstourado) {
      return { successful: false, incerto: true, error: `${acao}: ${e.message}; conferir no perfil antes de reenviar` };
    }
    return { successful: false, error: motivoDeFalhaComposio(e, acao) };
  }
}

// Uma etapa da rodada: ok com o valor, ou erro com o texto. Uma etapa que falha não impede as seguintes.
export type Etapa<T> = { ok: true; valor: T } | { ok: false; erro: string };

export async function rodarEtapa<T>(etapa: () => Promise<T>): Promise<Etapa<T>> {
  try {
    return { ok: true, valor: await etapa() };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
}

export const valorDaEtapa = <T>(e: Etapa<T>) => (e.ok ? e.valor : { erro: e.erro });

// Lista legível do que não saiu bem na rodada: etapas com erro, itens pulados, configuração faltando e avisos.
// Uma linha aqui faz a rota responder falha (S3).
export function falhasDaRodada(rodada: Record<string, Etapa<unknown>>): string[] {
  const lista: string[] = [];
  for (const [nome, e] of Object.entries(rodada)) {
    if (!e.ok) {
      lista.push(`${nome}: ${e.erro}`);
      continue;
    }
    const v = e.valor as {
      falhas?: number;
      motivos?: string[];
      puladas?: number;
      pastas_sem_id?: number;
      avisos?: string[];
      motivo?: string;
      falha?: boolean;
    } | null;
    if (v?.falha && v.motivo) lista.push(`${nome}: ${v.motivo}`);
    if (v?.falhas) lista.push(`${nome}: ${v.falhas} ação(ões) não concluída(s)${v.motivos?.[0] ? ` - ${v.motivos[0]}` : ""}`);
    if (v?.puladas) lista.push(`${nome}: ${v.puladas} item(ns) pulado(s) sem conexão ou conta do Google`);
    if (v?.pastas_sem_id) lista.push(`${nome}: ${v.pastas_sem_id} pasta(s) do Drive sem id válido`);
    for (const aviso of v?.avisos ?? []) lista.push(`${nome}: ${aviso}`);
  }
  return lista;
}

// Envio incerto: a chamada pode ter chegado ao Google (prazo estourado, ou o estado não foi gravado depois do envio).
// O item fica marcado no histórico (ok: false) e não sai de novo sozinho. A equipe confere no perfil.
// A marca fica no histórico porque midias e conteudos só aceitam os status atuais (sem migração).
export const marcaDeIncerto = (tabela: "conteudos" | "midias", id: string) => `[incerto:${tabela}:${id}]`;

// Ids com envio incerto já registrado. Lida antes de qualquer envio: se a leitura falhar, nada sai.
export async function idsComEnvioIncerto(sb: SupabaseClient, tabela: "conteudos" | "midias", clienteIds: string[]): Promise<Set<string>> {
  const { data, error } = await sb
    .from("historico")
    .select("resumo")
    .in("cliente_id", clienteIds)
    .eq("origem", "rotina")
    .eq("ok", false)
    .like("resumo", "[incerto:%");
  if (error) throw new Error(`leitura do histórico: ${error.message}`);
  const ids = new Set<string>();
  const padrao = /\[incerto:(conteudos|midias):([^\]\s]+)\]/gi;
  for (const linha of (data ?? []) as { resumo?: string | null }[]) {
    for (const m of (linha.resumo ?? "").matchAll(padrao)) {
      if (m[1].toLowerCase() === tabela) ids.add(m[2]);
    }
  }
  return ids;
}

type Registro = { cliente_id: string; tipo: "resposta" | "foto"; texto: string; agora: Date };

// Registra no histórico do painel o que a rotina fez (perfil e Últimos 7 dias). Devolve o erro, se houver.
async function registrarHistorico(sb: SupabaseClient, e: Registro & { ok: boolean }): Promise<string | null> {
  const { error } = await sb.from("historico").insert({
    cliente_id: e.cliente_id,
    tipo: e.tipo,
    resumo: e.texto.slice(0, 300),
    origem: "rotina",
    ok: e.ok,
    ocorreu_em: e.agora.toISOString(),
  });
  return error ? `histórico não gravou (${error.message})` : null;
}

// Marca o envio incerto no histórico, para a equipe conferir e para a rotina não reenviar. Devolve o erro, se houver.
async function registrarIncerto(sb: SupabaseClient, tabela: "conteudos" | "midias", id: string, e: Registro): Promise<string | null> {
  const { error } = await sb.from("historico").insert({
    cliente_id: e.cliente_id,
    tipo: e.tipo,
    resumo: `${marcaDeIncerto(tabela, id)} ${e.texto}`.slice(0, 300),
    origem: "rotina",
    ok: false,
    ocorreu_em: e.agora.toISOString(),
  });
  return error ? `envio incerto sem registro no histórico (${error.message}): o item pode sair de novo na próxima rodada` : null;
}

const esgotado = (prazo?: number) => prazo !== undefined && Date.now() >= prazo;

// Respostas que a equipe aprovou no painel (conteudos.status = aprovado) vão ao Google
// ids: publica só estes itens (o botão "Publicar agora"). prazo: epoch em ms, o orçamento da rodada (T2).
// prazoChamadaMs: prazo de cada chamada ao Composio (padrão PRAZO_CHAMADA_MS).
export type Opcoes = { ids?: string[]; explicito?: boolean; prazo?: number; prazoChamadaMs?: number };

// explicito: a equipe pediu este envio item a item, então capa, logo e foto de perfil podem sair.
// A rotina automática nunca manda essas categorias, nem fotos do Drive sem clique.

export async function publicarRespostas(sb: SupabaseClient, executar: Executor, agora: Date, limite = 20, opcoes: Opcoes = {}): Promise<Resumo> {
  const resumo = vazio();
  let consulta = sb
    .from("conteudos")
    .select("id,cliente_id,avaliador,estrelas,review_id,texto,substitui_resposta")
    .eq("tipo", "resposta")
    .eq("status", "aprovado");
  if (opcoes.ids) consulta = consulta.in("id", opcoes.ids);
  const { data: conteudos, error } = await consulta.order("decidido_em", { ascending: true, nullsFirst: true }).limit(limite * JANELA);
  if (error) throw new Error(`leitura de conteudos: ${error.message}`);
  if (!conteudos?.length) return resumo;

  const ids = [...new Set(conteudos.map((c) => c.cliente_id as string))];
  const [rClientes, rConexoes, rAlertas] = await Promise.all([
    sb.from("clientes").select("id,nome,gbp_location").in("id", ids),
    sb.from("gbp_conexoes").select("cliente_id,composio_conexao_id,conta_gbp").in("cliente_id", ids),
    sb.from("alertas_avaliacao").select("cliente_id,review_id,resposta_atual").in("cliente_id", ids),
  ]);
  // Erro de leitura para a rodada com o motivo real (S1): não vira "perfil sem conexão"
  const clientes = semErro(rClientes, "clientes");
  const conexoes = semErro(rConexoes, "gbp_conexoes");
  const alertas = semErro(rAlertas, "alertas_avaliacao");
  const incertos = await idsComEnvioIncerto(sb, "conteudos", ids);
  const prazoMs = opcoes.prazoChamadaMs ?? PRAZO_CHAMADA_MS;
  let tentadas = 0;
  let incertosNaRodada = 0;
  // Uma avaliação recebe no máximo uma resposta por rodada (D3): a segunda aprovada espera a próxima
  const avaliacoesDaRodada = new Set<string>();

  for (let i = 0; i < conteudos.length; i++) {
    const c = conteudos[i];
    if (tentadas >= limite) break;
    if (esgotado(opcoes.prazo)) {
      resumo.avisos.push(`Tempo da rodada esgotado: ${conteudos.length - i} resposta(s) não tentada(s) ficam para a próxima rodada.`);
      break;
    }
    if (incertos.has(c.id)) {
      incertosNaRodada += 1;
      if (opcoes.ids) {
        resumo.falhas += 1;
        resumo.motivos.push(MOTIVO_INCERTO);
      }
      continue;
    }
    const chaveAvaliacao = `${c.cliente_id}:${c.review_id ?? c.id}`;
    if (avaliacoesDaRodada.has(chaveAvaliacao)) {
      resumo.puladas += 1;
      resumo.avisos.push(`Outra resposta para a mesma avaliação já segue nesta rodada; esta (${c.id}) fica para a próxima.`);
      continue;
    }
    avaliacoesDaRodada.add(chaveAvaliacao);
    const cliente = clientes.find((x) => x.id === c.cliente_id);
    const conexao = conexoes.find((x) => x.cliente_id === c.cliente_id);
    const alerta = alertas.find((x) => x.cliente_id === c.cliente_id && x.review_id === c.review_id);
    // O histórico alimenta o link público do cliente: sem o nome de quem avaliou (M3)
    const rotulo = `Resposta para ${c.avaliador ? "avaliador (anonimizado)" : "avaliação"}${c.estrelas ? ` (${c.estrelas}★)` : ""}`;

    if (!conexao) {
      resumo.puladas += 1;
      const erro = await registrarHistorico(sb, { cliente_id: c.cliente_id, tipo: "resposta", texto: `${rotulo}: perfil sem conexão com o Google.`, ok: false, agora });
      if (erro) resumo.avisos.push(erro);
      continue;
    }
    const nome = nomeDaAvaliacao(conexao.conta_gbp ?? null, cliente?.gbp_location ?? null, c.review_id ?? "");
    if (!nome) {
      resumo.puladas += 1;
      const erro = await registrarHistorico(sb, { cliente_id: c.cliente_id, tipo: "resposta", texto: `${rotulo}: falta a conta do Google deste perfil.`, ok: false, agora });
      if (erro) resumo.avisos.push(erro);
      continue;
    }
    const decisao = decidirResposta({ texto: c.texto, substitui: Boolean(c.substitui_resposta), respostaAtual: alerta?.resposta_atual ?? null });
    if (!decisao.publicar) {
      resumo.recusadas += 1;
      const { error: eRecusa } = await sb.from("conteudos").update({ status: "recusado", atualizado_em: agora.toISOString(), atualizado_por: "rotina" }).eq("id", c.id).eq("status", "aprovado");
      if (eRecusa) resumo.avisos.push(`recusa não gravada (${eRecusa.message})`);
      const erro = await registrarHistorico(sb, { cliente_id: c.cliente_id, tipo: "resposta", texto: `${rotulo} não publicada: ${decisao.motivo}`, ok: false, agora });
      if (erro) resumo.avisos.push(erro);
      continue;
    }

    tentadas += 1;
    const r = await executarSeguro(executar, SLUG_RESPONDER, { connectedAccountId: conexao.composio_conexao_id, arguments: argsResponder(nome, c.texto) }, "publicação no Google", prazoMs);
    if (!r.successful) {
      resumo.falhas += 1;
      resumo.motivos.push(mensagemDeErro(r.error));
      // Falha simples (sem envio) não entra no histórico enquanto a versão do toolkit não é fixada.
      // Só o envio incerto entra, para a equipe conferir.
      if (r.incerto) {
        const erro = await registrarIncerto(sb, "conteudos", c.id, { cliente_id: c.cliente_id, tipo: "resposta", texto: `${rotulo}: ${mensagemDeErro(r.error)}`, agora });
        if (erro) resumo.avisos.push(erro);
      }
      continue;
    }

    resumo.publicadas += 1;
    const { error: eGrava } = await sb.from("conteudos").update({ status: "publicado", publicado_em: agora.toISOString(), atualizado_em: agora.toISOString(), atualizado_por: "rotina" }).eq("id", c.id);
    if (eGrava) {
      // O Google já aceitou: não reenvia. Fica marcado para conferência.
      const motivo = `${rotulo}: enviada, mas o estado não foi gravado (${eGrava.message}); conferir no perfil antes de reenviar`;
      resumo.falhas += 1;
      resumo.motivos.push(motivo);
      const erro = await registrarIncerto(sb, "conteudos", c.id, { cliente_id: c.cliente_id, tipo: "resposta", texto: motivo, agora });
      if (erro) resumo.avisos.push(erro);
      continue;
    }
    if (alerta) {
      const { error: eAlerta } = await sb.from("alertas_avaliacao").update({ resposta_atual: c.texto }).eq("cliente_id", c.cliente_id).eq("review_id", c.review_id);
      if (eAlerta) resumo.avisos.push(`alerta da avaliação não atualizado (${eAlerta.message})`);
    }
    // O Google pode deixar a resposta em análise; quem confere depois vê no perfil
    const erroLog = await registrarHistorico(sb, { cliente_id: c.cliente_id, tipo: "resposta", texto: `${rotulo} enviada ao Google para moderação.`, ok: true, agora });
    if (erroLog) resumo.avisos.push(erroLog);
  }
  if (incertosNaRodada) {
    resumo.avisos.push(`${incertosNaRodada} resposta(s) com envio incerto não foram reenviadas: conferir no perfil (ver histórico).`);
  }
  return resumo;
}

// Fotos da fila (midias.status = na_fila). Capa, logo e foto de perfil só saem com pedido explícito.
// Fotos do Drive só saem com o clique "Publicar agora" (explicito + ids), nunca pela rotina.
export async function publicarFotos(sb: SupabaseClient, executar: Executor, agora: Date, limite = 10, opcoes: Opcoes = {}): Promise<Resumo> {
  const resumo = vazio();
  // Pedido explícito sem ids não envia nada: sem lista, capa e logo sairiam junto com a fila (A2)
  if (opcoes.explicito && !opcoes.ids?.length) {
    resumo.falhas += 1;
    resumo.motivos.push("pedido de envio sem ids: nada foi enviado");
    return resumo;
  }
  let consulta = sb.from("midias").select("id,cliente_id,url,categoria,criado_por").eq("status", "na_fila");
  if (opcoes.ids) consulta = consulta.in("id", opcoes.ids);
  if (!opcoes.explicito) {
    consulta = consulta.in("categoria", CATEGORIAS_DA_ROTINA).or(`criado_por.is.null,criado_por.neq.${ORIGEM_DRIVE}`);
  }
  const { data: fotos, error } = await consulta.order("criado_em", { ascending: true }).limit(limite * JANELA);
  if (error) throw new Error(`leitura de midias: ${error.message}`);
  if (!fotos?.length) return resumo;

  const clienteIds = [...new Set(fotos.map((f) => f.cliente_id as string))];
  const [rClientes, rConexoes] = await Promise.all([
    sb.from("clientes").select("id,gbp_location").in("id", clienteIds),
    sb.from("gbp_conexoes").select("cliente_id,composio_conexao_id,conta_gbp").in("cliente_id", clienteIds),
  ]);
  const clientes = semErro(rClientes, "clientes");
  const conexoes = semErro(rConexoes, "gbp_conexoes");
  const incertos = await idsComEnvioIncerto(sb, "midias", clienteIds);
  const prazoMs = opcoes.prazoChamadaMs ?? PRAZO_CHAMADA_MS;
  let tentadas = 0;
  let incertosNaRodada = 0;

  for (let i = 0; i < fotos.length; i++) {
    const f = fotos[i];
    if (tentadas >= limite) break;
    if (esgotado(opcoes.prazo)) {
      resumo.avisos.push(`Tempo da rodada esgotado: ${fotos.length - i} foto(s) não tentada(s) ficam para a próxima rodada.`);
      break;
    }
    if (!opcoes.explicito && !podeEnviarFoto(f.categoria)) {
      resumo.puladas += 1;
      continue;
    }
    if (incertos.has(f.id)) {
      incertosNaRodada += 1;
      if (opcoes.ids) {
        resumo.falhas += 1;
        resumo.motivos.push(MOTIVO_INCERTO);
      }
      continue;
    }
    const cliente = clientes.find((x) => x.id === f.cliente_id);
    const conexao = conexoes.find((x) => x.cliente_id === f.cliente_id);
    const local = nomeDoLocal(conexao?.conta_gbp ?? null, cliente?.gbp_location ?? null);
    if (!conexao || !local) {
      resumo.puladas += 1;
      continue;
    }
    tentadas += 1;
    const r = await executarSeguro(executar, SLUG_NOVA_FOTO, { connectedAccountId: conexao.composio_conexao_id, arguments: argsNovaFoto(local, f.url, f.categoria) }, "publicação no Google", prazoMs);
    if (!r.successful) {
      resumo.falhas += 1;
      resumo.motivos.push(mensagemDeErro(r.error));
      if (r.incerto) {
        const erro = await registrarIncerto(sb, "midias", f.id, { cliente_id: f.cliente_id, tipo: "foto", texto: mensagemDeErro(r.error), agora });
        if (erro) resumo.avisos.push(erro);
      }
      continue;
    }
    resumo.publicadas += 1;
    const { error: eGrava } = await sb.from("midias").update({ status: "enviada", enviada_em: agora.toISOString() }).eq("id", f.id).eq("status", "na_fila");
    if (eGrava) {
      // O Google já recebeu a foto: não reenvia (a criação de mídia não é idempotente). Fica para conferência.
      const motivo = `foto enviada ao Google, mas o estado não foi gravado (${eGrava.message}); conferir no perfil antes de reenviar`;
      resumo.falhas += 1;
      resumo.motivos.push(motivo);
      const erro = await registrarIncerto(sb, "midias", f.id, { cliente_id: f.cliente_id, tipo: "foto", texto: motivo, agora });
      if (erro) resumo.avisos.push(erro);
      continue;
    }
    const erroLog = await registrarHistorico(sb, {
      cliente_id: f.cliente_id,
      tipo: "foto",
      texto: `Foto enviada ao perfil (${f.categoria === "ADDITIONAL" ? "fotos da empresa" : f.categoria}).`,
      ok: true,
      agora,
    });
    if (erroLog) resumo.avisos.push(erroLog);
  }
  if (incertosNaRodada) {
    resumo.avisos.push(`${incertosNaRodada} foto(s) com envio incerto não foram reenviadas: conferir no perfil (ver histórico).`);
  }
  return resumo;
}

// Leitura que falhou vira erro com o motivo real (S1). Sem erro, devolve os dados (ou lista vazia).
export function semErro<T>(r: { data: T | null; error: { message: string } | null }, onde: string): T {
  if (r.error) throw new Error(`leitura de ${onde}: ${r.error.message}`);
  return (r.data ?? []) as T;
}
