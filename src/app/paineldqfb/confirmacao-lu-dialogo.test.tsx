/**
 * O diálogo de confirmação da correção da Lu, RENDERIZADO.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * 🔴 POR QUE ESTE ARQUIVO EXISTE, e por que ele renderiza de verdade
 *
 * Trocar uma confirmação é exatamente onde se perde a proteção sem perceber: basta o
 * diálogo novo resolver `true` sozinho e a gravação cega volta — calada, com cara de
 * conserto de visual. Nenhuma guarda de TEXTO sobre o `page.tsx` pega isso: a chamada
 * continuaria escrita igual.
 *
 * O que só o DOM prova, e é o que está medido aqui:
 *   • a promessa fica PENDENTE enquanto ninguém clica (mutante F9 da bancada);
 *   • a resposta atual aparece INTEIRA — era o que a caixa nativa cortava;
 *   • os botões nomeiam a ação, e não existe «OK» nenhum na tela.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * ⛔ NÃO cobre: se a caixa fica bonita, se o overlay cobre a tela, se a área ROLA de fato
 *    — jsdom não tem layout e o CSS desta tela mora no `page.tsx`. Que a classe da área
 *    rolável exista e declare `overflow:auto` é medido em `page-fiacao.test.ts`; o resto é
 *    o olho do dono.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ConfirmacaoLuDialogo, useConfirmacaoLu } from './confirmacao-lu-dialogo';
import { conteudoDaConfirmacao, conteudoDaVizinha, type CandidataFaq } from './correcao-lu';

afterEach(cleanup);

const CAND: CandidataFaq = {
  id: '17fcd5c4-64eb-46af-a41a-06ab8a7cd5b5',
  pergunta: 'Fiz o bolo de chocolate cresceu mas qdo tirei do forno ele murchou, o que pode ter sido?',
  resposta_atual: 'Se ele baixou muito, pode não ter assado o suficiente. Ou choque térmico ao sair do forno.',
  curadoria_status: 'aprovado',
};
const OUTRA: CandidataFaq = {
  id: '50d8f032-0000-4000-8000-000000000005',
  pergunta: 'Fran fiquei com dúvida nas medidas das castanhas do doce de leite',
  resposta_atual: 'Para o doce de leite a castanha entra na mesma proporção do leite base.',
  curadoria_status: 'aprovado',
};

/** Uma resposta LONGA de verdade — o caso que derrubou a caixa nativa. */
const RESPOSTA_LONGA =
  'Começo da resposta que o dono precisa ler inteira.\n\n' +
  Array.from({ length: 40 }, (_, i) => `Parágrafo ${i + 1} sobre temperagem, ponto e resfriamento.`).join('\n') +
  '\n\nFIM-DA-RESPOSTA-QUE-SERIA-CORTADA';

describe('o que o dono vê antes de a resposta ser trocada', () => {
  it('mostra o aviso, a pergunta da FAQ-alvo e a resposta que será apagada', () => {
    render(<ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={() => {}} />);
    const caixa = screen.getByRole('dialog');
    expect(caixa.textContent).toContain('vai SUBSTITUIR');
    expect(caixa.textContent).toContain('murchou');
    expect(caixa.textContent).toContain('choque térmico');
    // as duas frases que fazem entender o risco
    expect(caixa.textContent).toContain('continua a mesma');
    expect(caixa.textContent).toContain('será apagada e trocada pelo seu texto');
  });

  it('🔴 a resposta longa aparece INTEIRA — é o que a caixa do navegador cortava', () => {
    const conteudo = { ...conteudoDaConfirmacao(CAND, 0, 1), respostaAtual: RESPOSTA_LONGA };
    render(<ConfirmacaoLuDialogo conteudo={conteudo} onResponder={() => {}} />);
    const caixa = screen.getByRole('dialog');
    // o começo E o fim: um `slice` de corte mataria só o segundo
    expect(caixa.textContent).toContain('Começo da resposta que o dono precisa ler inteira.');
    expect(caixa.textContent).toContain('FIM-DA-RESPOSTA-QUE-SERIA-CORTADA');
    expect(caixa.textContent).toContain('Parágrafo 40');
  });

  it('🔴 os botões NOMEIAM a ação — e não existe «OK» na tela', () => {
    render(<ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={() => {}} />);
    expect(screen.getByRole('button', { name: 'Substituir esta resposta' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    // «OK» ao lado de um texto que fala em apagar é o botão que se clica sem ler
    expect(screen.queryByRole('button', { name: 'OK' })).toBeNull();
    expect(screen.getByRole('dialog').textContent).not.toContain('OK');
  });

  it('com 2 candidatas mostra o contador e o que Cancelar faz; com 1 não mostra contador', () => {
    const { unmount } = render(
      <ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 2)} onResponder={() => {}} />,
    );
    expect(screen.getByRole('dialog').textContent).toContain('Opção 1 de 2');
    expect(screen.getByRole('dialog').textContent).toContain('Cancelar = ver a próxima');
    unmount();

    render(<ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(OUTRA, 0, 1)} onResponder={() => {}} />);
    expect(screen.getByRole('dialog').textContent).not.toContain('Opção');
    expect(screen.getByRole('dialog').textContent).toContain('Cancelar = não mexe em nada');
  });

  it('🔴 resposta atual VAZIA diz que o servidor não mandou o texto — caixa vazia parece resposta vazia', () => {
    // O contrato velho pode não mandar `vizinha_resposta_atual`. É sobre este texto que o
    // aviso diz «será apagada»: um bloco em branco afirmaria que ela é vazia.
    render(<ConfirmacaoLuDialogo conteudo={conteudoDaVizinha({ score: 0.93 })} onResponder={() => {}} />);
    expect(screen.getByRole('dialog').textContent).toContain('O servidor não mandou o texto atual');
    // 🔬 e o par POSITIVO: com texto, o recado não aparece
    cleanup();
    render(
      <ConfirmacaoLuDialogo
        conteudo={conteudoDaVizinha({ score: 0.93, vizinha_resposta_atual: 'tem texto aqui' })}
        onResponder={() => {}}
      />,
    );
    expect(screen.getByRole('dialog').textContent).toContain('tem texto aqui');
    expect(screen.getByRole('dialog').textContent).not.toContain('O servidor não mandou');
  });

  it('a resposta atual vai no bloco próprio (a classe da área rolável)', () => {
    // ⛔ Isto NÃO prova que rola — jsdom não tem layout. Prova que o texto está no
    // elemento que o CSS torna rolável; a outra metade é medida no `page-fiacao.test.ts`.
    const { container } = render(
      <ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={() => {}} />,
    );
    const bloco = container.querySelector('.pdqfb-conf-resp');
    expect(bloco).not.toBeNull();
    expect(bloco?.textContent).toContain('choque térmico');
    // 🔬 controle do seletor: a PERGUNTA não está dentro do bloco da resposta
    expect(bloco?.textContent).not.toContain('murchou');
  });
});

describe('os cliques — e o que acontece enquanto ninguém clica', () => {
  it('«Substituir esta resposta» responde true; «Cancelar» responde false', () => {
    const ditos: boolean[] = [];
    const { unmount } = render(
      <ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={(v) => ditos.push(v)} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Substituir esta resposta' }));
    expect(ditos).toEqual([true]);
    unmount();

    render(
      <ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={(v) => ditos.push(v)} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(ditos).toEqual([true, false]);
  });

  it('Esc cancela — o gesto que todo mundo tem no dedo cai no lado que não grava', () => {
    const ditos: boolean[] = [];
    render(
      <ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={(v) => ditos.push(v)} />,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(ditos).toEqual([false]);
  });

  it('o foco começa no Cancelar, não no botão que apaga', () => {
    render(<ConfirmacaoLuDialogo conteudo={conteudoDaConfirmacao(CAND, 0, 1)} onResponder={() => {}} />);
    expect(document.activeElement?.textContent).toBe('Cancelar');
  });
});

/**
 * A ponte `useConfirmacaoLu` — onde o mutante F9 mora.
 *
 * Bancada mínima: um botão que chama `perguntar` e registra o que a promessa devolver.
 */
function Bancada({ aoResponder }: { aoResponder: (v: boolean) => void }) {
  const { perguntar, dialogo } = useConfirmacaoLu();
  return (
    <>
      <button
        onClick={() => {
          void perguntar(conteudoDaConfirmacao(CAND, 0, 2)).then(aoResponder);
        }}
      >
        abrir
      </button>
      {dialogo}
    </>
  );
}

describe('🔴 a promessa espera o dono — o diálogo não confirma sozinho', () => {
  it('perguntar ABRE o diálogo e NÃO resolve enquanto ninguém clicou', async () => {
    // Este é o teste que mata o mutante F9 (`perguntar` virando `Promise.resolve(true)`).
    // Sem ele, «a confirmação continua funcionando» seria uma frase que ninguém mediu — e
    // um diálogo que responde sozinho é a gravação cega de volta, sem sintoma na tela.
    const respostas: boolean[] = [];
    render(<Bancada aoResponder={(v) => respostas.push(v)} />);

    // antes de pedir, não há diálogo nenhum
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));
    expect(screen.getByRole('dialog').textContent).toContain('murchou');
    expect(screen.getByRole('dialog').textContent).toContain('Opção 1 de 2');

    // 🔴 A ASSERÇÃO CENTRAL: microtasks drenadas, e a promessa segue PENDENTE.
    await act(async () => {});
    expect(respostas).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Substituir esta resposta' }));
    await act(async () => {});
    expect(respostas).toEqual([true]);
    // e a caixa sai da tela depois de respondida
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Cancelar resolve false, e o diálogo fecha', async () => {
    const respostas: boolean[] = [];
    render(<Bancada aoResponder={(v) => respostas.push(v)} />);
    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));
    await act(async () => {});
    expect(respostas).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await act(async () => {});
    expect(respostas).toEqual([false]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('perguntar duas vezes seguidas abre duas vezes — a fila de candidatas depende disso', async () => {
    const respostas: boolean[] = [];
    render(<Bancada aoResponder={(v) => respostas.push(v)} />);

    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await act(async () => {});
    expect(respostas).toEqual([false]);

    fireEvent.click(screen.getByRole('button', { name: 'abrir' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Substituir esta resposta' }));
    await act(async () => {});
    expect(respostas).toEqual([false, true]);
  });
});
