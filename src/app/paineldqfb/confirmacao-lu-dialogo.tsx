/**
 * O diálogo de confirmação da correção da Lu — na PRÓPRIA página.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * 🔴 POR QUE ELE EXISTE — pedido do dono em 08/09/2026, olhando a tela: «horrível de ver».
 *
 * A confirmação da Story 16.15 funcionava e mostrava a coisa certa, mas quem desenhava era
 * o `window.confirm`. A caixa nativa **corta a resposta atual** quando ela é longa, não
 * rola direito, e os botões dizem «OK / Cancelar» — dois nomes que não avisam que ali se
 * APAGA uma resposta do acervo. O comportamento estava certo; a tela é que não deixava ler
 * o que estava prestes a ser destruído, que é a única razão de a confirmação existir.
 *
 * O que este diálogo mostra, e cada item é uma resposta a um defeito medido:
 *   1. **o aviso de que SUBSTITUI** — «será apagada e trocada pelo seu texto»;
 *   2. **a PERGUNTA da FAQ-alvo em destaque** — ela NÃO muda, e é por ela que a Lu vai
 *      continuar achando a resposta (o erro de 02/07 e o card de 08/09 de manhã);
 *   3. **a RESPOSTA ATUAL inteira, em área ROLÁVEL** — é exatamente o que a caixa nativa
 *      cortava;
 *   4. **o contador** («Opção 1 de 2»), quando há mais de uma candidata;
 *   5. **botões que nomeiam a ação** — «Substituir esta resposta» e «Cancelar», nunca «OK».
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * 🔴 Sem `fetch`, sem estado de servidor e com o texto vindo de fora (`ConteudoConfirmacao`,
 * de `correcao-lu.ts`): é o que permite `confirmacao-lu-dialogo.test.tsx` RENDERIZAR e
 * afirmar sobre o DOM. Mesma divisão do `uso-esparso-card.tsx` — e pelo mesmo motivo: a
 * guarda de texto sobre o `page.tsx` não alcança JSX, comentário passa por ela, DOM não.
 *
 * ⛔ Este arquivo NÃO decide nada sobre a correção. Ele pergunta e devolve `true`/`false`.
 *    Quem escolhe o alvo é `escolherCandidata`; quem grava é a edge.
 */
'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { ConteudoConfirmacao } from './correcao-lu';

/**
 * A caixa em si. Puro: recebe o conteúdo e uma saída, não guarda nada.
 *
 * @param props.conteudo O que mostrar — montado por `conteudoDaConfirmacao`/`conteudoDaVizinha`.
 * @param props.onResponder `true` = substituir (grava), `false` = cancelar (não grava).
 */
export function ConfirmacaoLuDialogo({
  conteudo,
  onResponder,
}: {
  conteudo: ConteudoConfirmacao;
  onResponder: (substituir: boolean) => void;
}) {
  // O foco começa no CANCELAR, não no botão que apaga: se o dono chegar aqui teclando
  // (Enter no editor, por exemplo), o caminho barato tem de ser o que não destrói nada.
  const cancelarRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelarRef.current?.focus();
  }, [conteudo]);

  return (
    <div
      className="pdqfb-conf-fundo"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdqfb-conf-aviso"
      // Esc = cancelar. É o gesto que todo mundo já tem no dedo, e aqui ele cai no lado
      // seguro. Não há clique-no-fundo de propósito: selecionar texto na resposta e soltar
      // o mouse fora da caixa fecharia o diálogo no meio da leitura.
      onKeyDown={(e) => {
        if (e.key === 'Escape') onResponder(false);
      }}
    >
      <div className="pdqfb-conf">
        <div className="pdqfb-conf-cab">
          <span className="pdqfb-conf-tag">Confirmar substituição</span>
          {/* O contador só aparece quando há mais de uma candidata — «Opção 1 de 2» com
              uma opção só seria um número que não informa nada. */}
          {conteudo.contador ? (
            <span className="pdqfb-conf-cont">{conteudo.contador}</span>
          ) : null}
        </div>

        <p className="pdqfb-conf-aviso" id="pdqfb-conf-aviso">
          {conteudo.aviso}
        </p>

        <div className="pdqfb-conf-lbl">{conteudo.perguntaRotulo}</div>
        <p className="pdqfb-conf-perg">{conteudo.pergunta}</p>

        <div className="pdqfb-conf-lbl">{conteudo.respostaRotulo}</div>
        {/* 🔴 A ÁREA ROLÁVEL — o conserto do que o dono reprovou. `white-space:pre-wrap`
            preserva as quebras da resposta, e o `max-height` a mantém dentro da caixa em
            vez de empurrar os botões para fora da tela. */}
        <div className="pdqfb-conf-resp">
          {conteudo.respostaAtual.trim() ? (
            conteudo.respostaAtual
          ) : (
            // O contrato velho pode não mandar o texto atual. Caixa vazia PARECE resposta
            // vazia — e é sobre este texto que o aviso diz «será apagada». Dizer que não
            // veio é diferente de dizer que não existe.
            <em className="pdqfb-conf-vazia">
              O servidor não mandou o texto atual desta resposta.
            </em>
          )}
        </div>

        <div className="pdqfb-conf-rod">{conteudo.rodape}</div>

        <div className="pdqfb-conf-acoes">
          <button ref={cancelarRef} className="pdqfb-conf-b" onClick={() => onResponder(false)}>
            Cancelar
          </button>
          {/* O botão NOMEIA o que vai acontecer. «OK» ao lado de um texto que fala em
              apagar é o botão que o dono clicava sem ler. */}
          <button className="pdqfb-conf-b pink" onClick={() => onResponder(true)}>
            Substituir esta resposta
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * A ponte entre a regra (síncrona, testável) e a tela (assíncrona, com clique do dono).
 *
 * Devolve o `perguntar` que `escolherCandidata` recebe INJETADO e o `dialogo` que a tela
 * monta. A promessa fica pendurada até o clique — é isso que substitui o bloqueio que o
 * `window.confirm` fazia travando a aba inteira.
 *
 * 🔴 O `perguntar` NÃO pode resolver sozinho. Um `Promise.resolve(true)` aqui devolveria a
 * gravação cega com cara de conserto de visual, e nada na tela denunciaria — é o mutante
 * F9 da bancada, e o teste que o mata mede que a promessa segue PENDENTE enquanto ninguém
 * clicou.
 *
 * @example
 * const { perguntar, dialogo } = useConfirmacaoLu();
 * const alvo = await escolherCandidata(candidatasElegiveis(res.candidatas), perguntar);
 * // … e `{dialogo}` montado no JSX, senão a promessa nunca resolve.
 */
export function useConfirmacaoLu(): {
  perguntar: (conteudo: ConteudoConfirmacao) => Promise<boolean>;
  dialogo: ReactNode;
} {
  const [conteudo, setConteudo] = useState<ConteudoConfirmacao | null>(null);
  // O `resolve` mora num ref, não no estado: ele não é renderizado e guardá-lo no estado
  // faria o React tratar a função como atualizador.
  const responderRef = useRef<((substituir: boolean) => void) | null>(null);

  const perguntar = useCallback(
    (c: ConteudoConfirmacao) =>
      new Promise<boolean>((resolve) => {
        responderRef.current = resolve;
        setConteudo(c);
      }),
    [],
  );

  const responder = useCallback((substituir: boolean) => {
    const resolve = responderRef.current;
    responderRef.current = null;
    setConteudo(null);
    resolve?.(substituir);
  }, []);

  return {
    perguntar,
    dialogo: conteudo ? (
      <ConfirmacaoLuDialogo conteudo={conteudo} onResponder={responder} />
    ) : null,
  };
}
