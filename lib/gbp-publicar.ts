import type { SupabaseClient } from "@supabase/supabase-js";
import { SLUG_NOVA_FOTO, SLUG_RESPONDER, argsNovaFoto, argsResponder, decidirResposta, nomeDaAvaliacao, nomeDoLocal, podeEnviarFoto } from "./gbp-escrita.ts";

// Quem executa uma ação no Google pelo Composio (o cliente real é criado na rota)
export type Executor = (
  slug: string,
  args: { connectedAccountId?: string; arguments: Record<string, unknown> },
) => Promise<{ successful: boolean; error?: unknown }>;

// motivos: o texto de cada ação que falhou (o painel mostra o primeiro)
export type Resumo = { publicadas: number; recusadas: number; falhas: number; puladas: number; motivos: string[] };

const vazio = (): Resumo => ({ publicadas: 0, recusadas: 0, falhas: 0, puladas: 0, motivos: [] });

// Registra no histórico do painel o que a rotina fez (aparece no perfil e em Últimos 7 dias)
async function registrar(sb: SupabaseClient, e: { cliente_id: string; tipo: string; resumo: string; ok: boolean; agora: Date }) {
  await sb.from("historico").insert({
    cliente_id: e.cliente_id,
    tipo: e.tipo,
    resumo: e.resumo.slice(0, 300),
    origem: "rotina",
    ok: e.ok,
    ocorreu_em: e.agora.toISOString(),
  });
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

// Uma ação que falha (erro lançado ou recusa do Composio) vira resultado de falha com texto legível.
// Assim uma escrita ruim não derruba as outras da mesma rodada.
export async function executarSeguro(
  executar: Executor,
  slug: string,
  args: Parameters<Executor>[1],
  acao: string,
): Promise<{ successful: boolean; error?: unknown; data?: unknown }> {
  try {
    const r = await executar(slug, args);
    return r.successful ? r : { successful: false, error: `${acao} recusada: ${mensagemDeErro(r.error)}` };
  } catch (e) {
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

// Lista legível do que falhou na rodada: etapas que lançaram erro e ações que não foram concluídas
export function falhasDaRodada(rodada: Record<string, Etapa<unknown>>): string[] {
  const lista: string[] = [];
  for (const [nome, e] of Object.entries(rodada)) {
    if (!e.ok) {
      lista.push(`${nome}: ${e.erro}`);
      continue;
    }
    const v = e.valor as { falhas?: number; motivos?: string[] } | null;
    if (v?.falhas) lista.push(`${nome}: ${v.falhas} ação(ões) não concluída(s)${v.motivos?.[0] ? ` - ${v.motivos[0]}` : ""}`);
  }
  return lista;
}

// Respostas que a equipe aprovou no painel (conteudos.status = aprovado) vão ao Google
// ids: publica só estes itens (o botão "Publicar agora"). explicito: a equipe pediu este envio item a item,
// então capa, logo e foto de perfil podem sair; a rotina automática nunca manda essas categorias.
export type Opcoes = { ids?: string[]; explicito?: boolean };

export async function publicarRespostas(sb: SupabaseClient, executar: Executor, agora: Date, limite = 20, opcoes: Opcoes = {}): Promise<Resumo> {
  const resumo = vazio();
  let consulta = sb
    .from("conteudos")
    .select("id,cliente_id,avaliador,estrelas,review_id,texto,substitui_resposta")
    .eq("tipo", "resposta")
    .eq("status", "aprovado");
  if (opcoes.ids) consulta = consulta.in("id", opcoes.ids);
  const { data: conteudos, error } = await consulta.order("decidido_em", { ascending: true, nullsFirst: true }).limit(limite);
  if (error) throw new Error(error.message);
  if (!conteudos?.length) return resumo;

  const ids = [...new Set(conteudos.map((c) => c.cliente_id as string))];
  const [{ data: clientes }, { data: conexoes }, { data: alertas }] = await Promise.all([
    sb.from("clientes").select("id,nome,gbp_location").in("id", ids),
    sb.from("gbp_conexoes").select("cliente_id,composio_conexao_id,conta_gbp").in("cliente_id", ids),
    sb.from("alertas_avaliacao").select("cliente_id,review_id,resposta_atual").in("cliente_id", ids),
  ]);

  for (const c of conteudos) {
    const cliente = clientes?.find((x) => x.id === c.cliente_id);
    const conexao = conexoes?.find((x) => x.cliente_id === c.cliente_id);
    const alerta = alertas?.find((x) => x.cliente_id === c.cliente_id && x.review_id === c.review_id);
    const rotulo = `Resposta para ${c.avaliador ?? "avaliação"}${c.estrelas ? ` (${c.estrelas}★)` : ""}`;

    if (!conexao) {
      resumo.puladas += 1;
      await registrar(sb, { cliente_id: c.cliente_id, tipo: "resposta", resumo: `${rotulo}: perfil sem conexão com o Google.`, ok: false, agora });
      continue;
    }
    const nome = nomeDaAvaliacao(conexao.conta_gbp ?? null, cliente?.gbp_location ?? null, c.review_id ?? "");
    if (!nome) {
      resumo.puladas += 1;
      await registrar(sb, { cliente_id: c.cliente_id, tipo: "resposta", resumo: `${rotulo}: falta a conta do Google deste perfil.`, ok: false, agora });
      continue;
    }
    const decisao = decidirResposta({ texto: c.texto, substitui: Boolean(c.substitui_resposta), respostaAtual: alerta?.resposta_atual ?? null });
    if (!decisao.publicar) {
      resumo.recusadas += 1;
      await sb.from("conteudos").update({ status: "recusado", atualizado_em: agora.toISOString(), atualizado_por: "rotina" }).eq("id", c.id).eq("status", "aprovado");
      await registrar(sb, { cliente_id: c.cliente_id, tipo: "resposta", resumo: `${rotulo} não publicada: ${decisao.motivo}`, ok: false, agora });
      continue;
    }

    const r = await executarSeguro(executar, SLUG_RESPONDER, { connectedAccountId: conexao.composio_conexao_id, arguments: argsResponder(nome, c.texto) }, "publicação no Google");
    if (!r.successful) {
      resumo.falhas += 1;
      resumo.motivos.push(mensagemDeErro(r.error));
      // Sem gravar no histórico até a versão do toolkit ser fixada: depois disso, volte a registrar a falha aqui
      // (ok: false). O motivo segue no retorno da rotina (app/gbp/publicar/route.ts) e em Publicar agora.
      continue;
    }

    resumo.publicadas += 1;
    await sb.from("conteudos").update({ status: "publicado", publicado_em: agora.toISOString(), atualizado_em: agora.toISOString(), atualizado_por: "rotina" }).eq("id", c.id);
    if (alerta) {
      await sb.from("alertas_avaliacao").update({ resposta_atual: c.texto }).eq("cliente_id", c.cliente_id).eq("review_id", c.review_id);
    }
    // O Google pode deixar a resposta em análise; quem confere depois vê no perfil
    await registrar(sb, { cliente_id: c.cliente_id, tipo: "resposta", resumo: `${rotulo} enviada ao Google para moderação.`, ok: true, agora });
  }
  return resumo;
}

// Fotos da fila (midias.status = na_fila). Logo e capa ficam na fila até haver pedido explícito.
export async function publicarFotos(sb: SupabaseClient, executar: Executor, agora: Date, limite = 10, opcoes: Opcoes = {}): Promise<Resumo> {
  const resumo = vazio();
  let consulta = sb.from("midias").select("id,cliente_id,url,categoria").eq("status", "na_fila");
  if (opcoes.ids) consulta = consulta.in("id", opcoes.ids);
  const { data: fotos, error } = await consulta.order("criado_em", { ascending: true }).limit(limite * 3);
  if (error) throw new Error(error.message);
  if (!fotos?.length) return resumo;

  const ids = [...new Set(fotos.map((f) => f.cliente_id as string))];
  const [{ data: clientes }, { data: conexoes }] = await Promise.all([
    sb.from("clientes").select("id,gbp_location").in("id", ids),
    sb.from("gbp_conexoes").select("cliente_id,composio_conexao_id,conta_gbp").in("cliente_id", ids),
  ]);

  let enviadas = 0;
  for (const f of fotos) {
    if (enviadas >= limite) break;
    if (!opcoes.explicito && !podeEnviarFoto(f.categoria)) {
      resumo.puladas += 1;
      continue;
    }
    const cliente = clientes?.find((x) => x.id === f.cliente_id);
    const conexao = conexoes?.find((x) => x.cliente_id === f.cliente_id);
    const local = nomeDoLocal(conexao?.conta_gbp ?? null, cliente?.gbp_location ?? null);
    if (!conexao || !local) {
      resumo.puladas += 1;
      continue;
    }
    enviadas += 1;
    const r = await executarSeguro(executar, SLUG_NOVA_FOTO, { connectedAccountId: conexao.composio_conexao_id, arguments: argsNovaFoto(local, f.url, f.categoria) }, "publicação no Google");
    if (!r.successful) {
      resumo.falhas += 1;
      resumo.motivos.push(mensagemDeErro(r.error));
      // Sem gravar no histórico até a versão do toolkit ser fixada: depois disso, volte a registrar a falha aqui
      // (ok: false). O motivo segue no retorno da rotina (app/gbp/publicar/route.ts) e em Publicar agora.
      continue;
    }
    resumo.publicadas += 1;
    await sb.from("midias").update({ status: "enviada", enviada_em: agora.toISOString() }).eq("id", f.id).eq("status", "na_fila");
    await registrar(sb, { cliente_id: f.cliente_id, tipo: "foto", resumo: `Foto enviada ao perfil (${f.categoria === "ADDITIONAL" ? "fotos da empresa" : f.categoria}).`, ok: true, agora });
  }
  return resumo;
}
