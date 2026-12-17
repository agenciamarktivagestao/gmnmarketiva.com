"use client";

// Abre a janela de impressão do navegador; de lá dá para imprimir ou escolher "Salvar como PDF".
// O que sai no papel é o que a tela mostra, sem o menu e sem os botões (ver as regras de impressão no CSS).
export function BotaoImprimir({ rotulo = "Imprimir ou salvar em PDF" }: { rotulo?: string }) {
  return (
    <button type="button" className="btn btn-primario no-print" onClick={() => window.print()}>
      {rotulo}
    </button>
  );
}
