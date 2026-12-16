import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase";
import { janelaSincronia, type DiaGbp } from "@/lib/gbp";
import { buscarMetricas, renovarAcesso } from "@/lib/gbp-api";

const UUID = /^[0-9a-f-]{36}$/i;

// Lê as métricas dos últimos 30 dias de um perfil e grava em desempenho_diario.
// Só administradores conseguem ler gbp_conexoes (guarda o refresh token), então a rotina manual é deles.
export async function POST(request: NextRequest) {
  const corpo = (await request.json().catch(() => ({}))) as { cliente?: string };
  const cliente = corpo.cliente ?? "";
  if (!UUID.test(cliente)) return NextResponse.json({ erro: "Cliente inválido" }, { status: 400 });

  const sb = await supabaseServidor();
  const { data: usuario } = await sb.auth.getUser();
  if (!usuario.user) return NextResponse.json({ erro: "Entre para continuar" }, { status: 401 });

  const { data: conexao, error: erroConexao } = await sb
    .from("gbp_conexoes")
    .select("refresh_token")
    .eq("cliente_id", cliente)
    .single();
  if (erroConexao || !conexao) return NextResponse.json({ erro: "Perfil sem conexão ou sem permissão" }, { status: 403 });

  const { data: perfil } = await sb.from("clientes").select("gbp_location").eq("id", cliente).single();
  if (!perfil?.gbp_location) return NextResponse.json({ erro: "Cliente sem local do Google" }, { status: 400 });

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return NextResponse.json({ erro: "Google não configurado" }, { status: 500 });

  const marcarErro = (mensagem: string) =>
    sb.from("gbp_conexoes").update({ ultimo_erro: mensagem.slice(0, 300) }).eq("cliente_id", cliente);

  try {
    const { accessToken } = await renovarAcesso(fetch, {
      clientId,
      clientSecret,
      refreshToken: conexao.refresh_token,
    });
    const dias = await buscarMetricas(fetch, accessToken, perfil.gbp_location, janelaSincronia(new Date()));

    const linhas = dias.map((d: DiaGbp) => ({
      cliente_id: cliente,
      dia: d.dia,
      maps_pc: d.mapsPc,
      busca_pc: d.buscaPc,
      maps_cel: d.mapsCel,
      busca_cel: d.buscaCel,
      ligacoes: d.ligacoes,
      cliques_site: d.cliquesSite,
      rotas: d.rotas,
      reservas: d.reservas,
      atualizado_em: new Date().toISOString(),
    }));
    const { error } = await sb.from("desempenho_diario").upsert(linhas, { onConflict: "cliente_id,dia" });
    if (error) throw new Error(`Não foi possível gravar: ${error.message}`);

    await sb
      .from("gbp_conexoes")
      .update({ ultima_leitura: new Date().toISOString(), ultimo_erro: null })
      .eq("cliente_id", cliente);
    return NextResponse.json({ ok: true, dias: linhas.length });
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : "Erro desconhecido";
    await marcarErro(mensagem);
    return NextResponse.json({ erro: mensagem }, { status: 502 });
  }
}
