import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase";
import { urlAutorizacao } from "@/lib/gbp";

const UUID = /^[0-9a-f-]{36}$/i;

// Inicia a conexão de um perfil com a conta Google da equipe. Só quem tem login chega aqui.
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const cliente = searchParams.get("cliente") ?? "";
  const sb = await supabaseServidor();
  const { data } = await sb.auth.getUser();
  if (!data.user) return NextResponse.redirect(`${origin}/login`);

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!UUID.test(cliente) || !clientId || !redirectUri) {
    return NextResponse.redirect(`${origin}/clientes?gbp=erro-config`);
  }

  const estado = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(urlAutorizacao({ clientId, redirectUri, estado }));
  // O estado vai num cookie curto e é conferido no retorno, para ninguém conectar um perfil por engano.
  res.cookies.set("gbp_oauth", `${estado}.${cliente}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/gbp",
  });
  return res;
}
