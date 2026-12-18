// Busca o perfil do cliente direto no Google (pela conta que ele autorizou) e guarda o resultado por um dia.
// Se a busca falhar, devolve null e o painel segue com a última leitura guardada.
import { unstable_cache } from "next/cache";
import { clienteComposio, lerLocalGoogle, lerMidiasGoogle } from "./gbp-composio.ts";
import { fotosDoGoogle, idDoLocal, type LocalGoogle } from "./espelho-gbp.ts";
import { nomeDoLocal } from "./gbp-escrita.ts";
import type { FotoPerfil } from "./perfil.ts";

export type Espelho = { local: LocalGoogle; fotos: FotoPerfil[]; espelhado_em: string };

// Um dia: dentro do limite de cache que o Google permite para o conteúdo, e suficiente para o painel
const REVALIDAR_SEGUNDOS = 60 * 60 * 24;

async function lerEspelhoNoGoogle(conexaoId: string, conta: string, gbpLocation: string): Promise<Espelho> {
  const localId = idDoLocal(gbpLocation);
  const nome = nomeDoLocal(conta, gbpLocation);
  if (!localId || !nome) throw new Error("Cliente sem local válido no Google");
  const composio = clienteComposio();
  const [local, midias] = await Promise.all([
    lerLocalGoogle(composio, conexaoId, localId),
    lerMidiasGoogle(composio, conexaoId, nome),
  ]);
  const agora = Date.now();
  return { local, fotos: fotosDoGoogle(midias, agora), espelhado_em: new Date(agora).toISOString() };
}

// Se a função lançar erro, nada é guardado: a próxima carga tenta de novo
const lerEspelhoCacheado = unstable_cache(lerEspelhoNoGoogle, ["espelho-gbp-v1"], {
  revalidate: REVALIDAR_SEGUNDOS,
  tags: ["espelho-gbp"],
});

export async function espelhoDoGoogle(conexaoId: string, conta: string | null, gbpLocation: string | null): Promise<Espelho | null> {
  if (!conta || !gbpLocation) return null;
  try {
    return await lerEspelhoCacheado(conexaoId, conta, gbpLocation);
  } catch (e) {
    console.error("espelho do Google:", e instanceof Error ? e.message : e);
    return null;
  }
}
