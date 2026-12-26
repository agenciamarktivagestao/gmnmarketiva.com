// Papel de quem está no painel (tabela equipe): decide o que a conta pode mandar ao Google.
// Sem imports: os testes rodam direto no Node.

// Quem publica no Google é administrador ou editor. Leitura só enxerga.
const PAPEIS_QUE_PUBLICAM: readonly string[] = ["admin", "editor"];

export function podePublicar(papel: string | null | undefined): boolean {
  return typeof papel === "string" && PAPEIS_QUE_PUBLICAM.includes(papel);
}

export type DecisaoDeAcesso = { ok: true } | { ok: false; erro: string };

// `papel` é o que o servidor leu na tabela equipe para o e-mail de quem chamou.
// null = o e-mail não está na equipe. Qualquer valor fora da lista é recusado (falha fechada).
export function decidirPublicacao(papel: string | null | undefined): DecisaoDeAcesso {
  if (podePublicar(papel)) return { ok: true };
  if (papel === "leitura") {
    return { ok: false, erro: "Seu acesso é só de leitura. Quem publica no Google é editor ou administrador." };
  }
  return { ok: false, erro: "Sua conta não tem acesso de edição no painel. Peça a um administrador para liberar o acesso." };
}
