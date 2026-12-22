// Plural em português: "1 decisão", "2 decisões". Quem formata o número (ex.: separador de milhar) passa a função.
export function plural(n: number, um: string, varios: string, formatar: (valor: number) => string = (valor) => String(valor)): string {
  return `${formatar(n)} ${n === 1 ? um : varios}`;
}
