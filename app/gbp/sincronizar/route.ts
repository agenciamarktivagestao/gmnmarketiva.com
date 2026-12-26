import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase";
import { janelaSincronia } from "@/lib/gbp";
import { clienteComposio, gravarLeituraDiaria, lerMetricasDiarias, usuarioDaConexao } from "@/lib/gbp-composio";
import { idDoLocal, mensagemDoErro, motivoDaFalha } from "@/lib/espelho-gbp";
import { decidirPublicacao } from "@/lib/acesso";

const UUID = /^[0-9a-f-]{36}$/i;

// Lê as métricas dos últimos 30 dias de um perfil pelo Composio e grava em desempenho_diario.
export async function POST(request: NextRequest) {
  const corpo = (await request.json().catch(() => ({}))) as { cliente?: string };
  const cliente = corpo.cliente ?? "";
  if (!UUID.test(cliente)) return NextResponse.json({ erro: "Cliente inválido" }, { status: 400 });

  const sb = await supabaseServidor();
  const { data: usuario } = await sb.auth.getUser();
  if (!usuario.user) return NextResponse.json({ erro: "Entre para continuar" }, { status: 401 });

  // Papel conferido antes de qualquer chamada ao Google: quem é só "leitura" não atualiza os dados.
  // Sem linha em equipe, ou erro na leitura, a rota para (falha fechada).
  const email = (usuario.user.email ?? "").toLowerCase();
  const { data: membro, error: erroMembro } = await sb.from("equipe").select("papel").eq("email", email).maybeSingle();
  if (erroMembro) return NextResponse.json({ erro: "Não consegui conferir o seu acesso agora. Tente de novo." }, { status: 500 });
  if (!decidirPublicacao((membro?.papel as string | undefined) ?? null).ok) {
    return NextResponse.json({ erro: "Só editores e administradores atualizam os dados do Google." }, { status: 403 });
  }

  const { data: conexao, error: erroConexao } = await sb
    .from("gbp_conexoes")
    .select("composio_conexao_id")
    .eq("cliente_id", cliente)
    .maybeSingle();
  if (erroConexao) {
    console.error("gbp_conexoes:", erroConexao.message);
    return NextResponse.json({ erro: "Não foi possível ler a conexão do perfil" }, { status: 500 });
  }
  if (!conexao) return NextResponse.json({ erro: "Perfil sem conexão ou sem permissão" }, { status: 403 });

  const { data: perfil, error: erroPerfil } = await sb.from("clientes").select("gbp_location").eq("id", cliente).maybeSingle();
  if (erroPerfil) {
    console.error("clientes:", erroPerfil.message);
    return NextResponse.json({ erro: "Não foi possível ler o cadastro do cliente" }, { status: 500 });
  }
  const locationName = idDoLocal(perfil?.gbp_location ?? null);
  if (!locationName) return NextResponse.json({ erro: "Cliente sem local do Google" }, { status: 400 });

  const marcarErro = async (mensagem: string) => {
    const { error } = await sb.from("gbp_conexoes").update({ ultimo_erro: mensagem.slice(0, 300) }).eq("cliente_id", cliente);
    if (error) console.error("gbp_conexoes (erro):", error.message);
  };

  try {
    const composio = clienteComposio();
    const janela = janelaSincronia(new Date()); // calculada uma vez: a chamada e a gravação usam o mesmo intervalo
    const usuario = await usuarioDaConexao(composio, conexao.composio_conexao_id);
    const resposta = await lerMetricasDiarias(composio, conexao.composio_conexao_id, usuario, locationName, janela);
    return NextResponse.json(await gravarLeituraDiaria(sb, cliente, resposta, janela));
  } catch (e) {
    // O painel recebe o texto explicado; o original (com status HTTP e id da conexão) fica no log
    const bruto = mensagemDoErro(e);
    console.error("gbp sincronizar:", bruto);
    const mensagem = motivoDaFalha(bruto);
    await marcarErro(mensagem);
    return NextResponse.json({ erro: mensagem }, { status: 502 });
  }
}
