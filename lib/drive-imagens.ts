import type { SupabaseClient } from "@supabase/supabase-js";
import { ORIGEM_DRIVE, PRAZO_CHAMADA_MS, executarSeguro, formatarPrazo, mensagemDeErro, type Executor } from "./gbp-publicar.ts";
import { decidirFotoGaleria } from "./fotos-regras.ts";

export const SLUG_LISTAR_DRIVE = "GOOGLEDRIVE_FIND_FILE";
export const SLUG_BAIXAR_DRIVE = "GOOGLEDRIVE_DOWNLOAD_FILE";

// Prazo do download do arquivo (o link aponta para o armazenamento do Composio, não para uma chamada da API)
export const PRAZO_DOWNLOAD_MS = 20_000;

const ID_SEGURO = /^[A-Za-z0-9_-]+$/;

// Só lê: lista as imagens da pasta que ainda não estão na lixeira
export function consultaDaPasta(pastaId: string): string | null {
  if (!ID_SEGURO.test(pastaId)) return null;
  return `'${pastaId}' in parents and trashed = false and (mimeType = 'image/jpeg' or mimeType = 'image/png')`;
}

export const extensaoDe = (mime: string) => (mime === "image/png" ? "png" : "jpg");

// Caminho no bucket: um arquivo do Drive vira sempre o mesmo caminho, então não entra duas vezes
export function caminhoDaImagem(clienteId: string, fileId: string, mime: string): string | null {
  if (!ID_SEGURO.test(fileId)) return null;
  return `${clienteId}/drive-${fileId}.${extensaoDe(mime)}`;
}

// size: o Drive devolve em texto (bytes). Sem ele, a regra de tamanho recusa a foto.
type Arquivo = { id: string; name: string; mimeType: string; size?: string };

// Algumas respostas do Composio vêm aninhadas em data.data: aceitamos as duas formas
const pegar = (r: unknown): Record<string, unknown> => {
  const d = (r as { data?: Record<string, unknown> } | null)?.data ?? {};
  return (d.data as Record<string, unknown> | undefined) ?? d;
};

export function arquivosDaResposta(r: unknown): Arquivo[] {
  const lista = pegar(r).files as Arquivo[] | undefined;
  return (lista ?? []).filter((f) => f && typeof f.id === "string" && (f.mimeType === "image/jpeg" || f.mimeType === "image/png"));
}

export function linkDeDownload(r: unknown): string | null {
  const conteudo = pegar(r).downloaded_file_content as { s3url?: string } | undefined;
  return conteudo?.s3url ?? null;
}

// motivos: o texto de cada leitura do Drive que falhou. avisos: o que ficou para trás (tempo, armazenamento)
export type ResumoDrive = { importadas: number; ja_estavam: number; falhas: number; pastas_sem_id: number; motivos: string[]; avisos: string[] };

export type OpcoesDrive = {
  limite?: number; // fotos novas por rodada (padrão 10)
  prazo?: number; // epoch em ms: depois disso a importação para e registra o que ficou (T2)
  prazoChamadaMs?: number; // prazo de cada chamada ao Composio (busca e download)
  prazoDownloadMs?: number; // prazo do download do arquivo
};

// Coloca na fila de envio as imagens novas de cada pasta do Drive.
// As fotos entram como pendentes (criado_por = drive): a rotina não as envia. Só saem com o clique "Publicar agora".
export async function importarDoDrive(
  sb: SupabaseClient,
  executar: Executor,
  conexaoDrive: string,
  agora: Date,
  opcoes: OpcoesDrive = {},
): Promise<ResumoDrive> {
  const limite = opcoes.limite ?? 10;
  const prazoMs = opcoes.prazoChamadaMs ?? PRAZO_CHAMADA_MS;
  const prazoDownload = opcoes.prazoDownloadMs ?? PRAZO_DOWNLOAD_MS;
  const resumo: ResumoDrive = { importadas: 0, ja_estavam: 0, falhas: 0, pastas_sem_id: 0, motivos: [], avisos: [] };
  const { data: clientes, error } = await sb.from("clientes").select("id,drive_pasta_id").not("drive_pasta_id", "is", null);
  if (error) throw new Error(error.message);

  let avisouTempo = false;
  const semTempo = () => {
    if (opcoes.prazo === undefined || Date.now() < opcoes.prazo) return false;
    if (!avisouTempo) {
      resumo.avisos.push("Tempo da rodada esgotado: a importação do Drive parou; o restante fica para a próxima rodada.");
      avisouTempo = true;
    }
    return true;
  };

  for (const c of clientes ?? []) {
    if (resumo.importadas >= limite || semTempo()) break;
    const consulta = consultaDaPasta(String(c.drive_pasta_id));
    if (!consulta) {
      resumo.pastas_sem_id += 1;
      continue;
    }
    const lista = await executarSeguro(
      executar,
      SLUG_LISTAR_DRIVE,
      { connectedAccountId: conexaoDrive, arguments: { q: consulta, fields: "files(id,name,mimeType,size)", pageSize: 100 } },
      "leitura do Drive",
      prazoMs,
    );
    if (!lista.successful) {
      resumo.falhas += 1;
      resumo.motivos.push(mensagemDeErro(lista.error));
      continue;
    }
    const arquivos = arquivosDaResposta(lista);
    const caminhos = arquivos.map((f) => caminhoDaImagem(c.id, f.id, f.mimeType)).filter((x): x is string => !!x);
    // Pasta sem imagens não consulta o banco: um "in" vazio não é uma consulta válida
    const ja = new Set<string>();
    if (caminhos.length) {
      const { data: existentes, error: eExistentes } = await sb.from("midias").select("caminho").in("caminho", caminhos);
      if (eExistentes) {
        resumo.falhas += 1;
        resumo.motivos.push(`leitura de midias: ${eExistentes.message}`);
        continue;
      }
      for (const m of existentes ?? []) ja.add(m.caminho as string);
    }

    for (const f of arquivos) {
      const caminho = caminhoDaImagem(c.id, f.id, f.mimeType);
      if (!caminho) continue;
      if (ja.has(caminho)) {
        resumo.ja_estavam += 1;
        continue;
      }
      if (resumo.importadas >= limite || semTempo()) break;

      // Antes de baixar: nome (logo, capa, foto de perfil), formato e tamanho. A galeria aqui é vazia;
      // a repetição já é barrada pelo caminho no bucket (ja_estavam).
      const decisao = decidirFotoGaleria({ id: f.id, nome: f.name, tamanhoBytes: f.size === undefined ? undefined : Number(f.size) }, []);
      if (!decisao.aceita) {
        resumo.avisos.push(`${f.name}: ${decisao.motivo}`);
        continue;
      }

      const baixa = await executarSeguro(executar, SLUG_BAIXAR_DRIVE, { connectedAccountId: conexaoDrive, arguments: { fileId: f.id } }, "leitura do Drive", prazoMs);
      const link = baixa.successful ? linkDeDownload(baixa) : null;
      if (!link) {
        resumo.falhas += 1;
        resumo.motivos.push(baixa.successful ? "o Drive não devolveu o link de download" : mensagemDeErro(baixa.error));
        continue;
      }
      let bytes: Uint8Array;
      try {
        const resposta = await fetch(link, { signal: AbortSignal.timeout(prazoDownload) });
        if (!resposta.ok) {
          resumo.falhas += 1;
          resumo.motivos.push(`download recusado (HTTP ${resposta.status})`);
          continue;
        }
        bytes = new Uint8Array(await resposta.arrayBuffer());
      } catch {
        resumo.falhas += 1;
        resumo.motivos.push(`download sem resposta em ${formatarPrazo(prazoDownload)} ou interrompido`);
        continue;
      }

      const { error: eUp } = await sb.storage.from("midias").upload(caminho, bytes, { contentType: f.mimeType, cacheControl: "31536000", upsert: false });
      if (eUp) {
        resumo.falhas += 1;
        resumo.motivos.push(`gravação do arquivo falhou (${eUp.message})`);
        continue;
      }
      const url = sb.storage.from("midias").getPublicUrl(caminho).data.publicUrl;
      const { error: eIns } = await sb.from("midias").insert({
        cliente_id: c.id,
        caminho,
        url,
        nome_original: f.name.slice(0, 200),
        bytes: bytes.byteLength,
        categoria: "ADDITIONAL",
        // Pendente de aprovação. O banco só aceita na_fila, enviada ou cancelada em midias.status, então a
        // pendência fica na origem (criado_por = drive), e a rotina pula essas fotos (ver publicarFotos).
        status: "na_fila",
        criado_por: ORIGEM_DRIVE,
        criado_em: agora.toISOString(),
      });
      if (eIns) {
        resumo.falhas += 1;
        resumo.motivos.push(`cadastro da foto falhou (${eIns.message})`);
        const { error: eLimpa } = await sb.storage.from("midias").remove([caminho]);
        if (eLimpa) resumo.avisos.push(`arquivo sem cadastro ficou no armazenamento (${eLimpa.message})`);
        continue;
      }
      resumo.importadas += 1;
    }
  }
  return resumo;
}
