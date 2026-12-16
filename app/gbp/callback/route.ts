import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase";
import { trocarCodigo } from "@/lib/gbp";
import { listarContas } from "@/lib/gbp-api";

// Retorno do Google depois que a equipe autoriza o perfil.
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const sair = (motivo: string) => {
    const res = NextResponse.redirect(`${origin}/clientes?gbp=${motivo}`);
    res.cookies.set("gbp_oauth", "", { path: "/gbp", maxAge: 0 });
    return res;
  };

  if (searchParams.get("error")) return sair("negado");
  const codigo = searchParams.get("code");
  const estadoRecebido = searchParams.get("state");
  const cookie = request.cookies.get("gbp_oauth")?.value ?? "";
  const [estadoEsperado, cliente] = cookie.split(".");
  if (!codigo || !estadoRecebido || estadoRecebido !== estadoEsperado || !cliente) return sair("estado-invalido");

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) return sair("erro-config");

  const sb = await supabaseServidor();
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) return NextResponse.redirect(`${origin}/login`);

  try {
    const tokens = await trocarCodigo(fetch, { code: codigo, clientId, clientSecret, redirectUri });
    if (!tokens.refreshToken) return sair("sem-refresh");

    const contas = await listarContas(fetch, tokens.accessToken);
    // Se a conta tem mais de uma empresa, a escolha fica para uma próxima versão da tela.
    if (contas.length !== 1) return sair(contas.length === 0 ? "sem-conta" : "varias-contas");

    const { error } = await sb.from("gbp_conexoes").upsert({
      cliente_id: cliente,
      conta_google: data.user.email.toLowerCase(),
      conta_gbp: contas[0],
      refresh_token: tokens.refreshToken,
      ultimo_erro: null,
      conectado_em: new Date().toISOString(),
    });
    if (error) return sair("sem-permissao");
    return sair("ok");
  } catch {
    return sair("falhou");
  }
}
