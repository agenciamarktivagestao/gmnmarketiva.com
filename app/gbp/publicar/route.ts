import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { clienteComposio } from "@/lib/gbp-composio";
import { publicarFotos, publicarRespostas, type Executor } from "@/lib/gbp-publicar";
import { importarDoDrive } from "@/lib/drive-imagens";
import { atualizarConcorrentes } from "@/lib/concorrencia";
import { FUSO, diaChave } from "@/lib/semana";

// Chamada pelo agendamento da Vercel (vercel.json) todo dia. Só publica o que a equipe já aprovou no painel.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chaveServico = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chaveServico) {
    return NextResponse.json({ erro: "Faltam NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 });
  }

  const sb = createClient(url, chaveServico, { auth: { persistSession: false, autoRefreshToken: false } });
  const composio = clienteComposio();
  const executar: Executor = (slug, args) => composio.tools.execute(slug, args);

  const agora = new Date();
  try {
    // 1) Imagens novas da pasta do Drive entram na fila (só lê o Drive)
    const conexaoDrive = process.env.COMPOSIO_DRIVE_CONEXAO_ID;
    const drive = conexaoDrive ? await importarDoDrive(sb, executar, conexaoDrive, agora) : { motivo: "Falta COMPOSIO_DRIVE_CONEXAO_ID." };
    // 2) Fotos da fila vão ao perfil (logo e capa ficam de fora)
    const fotos = await publicarFotos(sb, executar, agora);
    // 3) Respostas que a equipe aprovou vão ao Google
    const respostas = await publicarRespostas(sb, executar, agora);
    // 4) Concorrentes: uma busca por cliente, só na segunda-feira
    const diaSemana = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, weekday: "short" }).format(agora);
    const concorrencia = diaSemana === "Mon" ? await atualizarConcorrentes(sb, executar, diaChave(agora)) : { motivo: "Só roda na segunda-feira." };
    return NextResponse.json({ ok: true, drive, fotos, respostas, concorrencia });
  } catch (e) {
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : "Falha inesperada." }, { status: 500 });
  }
}
