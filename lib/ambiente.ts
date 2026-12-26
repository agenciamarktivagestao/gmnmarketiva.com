export function chavesSupabase(): { url: string; chave: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) return null;
  return { url, chave };
}

export const modoDemonstracao = () => chavesSupabase() === null;

// Em produção e nas prévias, sem as chaves do Supabase o painel fecha, em vez de abrir sem login
// (a prévia também tem dados de clientes em data/seed.json). Só o desenvolvimento local abre em modo demonstração.
export const fechadoSemChaves = (ambiente: string | undefined = process.env.VERCEL_ENV) =>
  ambiente === "production" || ambiente === "preview";
