import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { clienteComposio, executorDoComposio } from "@/lib/gbp-composio";
import { falhasDaRodada, publicarFotos, publicarRespostas, rodarEtapa, valorDaEtapa } from "@/lib/gbp-publicar";
import { importarDoDrive, type ResumoDrive } from "@/lib/drive-imagens";
import { atualizarConcorrentes } from "@/lib/concorrencia";
import { FUSO, diaChave } from "@/lib/semana";

// Aviso de etapa que não roda hoje (não é falha)
type Aviso = { motivo: string };
type ResultadoConcorrencia = Awaited<ReturnType<typeof atualizarConcorrentes>>;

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
  const executar = executorDoComposio(clienteComposio());

  const agora = new Date();
  try {
    // Cada etapa roda mesmo se a anterior falhar: o que não deu certo volta na lista de falhas
    // 1) Imagens novas da pasta do Drive entram na fila (só lê o Drive)
    const conexaoDrive = process.env.COMPOSIO_DRIVE_CONEXAO_ID;
    const drive = await rodarEtapa<ResumoDrive | Aviso>(() =>
      conexaoDrive ? importarDoDrive(sb, executar, conexaoDrive, agora) : Promise.resolve({ motivo: "Falta COMPOSIO_DRIVE_CONEXAO_ID." }),
    );
    // 2) Fotos da fila vão ao perfil (logo e capa ficam de fora)
    const fotos = await rodarEtapa(() => publicarFotos(sb, executar, agora));
    // 3) Respostas que a equipe aprovou vão ao Google
    const respostas = await rodarEtapa(() => publicarRespostas(sb, executar, agora));
    // 4) Concorrentes: uma busca por cliente, só na segunda-feira
    const diaSemana = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, weekday: "short" }).format(agora);
    const concorrencia = await rodarEtapa<ResultadoConcorrencia | Aviso>(() =>
      diaSemana === "Mon" ? atualizarConcorrentes(sb, executar, diaChave(agora)) : Promise.resolve({ motivo: "Só roda na segunda-feira." }),
    );
    const falhas = falhasDaRodada({ drive, fotos, respostas, concorrencia });
    return NextResponse.json(
      {
        ok: falhas.length === 0,
        drive: valorDaEtapa(drive),
        fotos: valorDaEtapa(fotos),
        respostas: valorDaEtapa(respostas),
        concorrencia: valorDaEtapa(concorrencia),
        falhas,
      },
      { status: falhas.length ? 500 : 200 },
    );
  } catch (e) {
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : "Falha inesperada." }, { status: 500 });
  }
}
