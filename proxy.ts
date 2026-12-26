import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { chavesSupabase, fechadoSemChaves } from "@/lib/ambiente";

// Renova a sessão do Supabase e manda quem não entrou para /login.
export async function proxy(request: NextRequest) {
  const chaves = chavesSupabase();
  if (!chaves) {
    if (fechadoSemChaves()) {
      return new NextResponse("Painel fechado: as chaves do Supabase não estão configuradas na Vercel.", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.next(); // modo demonstração (desenvolvimento e prévias)
  }

  let resposta = NextResponse.next({ request });
  const supabase = createServerClient(chaves.url, chaves.chave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const rota = request.nextUrl.pathname;
  // /p/ é o link de acompanhamento do cliente: abre sem login, só com o token secreto
  // /gbp/publicar é chamado pelo agendamento da Vercel, sem sessão: a própria rota confere o CRON_SECRET
  const publica = rota.startsWith("/login") || rota.startsWith("/auth") || rota.startsWith("/p/") || rota.startsWith("/gbp/publicar");

  if (!data.user && !publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  if (data.user && rota.startsWith("/login")) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
