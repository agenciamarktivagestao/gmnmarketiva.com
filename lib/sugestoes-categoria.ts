// Sugestões de categorias para a equipe. Função pura: lê o que recebe e devolve perguntas.
// Nenhuma função aplica mudança no perfil do Google. A decisão é sempre da equipe.
// A categoria principal nunca aparece como troca nem como remoção: o tipo de saída só admite adição.

export type TipoSugestao = "categoria_secundaria" | "subcategoria";

export type CandidataCategoria = {
  nome: string;
  tipo: TipoSugestao;
  // Por que sugerir. Sem motivo, a candidata é descartada: a pergunta precisa dizer o porquê.
  motivo: string;
};

export type EntradaSugestoes = {
  principal: string;
  // Categorias secundárias que já estão no perfil
  secundarias?: string[];
  candidatas: CandidataCategoria[];
};

export type PerguntaEquipe = {
  tipo: TipoSugestao;
  categoria: string;
  texto: string;
  motivo: string;
};

export type Descarte = { nome: string; razao: string };

export type ResultadoSugestoes = { perguntas: PerguntaEquipe[]; descartadas: Descarte[] };

const TIPOS_VALIDOS: readonly string[] = ["categoria_secundaria", "subcategoria"];

// Acento, maiúsculas e espaços extras não mudam o resultado da comparação
export function normalizarCategoria(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function montarTexto(tipo: TipoSugestao, nome: string): string {
  return tipo === "categoria_secundaria"
    ? `Quer adicionar «${nome}» como categoria secundária do perfil?`
    : `Quer incluir «${nome}» como subcategoria do perfil?`;
}

export function sugerirCategorias(entrada: EntradaSugestoes): ResultadoSugestoes {
  const perguntas: PerguntaEquipe[] = [];
  const descartadas: Descarte[] = [];
  const principal = normalizarCategoria(entrada.principal ?? "");

  // Sem categoria principal conhecida não há base para comparar: nada é sugerido
  if (!principal) {
    for (const c of entrada.candidatas) {
      descartadas.push({ nome: (c.nome ?? "").trim(), razao: "categoria principal atual não informada" });
    }
    return { perguntas, descartadas };
  }

  const existentes = new Set<string>((entrada.secundarias ?? []).map(normalizarCategoria));
  const vistas = new Set<string>();

  for (const c of entrada.candidatas) {
    const nome = (c.nome ?? "").trim().replace(/\s+/g, " ");
    const chave = normalizarCategoria(nome);

    if (!chave) {
      descartadas.push({ nome, razao: "nome vazio" });
      continue;
    }
    if (chave === principal) {
      descartadas.push({ nome, razao: "é a categoria principal atual; ela nunca é trocada nem removida por sugestão" });
      continue;
    }
    if (existentes.has(chave)) {
      descartadas.push({ nome, razao: "já está no perfil" });
      continue;
    }
    if (vistas.has(chave)) {
      descartadas.push({ nome, razao: "repetida na lista" });
      continue;
    }
    if (!TIPOS_VALIDOS.includes(c.tipo)) {
      descartadas.push({ nome, razao: "tipo de sugestão desconhecido; só são aceitos categoria secundária e subcategoria" });
      continue;
    }
    const motivo = (c.motivo ?? "").trim();
    if (!motivo) {
      descartadas.push({ nome, razao: "sem motivo; a pergunta precisa dizer por que" });
      continue;
    }

    vistas.add(chave);
    perguntas.push({ tipo: c.tipo, categoria: nome, texto: montarTexto(c.tipo, nome), motivo });
  }

  return { perguntas, descartadas };
}
