import type { SupabaseClient } from "@supabase/supabase-js";
import { executarSeguro, mensagemDeErro, type Executor } from "./gbp-publicar.ts";

export const SLUG_LISTAR_DRIVE = "GOOGLEDRIVE_FIND_FILE";
export const SLUG_BAIXAR_DRIVE = "GOOGLEDRIVE_DOWNLOAD_FILE";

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

type Arquivo = { id: string; name: string; mimeType: string };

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

// motivos: o texto de cada leitura do Drive que falhou
export type ResumoDrive = { importadas: number; ja_estavam: number; falhas: number; pastas_sem_id: number; motivos: string[] };

// Coloca na fila de envio as imagens novas de cada pasta do Drive. Limite por execução para não estourar o tempo.
export async function importarDoDrive(
  sb: SupabaseClient,
  executar: Executor,
  conexaoDrive: string,
  agora: Date,
  limite = 10,
): Promise<ResumoDrive> {
  const resumo: ResumoDrive = { importadas: 0, ja_estavam: 0, falhas: 0, pastas_sem_id: 0, motivos: [] };
  const { data: clientes, error } = await sb.from("clientes").select("id,drive_pasta_id").not("drive_pasta_id", "is", null);
  if (error) throw new Error(error.message);

  for (const c of clientes ?? []) {
    if (resumo.importadas >= limite) break;
    const consulta = consultaDaPasta(String(c.drive_pasta_id));
    if (!consulta) {
      resumo.pastas_sem_id += 1;
      continue;
    }
    const lista = await executarSeguro(
      executar,
      SLUG_LISTAR_DRIVE,
      { connectedAccountId: conexaoDrive, arguments: { q: consulta, fields: "files(id,name,mimeType)", pageSize: 100 } },
      "leitura do Drive",
    );
    if (!lista.successful) {
      resumo.falhas += 1;
      resumo.motivos.push(mensagemDeErro(lista.error));
      continue;
    }
    const arquivos = arquivosDaResposta(lista);
    const caminhos = arquivos.map((f) => caminhoDaImagem(c.id, f.id, f.mimeType)).filter((x): x is string => !!x);
    const { data: existentes } = await sb.from("midias").select("caminho").in("caminho", caminhos);
    const ja = new Set((existentes ?? []).map((m) => m.caminho as string));

    for (const f of arquivos) {
      const caminho = caminhoDaImagem(c.id, f.id, f.mimeType);
      if (!caminho) continue;
      if (ja.has(caminho)) {
        resumo.ja_estavam += 1;
        continue;
      }
      if (resumo.importadas >= limite) break;
      const baixa = await executarSeguro(executar, SLUG_BAIXAR_DRIVE, { connectedAccountId: conexaoDrive, arguments: { fileId: f.id } }, "leitura do Drive");
      const link = baixa.successful ? linkDeDownload(baixa) : null;
      if (!link) {
        resumo.falhas += 1;
        if (!baixa.successful) resumo.motivos.push(mensagemDeErro(baixa.error));
        continue;
      }
      const resposta = await fetch(link);
      if (!resposta.ok) {
        resumo.falhas += 1;
        continue;
      }
      const bytes = new Uint8Array(await resposta.arrayBuffer());
      const { error: eUp } = await sb.storage.from("midias").upload(caminho, bytes, { contentType: f.mimeType, cacheControl: "31536000", upsert: false });
      if (eUp) {
        resumo.falhas += 1;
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
        status: "na_fila",
        criado_por: "drive",
        criado_em: agora.toISOString(),
      });
      if (eIns) {
        resumo.falhas += 1;
        await sb.storage.from("midias").remove([caminho]);
        continue;
      }
      resumo.importadas += 1;
    }
  }
  return resumo;
}
