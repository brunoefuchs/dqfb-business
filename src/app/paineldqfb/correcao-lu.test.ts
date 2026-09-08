/**
 * Story 16.15 — o painel para de anunciar sucesso para resposta que não reconhece,
 * e passa a NOMEAR o alvo antes de mandar gravar.
 *
 * Os dois defeitos medidos que estes testes travam:
 *   • qualquer 200 com `modo` desconhecido virava «Correção salva ✅» e o card saía da
 *     fila — a curadoria parecia ter avançado sem nada gravado;
 *   • o ramo `requer_confirmacao` só conhecia o contrato da vizinha. Com a edge nova ele
 *     mostrava «0% igual» e «Pergunta dela: » VAZIA, e o OK reenviava `confirmar: true`
 *     sem `kb_qa_id` — a tela perguntava se podia sobrescrever uma FAQ que ela não sabia
 *     nomear.
 *
 * Mutantes: `correcao-lu.mutantes.mjs`.
 */
import { describe, expect, it } from 'vitest';

import {
  AVISO_NADA_GRAVADO,
  type CandidataFaq,
  candidatasElegiveis,
  escolherCandidata,
  gravou,
  mensagemDoModo,
  ramoDaConfirmacao,
  textoDaConfirmacao,
  textoDaVizinha,
} from './correcao-lu';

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

describe('AC-6.1 · o item só sai da fila quando o servidor NOMEIA a gravação', () => {
  it('modo desconhecido NÃO conta como gravação', () => {
    expect(gravou('salvou-alguma-coisa')).toBe(false);
    expect(gravou('')).toBe(false);
    expect(gravou(undefined)).toBe(false);
    expect(gravou(null)).toBe(false);
  });

  it('🔴 o PREVIEW responde ok:true e não gravou nada — a régua não pode ser o `ok`', () => {
    // O payload do preview é `{ ok: true, requer_confirmacao: true, ... }`, sem `modo`.
    expect(gravou(undefined)).toBe(false);
  });

  it('os quatro modos reais de gravação contam', () => {
    for (const m of ['faq-atualizada', 'vizinha-atualizada', 'faq-nova', 'faq-nova-confiar']) {
      expect(gravou(m), m).toBe(true);
    }
  });

  it('modo desconhecido recebe o aviso de que NADA foi gravado, nunca uma frase de sucesso', () => {
    expect(mensagemDoModo('modo-do-futuro')).toBe(AVISO_NADA_GRAVADO);
    expect(mensagemDoModo(undefined)).toBe(AVISO_NADA_GRAVADO);
    expect(mensagemDoModo('modo-do-futuro')).not.toContain('✅');
  });

  it('cada modo que grava tem a SUA frase, e todas dizem que gravou', () => {
    expect(mensagemDoModo('faq-atualizada')).toContain('✅');
    expect(mensagemDoModo('vizinha-atualizada')).toContain('✅');
    expect(mensagemDoModo('faq-nova')).toContain('✅');
    // a da FAQ escolhida fala em SUBSTITUIR, que é o que de fato acontece
    expect(mensagemDoModo('faq-atualizada').toLowerCase()).toContain('substitu');
  });
});

describe('AC-6.2/AC-8.2 · o painel tolera o contrato NOVO e o VELHO', () => {
  it('contrato NOVO (caminho 1): `modo_previsto: faq-atualizada` → ramo da FAQ', () => {
    expect(ramoDaConfirmacao({ requer_confirmacao: true, modo_previsto: 'faq-atualizada', candidatas: [CAND] }))
      .toBe('faq');
  });

  it('🔴 contrato VELHO (caminho 3, que segue no ar): vizinha_pergunta + score → ramo da vizinha', () => {
    // Este é o teste que sustenta a ordem de deploy: o painel novo sobe ANTES da edge, e
    // durante a janela ele conversa com a edge VELHA, que só conhece este formato.
    expect(ramoDaConfirmacao({ requer_confirmacao: true, vizinha_pergunta: 'P', score: 0.93 }))
      .toBe('vizinha');
    expect(ramoDaConfirmacao({ requer_confirmacao: true, modo_previsto: 'vizinha-atualizada' }))
      .toBe('vizinha');
  });

  it('🔴 confirmação que não é nem uma nem outra NÃO vira confirmação cega', () => {
    expect(ramoDaConfirmacao({ requer_confirmacao: true })).toBe('nenhum');
    expect(ramoDaConfirmacao({ requer_confirmacao: true, modo_previsto: 'coisa-nova' })).toBe('nenhum');
  });

  it('payload novo sem `modo_previsto` ainda cai no ramo certo pela presença de `candidatas`', () => {
    expect(ramoDaConfirmacao({ requer_confirmacao: true, candidatas: [] })).toBe('faq');
  });

  it('o texto da vizinha continua com o «% igual» — o caminho 3 não mudou', () => {
    const t = textoDaVizinha({ vizinha_pergunta: 'P', vizinha_resposta_atual: 'R', score: 0.93 });
    expect(t).toContain('93% igual');
    expect(t).toContain('P');
  });
});

describe('AC-2 · o dono vê a PERGUNTA e a RESPOSTA ATUAL, e não vê score', () => {
  it('o texto traz a pergunta da FAQ-alvo e a resposta que será apagada', () => {
    const t = textoDaConfirmacao(CAND, 0, 1);
    expect(t).toContain('murchou');
    expect(t).toContain('choque térmico');
  });

  it('🔴 o texto diz SUBSTITUIR e diz que a PERGUNTA permanece', () => {
    // A pergunta e o embedding não mudam — é por isso que a FAQ segue sendo recuperada
    // pela pergunta ANTIGA, e é a coisa que ninguém percebia antes de gravar.
    const t = textoDaConfirmacao(CAND, 0, 1);
    expect(t).toContain('SUBSTITUIR');
    expect(t).toContain('continua a mesma');
    expect(t).toContain('será apagada');
  });

  it('🔴 o texto NÃO traz porcentagem de casamento', () => {
    // Em 13 dos 46 cards medidos o «match %» é de outra busca. Um número que pode não ser
    // do alvo tranquiliza sem informar — e foi o selo verde que anestesiou em 02/07.
    const t = textoDaConfirmacao(CAND, 0, 1);
    expect(t).not.toContain('%');
    expect(t).not.toContain('igual)');
  });

  it('com 2+ candidatas o texto numera a opção e avisa que Cancelar mostra a próxima', () => {
    const t0 = textoDaConfirmacao(CAND, 0, 2);
    expect(t0).toContain('Opção 1 de 2');
    expect(t0).toContain('ver a próxima');
    const t1 = textoDaConfirmacao(OUTRA, 1, 2);
    expect(t1).toContain('Opção 2 de 2');
    expect(t1).toContain('não mexe em nada');
  });
});

describe('AC-1.3/AC-3 · a escolha do alvo', () => {
  it('só as APROVADAS são oferecidas — as outras a edge recusaria', () => {
    const lista = [{ ...CAND, curadoria_status: 'pendente' }, OUTRA];
    expect(candidatasElegiveis(lista).map((c) => c.id)).toEqual([OUTRA.id]);
    expect(candidatasElegiveis(undefined)).toEqual([]);
  });

  it('🔴 o que foi MOSTRADO é medido, não só o que foi escolhido', () => {
    // Um dublê que devolve `true` cego provaria a escolha e não provaria a tela.
    const vistos: string[] = [];
    const alvo = escolherCandidata([CAND, OUTRA], (t) => {
      vistos.push(t);
      return true;
    });
    expect(alvo?.id).toBe(CAND.id);
    expect(vistos).toHaveLength(1);
    expect(vistos[0]).toContain('murchou');
    expect(vistos[0]).toContain('choque térmico');
  });

  it('recusar a primeira mostra a segunda, e é ela que volta', () => {
    const vistos: string[] = [];
    const alvo = escolherCandidata([CAND, OUTRA], (t) => {
      vistos.push(t);
      return vistos.length === 2;
    });
    expect(alvo?.id).toBe(OUTRA.id);
    expect(vistos).toHaveLength(2);
    expect(vistos[1]).toContain('castanhas');
  });

  it('🔴 recusar TODAS devolve null — e null é o que impede o POST de sair', () => {
    expect(escolherCandidata([CAND, OUTRA], () => false)).toBeNull();
    expect(escolherCandidata([], () => true)).toBeNull();
  });
});
