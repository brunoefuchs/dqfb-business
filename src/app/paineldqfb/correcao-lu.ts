/**
 * Story 16.15 — o que o painel faz com a resposta do `lu_corrigir`.
 *
 * A lógica mora aqui, fora do `page.tsx`, pelo motivo de sempre nesta pasta: o `page.tsx` é
 * um client component grande demais para renderizar em teste, e regra que vive lá dentro
 * não tem como ser exercitada nem mutada. O guard de FIAÇÃO (`page-fiacao.test.ts`) trava a
 * outra ponta: que a tela pergunta a este módulo em vez de recalcular inline.
 *
 * Dois defeitos medidos que este módulo existe para fechar:
 *
 * 1. **«Correção salva. ✅» otimista** — qualquer JSON 200 com `modo` desconhecido virava
 *    sucesso na tela, e o item saía da fila logo em seguida. Quem cura em lote lia
 *    «salva», via o card sumir e seguia adiante: a curadoria parecia ter avançado sem que
 *    nada tivesse sido gravado.
 * 2. **Dois contratos convivem de propósito** — o caminho da FAQ que respondeu (16.15)
 *    manda `modo_previsto: 'faq-atualizada'` + `candidatas`; o caminho da vizinha ≥0,90
 *    segue com `vizinha_pergunta`/`vizinha_resposta_atual`/`score`, inalterado. Este painel
 *    sobe ANTES da edge nova (a ordem está travada no AC-8), então ele tem de atender o
 *    contrato VELHO e o NOVO ao mesmo tempo.
 */

export interface CandidataFaq {
  id: string;
  pergunta: string;
  resposta_atual: string;
  curadoria_status: string;
}

export interface RespostaCorrigirLu {
  ok?: boolean;
  requer_confirmacao?: boolean;
  modo?: string;
  modo_previsto?: string;
  candidatas?: CandidataFaq[];
  vizinha_pergunta?: string;
  vizinha_resposta_atual?: string | null;
  score?: number;
  error?: string;
}

/** Os modos em que o servidor AFIRMA ter gravado. Nada fora desta lista é sucesso. */
const MODOS_QUE_GRAVAM = ['faq-atualizada', 'vizinha-atualizada', 'faq-nova', 'faq-nova-confiar'];

export const AVISO_NADA_GRAVADO =
  'Nada foi gravado. O servidor respondeu de um jeito que este painel não reconhece — ' +
  'atualize a página e tente de novo. O card continua na fila de propósito.';

/**
 * O item só pode sair da fila quando o servidor NOMEIA a gravação.
 *
 * 🔴 A régua é lista fechada, não «veio `ok: true`»: o preview também responde `ok: true`,
 * e é justamente ele que não gravou nada.
 */
export function gravou(modo: string | undefined | null): boolean {
  return typeof modo === 'string' && MODOS_QUE_GRAVAM.includes(modo);
}

/** A frase de sucesso — uma por modo, nenhuma genérica. */
export function mensagemDoModo(modo: string | undefined | null): string {
  if (modo === 'faq-atualizada') {
    return 'Substituí a resposta que você escolheu — já vale na próxima pergunta. ✅';
  }
  if (modo === 'vizinha-atualizada') {
    return 'Atualizei a resposta que já existia — a Lu vai responder com o seu texto. ✅';
  }
  if (modo === 'faq-nova' || modo === 'faq-nova-confiar') {
    return 'Criei uma resposta nova no acervo com a sua correção — já pesquisável. ✅';
  }
  return AVISO_NADA_GRAVADO;
}

/**
 * Qual dos dois contratos de confirmação chegou.
 *
 * `modo_previsto` é o discriminador; `candidatas` é a rede para um payload novo sem ele.
 * Um `requer_confirmacao` que não é nem um nem outro NÃO pode virar confirmação às cegas.
 */
export function ramoDaConfirmacao(res: RespostaCorrigirLu): 'faq' | 'vizinha' | 'nenhum' {
  if (res.modo_previsto === 'faq-atualizada' || Array.isArray(res.candidatas)) return 'faq';
  if (res.modo_previsto === 'vizinha-atualizada' || typeof res.vizinha_pergunta === 'string') {
    return 'vizinha';
  }
  return 'nenhum';
}

/** Só as candidatas que a edge aceita como alvo — oferecer as outras seria oferecer recusa. */
export function candidatasElegiveis(candidatas: CandidataFaq[] | undefined): CandidataFaq[] {
  return (candidatas ?? []).filter((c) => c?.id && c.curadoria_status === 'aprovado');
}

/**
 * O texto que o dono lê ANTES de a resposta ser trocada.
 *
 * O que ele precisa ver, e não via: a PERGUNTA da FAQ-alvo (é por ela que a Lu continuará
 * encontrando esta resposta — a pergunta e o embedding não mudam) e a RESPOSTA ATUAL, que
 * será apagada. Não há score aqui de propósito: em 13 dos 46 cards medidos o «match %» do
 * card é de outra busca, e um número que pode não ser do alvo tranquiliza sem informar.
 */
export function textoDaConfirmacao(c: CandidataFaq, indice: number, total: number): string {
  const cabeca = total > 1 ? 'Opção ' + (indice + 1) + ' de ' + total + '\n\n' : '';
  const rodape = indice + 1 < total ? 'Cancelar = ver a próxima' : 'Cancelar = não mexe em nada';
  return (
    'Sua correção vai SUBSTITUIR a resposta de uma pergunta que já está no acervo.\n\n' +
    cabeca +
    'PERGUNTA dela (continua a mesma — é por ela que a Lu vai achar o seu texto):\n' +
    c.pergunta +
    '\n\nRESPOSTA ATUAL (será apagada e trocada pelo seu texto):\n' +
    c.resposta_atual +
    '\n\nSubstituir a resposta desta? (' + rodape + ')'
  );
}

/** O texto do caminho da vizinha ≥0,90 — inalterado desde antes da 16.15. */
export function textoDaVizinha(res: RespostaCorrigirLu): string {
  return (
    'Já existe uma resposta MUITO parecida no acervo (' +
    Math.round((res.score ?? 0) * 100) +
    '% igual):\n\nPergunta dela: ' +
    (res.vizinha_pergunta ?? '') +
    '\n\nResposta atual dela: ' +
    (res.vizinha_resposta_atual ?? '') +
    '\n\nSubstituir o texto dessa resposta pelo seu? (Cancelar = não mexe em nada)'
  );
}

/**
 * Percorre as candidatas mostrando uma por vez; a primeira que o dono aceitar é o alvo.
 *
 * `perguntar` é injetado (o `window.confirm`) para o teste poder medir O QUE foi mostrado —
 * um dublê que só devolve `true` provaria a escolha e não provaria a tela.
 */
export function escolherCandidata(
  elegiveis: CandidataFaq[],
  perguntar: (texto: string) => boolean,
): CandidataFaq | null {
  for (let i = 0; i < elegiveis.length; i++) {
    const c = elegiveis[i];
    if (!c) continue;
    if (perguntar(textoDaConfirmacao(c, i, elegiveis.length))) return c;
  }
  return null;
}
