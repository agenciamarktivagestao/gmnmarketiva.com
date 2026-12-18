"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { atualizarEspelhoAgora } from "@/app/actions";

// Refaz agora a leitura do Google deste cliente, em vez de esperar a próxima leitura do dia
export function AtualizarEspelho({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const atualizar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await atualizarEspelhoAgora(clienteId);
      if (r.erro) setErro(r.erro);
      else router.refresh();
    });

  return (
    <span className="atualizar-espelho">
      <button type="button" className="btn btn-discreto" onClick={atualizar} disabled={pendente} aria-busy={pendente}>
        {pendente ? "Atualizando…" : "Atualizar agora"}
      </button>
      {erro && (
        <span role="alert" className="atualizar-espelho-erro">
          {erro}
        </span>
      )}
    </span>
  );
}
