// Busca o perfil do cliente direto no Google (pela conta que ele autorizou) e guarda o resultado por um dia.
// O local é o essencial: se ele falha, nada é guardado e o painel mostra a última leitura salva.
// Fotos, atributos e avaliações são opcionais: se uma falha, o resto segue e a parte que falhou aparece como aviso.
import { unstable_cache, updateTag } from "next/cache";
import { clienteComposio, lerAtributosGoogle, lerAvaliacoesGoogle, lerLocalGoogle, lerMidiasGoogle, usuarioDaConexao } from "./gbp-composio.ts";
import {
  atributosDoGoogle,
  avaliacoesDoGoogle,
  etiquetaDoEspelho,
  fotosDoGoogle,
  idDoLocal,
  logoDoGoogle,
  motivoDaFalha,
  notaDoGoogle,
  podeGuardarEspelho,
  type ExtrasGoogle,
  type LocalGoogle,
} from "./espelho-gbp.ts";
import { nomeDoLocal } from "./gbp-escrita.ts";
import type { FotoPerfil } from "./perfil.ts";

export type Espelho = {
  local: LocalGoogle;
  fotos: FotoPerfil[] | null;
  extras: ExtrasGoogle;
  // Partes que o Google não respondeu nesta leitura (o painel mostra a última leitura guardada delas)
  falhas: string[];
  espelhado_em: string;
};

// Resultado para quem chama: sem conexão (nada a espelhar), falha total ou espelho pronto
export type ResultadoEspelho = { tipo: "sem_conexao" } | { tipo: "falhou"; motivo: string } | { tipo: "ok"; espelho: Espelho };

// Um dia: dentro do limite de cache que o Google permite para o conteúdo, e suficiente para o painel
const REVALIDAR_SEGUNDOS = 60 * 60 * 24;
// v4: leituras com parte faltando deixaram de ser guardadas. As v3 podem ter partes faltando por um dia: esta chave as deixa para trás.
const CHAVE_CACHE = "espelho-gbp-v4";

// Leitura com parte que o Google não respondeu: o painel recebe o que chegou, mas o erro impede a gravação no cache
class EspelhoParcial extends Error {
  readonly espelho: Espelho;
  constructor(espelho: Espelho) {
    super("leitura parcial do Google: não guardada no cache");
    this.espelho = espelho;
  }
}

async function lerEspelhoNoGoogle(conexaoId: string, conta: string, gbpLocation: string): Promise<Espelho> {
  const localId = idDoLocal(gbpLocation);
  const nome = nomeDoLocal(conta, gbpLocation);
  if (!localId || !nome) throw new Error("Cliente sem local válido no Google");
  const composio = clienteComposio();
  const usuario = await usuarioDaConexao(composio, conexaoId);
  const falhas: string[] = [];
  const [local, midias, atributos, avaliacoes] = await Promise.all([
    lerLocalGoogle(composio, conexaoId, usuario, localId),
    lerMidiasGoogle(composio, conexaoId, usuario, nome).catch(() => {
      falhas.push("fotos");
      return null;
    }),
    lerAtributosGoogle(composio, conexaoId, usuario, localId).catch(() => {
      falhas.push("atributos e links");
      return null;
    }),
    lerAvaliacoesGoogle(composio, conexaoId, usuario, nome).catch(() => {
      falhas.push("avaliações");
      return null;
    }),
  ]);
  const agora = Date.now();
  const extras: ExtrasGoogle = {};
  // Sem leitura de mídias (falhou), a logo fica de fora e o painel usa a última guardada
  if (midias) extras.logo = logoDoGoogle(midias);
  if (atributos) Object.assign(extras, atributosDoGoogle(atributos));
  if (avaliacoes) {
    extras.avaliacoes = avaliacoesDoGoogle(avaliacoes.reviews, agora);
    extras.nota = notaDoGoogle(avaliacoes.media);
    extras.total_avaliacoes = avaliacoes.total;
  }
  const espelho: Espelho = {
    local,
    fotos: midias ? fotosDoGoogle(midias, agora) : null,
    extras,
    falhas,
    espelhado_em: new Date(agora).toISOString(),
  };
  // Com alguma parte faltando, a leitura não vai ao cache: a próxima carga tenta o Google de novo
  if (!podeGuardarEspelho(falhas)) throw new EspelhoParcial(espelho);
  return espelho;
}

// Cada cliente tem o próprio cache, com a etiqueta dele: o botão "atualizar agora" refaz só o cliente aberto.
// Se a função lançar erro, nada é guardado: a próxima carga tenta de novo.
const cachesPorCliente = new Map<string, typeof lerEspelhoNoGoogle>();
function cacheDoCliente(conexaoId: string): typeof lerEspelhoNoGoogle {
  let cache = cachesPorCliente.get(conexaoId);
  if (!cache) {
    cache = unstable_cache(lerEspelhoNoGoogle, [CHAVE_CACHE, conexaoId], {
      revalidate: REVALIDAR_SEGUNDOS,
      tags: ["espelho-gbp", etiquetaDoEspelho(conexaoId)],
    });
    cachesPorCliente.set(conexaoId, cache);
  }
  return cache;
}

export async function espelhoDoGoogle(conexaoId: string | null, conta: string | null, gbpLocation: string | null): Promise<ResultadoEspelho> {
  if (!conexaoId || !conta || !gbpLocation) return { tipo: "sem_conexao" };
  try {
    return { tipo: "ok", espelho: await cacheDoCliente(conexaoId)(conexaoId, conta, gbpLocation) };
  } catch (e) {
    if (e instanceof EspelhoParcial) return { tipo: "ok", espelho: e.espelho };
    const motivo = e instanceof Error ? e.message : String(e);
    console.error("espelho do Google:", motivo);
    return { tipo: "falhou", motivo: motivoDaFalha(motivo).slice(0, 240) };
  }
}

// Esquece a leitura guardada de um cliente: a próxima carga do painel refaz a leitura no Google.
// Só pode ser chamada numa Server Action, com o usuário já conferido.
export function esquecerEspelhoDoCliente(conexaoId: string): void {
  updateTag(etiquetaDoEspelho(conexaoId));
}
