import { AtualizarEspelho } from "./AtualizarEspelho";
import type { PerfilLido } from "@/lib/perfil";
import { dataCurta, hora } from "@/lib/rotulos";

// Diz de onde vieram os dados do perfil. Se o Google não respondeu em alguma parte, avisa e mostra a leitura guardada.
export function AvisoEspelho({ clienteId, perfil }: { clienteId: string; perfil: PerfilLido | null }) {
  if (!perfil || perfil.demonstracao || !perfil.fonte) return null;

  if (perfil.fonte === "falhou") {
    return (
      <div className="aviso aviso-espelho aviso-espelho-alerta" role="status">
        <p>
          Não consegui ler o perfil no Google agora{perfil.motivo ? `: ${perfil.motivo}` : "."} Sem leitura guardada, a capa e a logo aparecem como "não lidas" até a leitura funcionar.
        </p>
        <AtualizarEspelho clienteId={clienteId} />
      </div>
    );
  }

  if (perfil.fonte === "guardado") {
    return (
      <div className="aviso aviso-espelho aviso-espelho-alerta" role="status">
        <p>
          O Google não respondeu agora{perfil.motivo ? `: ${perfil.motivo}` : ""}. Mostrando a última leitura salva em {dataCurta(perfil.lido_em)} às {hora(perfil.lido_em)}.
        </p>
        <AtualizarEspelho clienteId={clienteId} />
      </div>
    );
  }

  if (perfil.fonte === "google-parcial") {
    return (
      <div className="aviso aviso-espelho aviso-espelho-alerta" role="status">
        <p>
          Não consegui atualizar agora: {(perfil.falhas ?? []).join(", ")}. Essas partes ficam com a última leitura salva.
        </p>
        <AtualizarEspelho clienteId={clienteId} />
      </div>
    );
  }

  return (
    <div className="aviso-espelho">
      <AtualizarEspelho clienteId={clienteId} />
    </div>
  );
}
