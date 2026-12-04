"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { reabrirAlertaAvaliacao, responderAlertaAvaliacao, tratarAlertaAvaliacao } from "@/app/actions";
import { Estrelas } from "@/components/Estrelas";
import { DESFECHO_MANTIDA, DESFECHO_SUMIU, LIMITE_DESFECHO, LIMITE_RESPOSTA, conferenciaDoAlerta, motivoRotulo, respostaInicial } from "@/lib/avaliacoes-ruins";
import type { AlertaAvaliacao } from "@/lib/avaliacoes-ruins";
import { dataCurta, hora } from "@/lib/rotulos";

const TEXTO_CURTO = 320;
// Atalhos para o campo "Como foi tratada?": só preenchem o texto, que ainda pode ser editado
const SUGESTOES = ["Respondida pelo dono", "Deixada como está"];

// Uma avaliação ruim: o que ela diz, por que a rotina avisou e a resposta já pronta (montada pela rotina no tom do cliente)
// para a equipe editar e publicar. Quando a empresa já respondeu no Google, o cartão mostra essa resposta e deixa
// manter ou trocar. Como alternativa, dá para marcar como tratada sem publicar nada. Cada alerta em aberto mostra quando a
// rotina conferiu a avaliação no Google pela última vez; se ela sumiu do perfil, não há resposta a publicar, só encerrar.
export function AlertaAvaliacaoCartao({ a, podeEditar, assinatura }: { a: AlertaAvaliacao; podeEditar: boolean; assinatura?: string | null }) {
  const id = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const padrao = respostaInicial(a, assinatura);
  const [lerTudo, setLerTudo] = useState(false);
  const [desfecho, setDesfecho] = useState("");
  const [resposta, setResposta] = useState(padrao);
  const [trocando, setTrocando] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const texto = a.texto?.trim() ?? "";
  const longo = texto.length > TEXTO_CURTO;
  const tratada = a.situacao === "tratada";
  const conferencia = conferenciaDoAlerta(a);
  const sumiu = a.no_google === "sumiu";
  const respostaAtual = a.resposta_atual?.trim() ?? "";
  const jaRespondida = respostaAtual !== "";
  const modeloPadrao = !a.resposta_sugerida?.trim(); // a rotina não montou uma resposta para este alerta
  const podeResponder = Boolean(a.review_id); // sem o código do Google não há como a rotina achar a avaliação
  const editada = resposta.trim() !== padrao.trim();
  const excesso = resposta.length > LIMITE_RESPOSTA;

  // A caixa cresce com o texto, em qualquer largura de tela (e de novo quando a gaveta "Trocar a resposta" abre)
  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [resposta, tratada, trocando]);

  const tratar = (texto: string) =>
    iniciar(async () => {
      setErro(null);
      const r = await tratarAlertaAvaliacao(a.id, texto);
      if (r.erro) setErro(r.erro);
    });
  const publicar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await responderAlertaAvaliacao(a.id, resposta);
      if (r.erro) setErro(r.erro);
    });
  const reabrir = () =>
    iniciar(async () => {
      setErro(null);
      const r = await reabrirAlertaAvaliacao(a.id);
      if (r.erro) setErro(r.erro);
    });

  const editor = (
    <div className="avaliacao-resposta">
      <label htmlFor={`${id}-r`}>
        {jaRespondida ? "Nova resposta" : "Resposta sugerida"}
        {editada ? " (editada)" : ""}
      </label>
      <textarea id={`${id}-r`} ref={campo} rows={4} value={resposta} onChange={(e) => setResposta(e.target.value)} aria-describedby={`${id}-n ${id}-s`} />
      <p id={`${id}-n`} className={excesso ? "contador contador-alerta" : "contador"}>
        {resposta.length} de {LIMITE_RESPOSTA} caracteres
      </p>
      <p id={`${id}-s`} className="alerta-aviso-substitui">
        {jaRespondida
          ? "Esta resposta substitui a que está no Google. "
          : modeloPadrao
            ? "Modelo padrão: a rotina monta uma resposta no tom do cliente nos próximos alertas. "
            : ""}
        A rotina publica na próxima madrugada e confere no Google.
      </p>
      <div className="avaliacao-botoes">
        <button type="button" className="btn btn-primario" disabled={pendente || !resposta.trim() || excesso} onClick={publicar}>
          {jaRespondida ? "Publicar a nova resposta" : "Publicar resposta"}
        </button>
      </div>
    </div>
  );

  const tratarSemResponder = (
    <div className="avaliacao-resposta">
      <label htmlFor={`${id}-d`}>Como foi tratada?</label>
      <input
        id={`${id}-d`}
        type="text"
        value={desfecho}
        maxLength={LIMITE_DESFECHO}
        onChange={(e) => setDesfecho(e.target.value)}
        placeholder="Por exemplo: respondida pelo dono"
        autoComplete="off"
      />
      <div className="alerta-sugestoes" role="group" aria-label="Atalhos para o texto">
        {SUGESTOES.map((s) => (
          <button key={s} type="button" className="chip" onClick={() => setDesfecho(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="avaliacao-botoes">
        <button type="button" className="btn" disabled={pendente || !desfecho.trim()} onClick={() => tratar(desfecho)}>
          Marcar como tratada
        </button>
      </div>
    </div>
  );

  return (
    <article className={`avaliacao alerta-avaliacao${tratada ? " alerta-tratada" : ""}`} aria-busy={pendente}>
      <header className="avaliacao-topo">
        <strong>{a.avaliador}</strong>
        <Estrelas n={a.estrelas} />
        <span className="alerta-motivo">{motivoRotulo(a.motivo)}</span>
        <span className="avaliacao-data" suppressHydrationWarning>
          {a.avaliada_em ? `avaliada em ${dataCurta(`${a.avaliada_em}T12:00:00Z`)}` : `avisada em ${dataCurta(a.detectada_em)}`}
        </span>
      </header>

      {texto ? (
        <blockquote className="avaliacao-texto">
          {longo && !lerTudo ? `${texto.slice(0, TEXTO_CURTO).trimEnd()}…` : texto}
          {longo && (
            <button type="button" className="btn btn-discreto" aria-expanded={lerTudo} onClick={() => setLerTudo(!lerTudo)}>
              {lerTudo ? "Mostrar menos" : "Ler tudo"}
            </button>
          )}
        </blockquote>
      ) : (
        <p className="avaliacao-texto avaliacao-sem-texto">Só a nota, sem comentário.</p>
      )}

      {a.motivo_detalhe && (
        <p className="alerta-porque">
          <strong>Por que a rotina avisou:</strong> {a.motivo_detalhe}
        </p>
      )}

      {tratada ? (
        <div className="avaliacao-feita" role="status">
          <p>
            Tratada{a.tratada_em ? ` em ${dataCurta(a.tratada_em)}` : ""}
            {a.tratada_por ? ` por ${a.tratada_por.split("@")[0]}` : ""}.
          </p>
          {a.desfecho && <p>{a.desfecho}</p>}
          {podeEditar && (
            <button type="button" className="btn btn-discreto" onClick={reabrir} disabled={pendente}>
              Reabrir
            </button>
          )}
        </div>
      ) : sumiu ? (
        <>
          <p className="alerta-conferencia alerta-conferencia-atencao" suppressHydrationWarning>
            Conferido no Google em {a.conferida_em ? `${dataCurta(a.conferida_em)} às ${hora(a.conferida_em)}` : "data desconhecida"}: {conferencia.texto}
          </p>
          <div className="alerta-sumiu" role="status">
            <p>
              <strong>Esta avaliação não aparece mais no Google.</strong> Não há o que responder. Se a rotina continuar sem encontrá-la, ela encerra este alerta
              sozinha.
            </p>
            {podeEditar && (
              <button type="button" className="btn" disabled={pendente} onClick={() => tratar(DESFECHO_SUMIU)}>
                Encerrar alerta
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <p className={`alerta-conferencia${conferencia.tom === "atencao" ? " alerta-conferencia-atencao" : ""}`} suppressHydrationWarning>
            {conferencia.conferido && a.conferida_em
              ? `Conferido no Google em ${dataCurta(a.conferida_em)} às ${hora(a.conferida_em)}: ${conferencia.texto}`
              : conferencia.texto}
          </p>
          {jaRespondida && (
            <div className="alerta-resposta-atual">
              <p className="alerta-resposta-atual-titulo">A empresa já respondeu no Google</p>
              <blockquote>{respostaAtual}</blockquote>
            </div>
          )}
          {podeEditar &&
            (!podeResponder ? (
              <>
                <p className="alerta-aviso-substitui">
                  Este alerta não tem o código da avaliação no Google (foi lançado à mão), então a resposta não pode ser publicada por aqui. Responda pelo
                  perfil e marque como tratada.
                </p>
                {tratarSemResponder}
              </>
            ) : jaRespondida ? (
              <>
                <div className="avaliacao-botoes">
                  <button type="button" className="btn btn-primario" disabled={pendente} onClick={() => tratar(DESFECHO_MANTIDA)}>
                    Manter a resposta atual
                  </button>
                </div>
                <details className="alerta-sem-resposta" open={trocando} onToggle={(e) => setTrocando(e.currentTarget.open)}>
                  <summary>Trocar a resposta</summary>
                  {editor}
                </details>
              </>
            ) : (
              <>
                {editor}
                <details className="alerta-sem-resposta">
                  <summary>Tratar sem publicar resposta</summary>
                  {tratarSemResponder}
                </details>
              </>
            ))}
        </>
      )}
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
    </article>
  );
}
