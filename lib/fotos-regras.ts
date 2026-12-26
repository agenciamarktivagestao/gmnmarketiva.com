// Decide se um arquivo do Drive pode virar foto de galeria. Função pura: sem rede, sem banco.
// Capa, foto de perfil e logo nunca entram por aqui: só mudam por pedido explícito da equipe.

// Formatos aceitos. A ajuda do Google cita só JPG e PNG, e o importador só aceita jpeg e png, então WebP fica de fora.
export const FORMATOS_ACEITOS: readonly string[] = ["jpg", "jpeg", "png"];

// Padrão: 10 KB. É o mínimo de tamanho de arquivo citado pelo Google para fotos de perfil
// (ajuda do Google Business Profile, página 3038221: "Between 10 KB and 5 MB").
export const TAMANHO_MINIMO_PADRAO = 10 * 1024;

// Termos reservados, por palavra inteira. O nome é separado por qualquer caractere que não seja letra ou número
// (sem acento e sem maiúsculas): "LOGO-Cliente", "capa_final" e "Foto de Perfil" são pegos.
// "capacete" e "catalogo" não são pegos, porque o termo não é a palavra inteira.
// Cada termo é uma sequência de palavras, então "foto de perfil" vale com espaço, traço ou sublinhado.
export const TERMOS_RESERVADOS: readonly { termo: readonly string[]; rotulo: string }[] = [
  { termo: ["logo"], rotulo: "logo" },
  { termo: ["capa"], rotulo: "capa" },
  { termo: ["foto", "de", "perfil"], rotulo: "foto de perfil" },
  { termo: ["foto", "do", "perfil"], rotulo: "foto de perfil" },
  { termo: ["foto", "perfil"], rotulo: "foto de perfil" },
  { termo: ["fotodeperfil"], rotulo: "foto de perfil" },
  { termo: ["fotodoperfil"], rotulo: "foto de perfil" },
  { termo: ["fotoperfil"], rotulo: "foto de perfil" },
];

export type ArquivoDrive = {
  id: string;
  nome: string;
  // Tamanho em bytes. O Drive devolve isto como texto: converta para número antes.
  tamanhoBytes?: number;
};

export type FotoGaleria = { id: string; nome: string };

export type OpcoesFoto = { tamanhoMinimoBytes?: number };

export type DecisaoFoto = { aceita: boolean; motivo: string };

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Para comparar duplicatas: sem acento e sem maiúsculas, mas com os separadores do nome
const normalizarNome = (nome: string) => semAcento(nome).replace(/\s+/g, " ").trim();

// Palavras do nome, para bloquear termos: separadas por qualquer caractere que não seja letra ou número
const palavrasDo = (nome: string) => semAcento(nome).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// O termo aparece como sequência de palavras inteiras no nome
const temTermo = (palavras: string[], termo: readonly string[]) =>
  palavras.some((_, i) => termo.every((p, j) => palavras[i + j] === p));

function extensaoDe(nome: string): string {
  const i = nome.lastIndexOf(".");
  return i > 0 && i < nome.length - 1 ? nome.slice(i + 1).toLowerCase() : "";
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;

const recusa = (motivo: string): DecisaoFoto => ({ aceita: false, motivo: `Recusada: ${motivo}.` });

export function decidirFotoGaleria(arquivo: ArquivoDrive, galeria: FotoGaleria[], opcoes: OpcoesFoto = {}): DecisaoFoto {
  const minimo = opcoes.tamanhoMinimoBytes ?? TAMANHO_MINIMO_PADRAO;
  if (!Number.isFinite(minimo) || minimo < 0) {
    throw new RangeError("tamanhoMinimoBytes precisa ser um número igual ou maior que zero");
  }

  const nome = (arquivo.nome ?? "").trim();
  if (!nome) return recusa("o arquivo não tem nome");
  if (!(arquivo.id ?? "").trim()) return recusa("o arquivo não tem id do Drive");

  // Antes de tudo: termo reservado no nome recusa, mesmo com formato e tamanho válidos
  const palavras = palavrasDo(nome);
  const reservado = TERMOS_RESERVADOS.find(({ termo }) => temTermo(palavras, termo));
  if (reservado) {
    return recusa(`o nome contém "${reservado.rotulo}"; logo, capa e foto de perfil nunca viram foto de galeria`);
  }

  const formato = extensaoDe(nome);
  if (!FORMATOS_ACEITOS.includes(formato)) {
    return recusa(`formato "${formato || "sem extensão"}" não aceito; use jpg, jpeg ou png`);
  }

  const tamanho = arquivo.tamanhoBytes;
  if (tamanho === undefined || !Number.isFinite(tamanho)) return recusa("o tamanho do arquivo não foi informado");
  if (tamanho < minimo) return recusa(`arquivo pequeno demais (${kb(tamanho)}; o mínimo é ${kb(minimo)})`);

  const mesmoId = galeria.find((f) => f.id === arquivo.id);
  if (mesmoId) return recusa(`o id do Drive já está na galeria ("${mesmoId.nome}")`);

  const nomeNovo = normalizarNome(nome);
  const mesmoNome = galeria.find((f) => normalizarNome(f.nome ?? "") === nomeNovo);
  if (mesmoNome) return recusa(`já existe na galeria um arquivo com o mesmo nome ("${mesmoNome.nome}")`);

  return { aceita: true, motivo: `Aceita: ${formato}, ${kb(tamanho)}, nome e id novos na galeria.` };
}
