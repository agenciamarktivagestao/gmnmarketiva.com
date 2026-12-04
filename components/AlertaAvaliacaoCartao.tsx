"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { reabrirAlertaAvaliacao, responderAlertaAvaliacao, tratarAlertaAvaliacao } from "@/app/actions";
import { Estrelas } from "@/components/Estrelas";
import { LIMITE_DESFECHO, LIMITE_RESPOSTA, gerarRespostaPadrao, motivoRotulo } from "@/lib/avaliacoes-ruins";
import type { AlertaAvaliacao } from "@/lib/avaliacoes-ruins";
import { dataCurta } from "@/lib/rotulos";

const TEXTO_CURTO = 320;
// Atalhos para o campo "Como foi tratada?": só preenchem o texto, que ainda pode ser editado
const SUGESTOES = ["Respondida pelo dono", "Deixada como está"];

// Uma avaliação ruim: o que ela diz, por que a rotina avisou, a resposta sugerida para a equipe aprovar e,
// como alternativa, o botão de marcar como tratada sem publicar resposta
export function AlertaAvaliacaoCartao({ a, podeEditar, assinatura }: { a: AlertaAvaliacao; podeEditar: boolean; assinatura?: string | null }) {
  const id = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const padrao = gerarRespostaPadrao({ avaliador: a.avaliador, texto: a.texto, assinatura });
  const [lerTudo, setLerTudo] = useState(false);
  const [desfecho, setDesfecho] = useState("");
  const [resposta, setResposta] = useState(padrao);
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const texto = a.texto?.trim() ?? "";
  const longo = texto.length > TEXTO_CURTO;
  const tratada = a.situacao === "tratada";
  const podeResponder = Boolean(a.review_id); // sem o código do Google não há como a rotina achar a avaliação
  const editada = resposta.trim() !== padrao.trim();
  const excesso = resposta.length > LIMITE_RESPOSTA;

  // A caixa cresce com o texto, em qualquer largura de tela
  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [resposta, tratada]);

  const tratar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await tratarAlertaAvaliacao(a.id, desfecho);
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
        <button type="button" className="btn" disabled={pendente || !desfecho.trim()} onClick={tratar}>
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
      ) : (
        podeEditar &&
        (podeResponder ? (
          <>
            <div className="avaliacao-resposta">
              <label htmlFor={`${id}-r`}>Resposta sugerida{editada ? " (editada)" : ""}</label>
              <textarea id={`${id}-r`} ref={campo} rows={4} value={resposta} onChange={(e) => setResposta(e.target.value)} aria-describedby={`${id}-n ${id}-s`} />
              <p id={`${id}-n`} className={excesso ? "contador contador-alerta" : "contador"}>
                {resposta.length} de {LIMITE_RESPOSTA} caracteres
              </p>
              <p id={`${id}-s`} className="alerta-aviso-substitui">
                Se a avaliação já tiver resposta da empresa no Google, esta substitui a atual. A rotina publica na próxima madrugada e confere no Google.
              </p>
              <div className="avaliacao-botoes">
                <button type="button" className="btn btn-primario" disabled={pendente || !resposta.trim() || excesso} onClick={publicar}>
                  Publicar resposta
                </button>
              </div>
            </div>
            <details className="alerta-sem-resposta">
              <summary>Tratar sem publicar resposta</summary>
              {tratarSemResponder}
            </details>
          </>
        ) : (
          <>
            <p className="alerta-aviso-substitui">
              Este alerta não tem o código da avaliação no Google (foi lançado à mão), então a resposta não pode ser publicada por aqui. Responda pelo perfil e marque
              como tratada.
            </p>
            {tratarSemResponder}
          </>
        ))
      )}
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
    </article>
  );
}
