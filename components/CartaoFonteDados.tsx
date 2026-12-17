"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { dataHoraBR, textoDaSituacao, type ConexaoGbp, type SituacaoConexao } from "@/lib/conexao-gbp";

type Props = {
  clienteId: string;
  conexao: ConexaoGbp | null;
  situacao: SituacaoConexao;
  podeSincronizar: boolean;
};

// Mostra de onde vêm os números deste perfil e quando foram lidos pela última vez. O botão lê o Google agora.
export function CartaoFonteDados({ clienteId, conexao, situacao, podeSincronizar }: Props) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function sincronizar() {
    setOcupado(true);
    setAviso(null);
    try {
      const r = await fetch("/gbp/sincronizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cliente: clienteId }),
      });
      const corpo = (await r.json().catch(() => ({}))) as { ok?: boolean; dias?: number; erro?: string };
      if (!r.ok || !corpo.ok) {
        setAviso(corpo.erro ?? "Não foi possível ler o Google agora.");
      } else {
        setAviso(`Lidos ${corpo.dias} dias do Google.`);
        router.refresh();
      }
    } catch {
      setAviso("Sem resposta do servidor. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className={`fonte-dados fonte-dados-${situacao}`} aria-labelledby="t-fonte-dados">
      <div className="fonte-dados-linha">
        <h2 id="t-fonte-dados" className="fonte-dados-titulo">
          Fonte dos números
        </h2>
        <p className="fonte-dados-situacao">
          <span className="fonte-dados-marca" aria-hidden="true" />
          {textoDaSituacao(situacao)}
        </p>
      </div>
      <p className="fonte-dados-detalhe">
        {conexao ? (
          <>
            Conectado em {dataHoraBR(conexao.conectado_em)}.{" "}
            {conexao.ultima_leitura ? `Última leitura: ${dataHoraBR(conexao.ultima_leitura)}.` : "Ainda não houve leitura."}
            {conexao.ultimo_erro && <span className="fonte-dados-erro"> Erro: {conexao.ultimo_erro}</span>}
          </>
        ) : (
          "Este perfil ainda não está ligado ao Google. Os números vêm da rotina até a conexão ser feita."
        )}
      </p>
      {conexao && podeSincronizar && (
        <div className="fonte-dados-acao">
          <button type="button" className="btn btn-primario" onClick={sincronizar} disabled={ocupado}>
            {ocupado ? "Lendo o Google…" : "Ler o Google agora"}
          </button>
          {aviso && (
            <p className="fonte-dados-aviso" role="status">
              {aviso}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
