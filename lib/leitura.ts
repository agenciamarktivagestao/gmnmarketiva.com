// Quantos dias corridos se passaram desde a data de uma leitura (AAAA-MM-DD ou timestamp), contando a partir de meio-dia de Brasília.
export function diasDesde(data: string, agora: Date): number {
  const inicio = Date.parse(`${data.slice(0, 10)}T12:00:00-03:00`);
  return Math.floor((agora.getTime() - inicio) / 86_400_000);
}

// Acima deste número de dias, a leitura é antiga o bastante para a tela avisar.
export const LIMITE_LEITURA_ANTIGA_DIAS = 7;

export function leituraAntiga(data: string | null | undefined, agora: Date): boolean {
  return !!data && diasDesde(data, agora) > LIMITE_LEITURA_ANTIGA_DIAS;
}
