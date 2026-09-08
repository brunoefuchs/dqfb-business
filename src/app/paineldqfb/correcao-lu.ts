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
 * ═══════════════════════════════════════════════════════════════════════════════
 * O CONTEÚDO do diálogo que o dono lê ANTES de a resposta ser trocada.
 *
 * 🔴 Por que isto é um OBJETO e não mais uma string.
 *
 * Até 08/09/2026 estas funções devolviam um texto único com `\n`, porque quem mostrava
 * era o `window.confirm` — a caixa nativa do navegador, que só sabe receber string. O dono
 * usou e reprovou, olhando a tela: com resposta longa a caixa **corta o texto**, não rola
 * direito, e os botões dizem «OK / Cancelar» — nomes que não dizem que ali se APAGA uma
 * resposta do acervo.
 *
 * Quem mostra agora é `confirmacao-lu-dialogo.tsx`, na própria página. Para a resposta
 * atual caber numa área ROLÁVEL e a pergunta ficar em destaque, o diálogo precisa das
 * partes separadas — um blob com `\n` só saberia virar um bloco de texto corrido, que é
 * exatamente o que se está consertando.
 *
 * ⛔ O que NÃO mudou, de propósito: as FRASES. Cada uma foi medida contra um defeito real
 *    (ver os campos abaixo), e a troca é de embalagem, não de conteúdo.
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export interface ConteudoConfirmacao {
  /** A advertência de que isto SUBSTITUI algo que já está no acervo. */
  aviso: string;
  /** «Opção 1 de 2» quando há mais de uma candidata; `null` quando só há uma. */
  contador: string | null;
  perguntaRotulo: string;
  /** A pergunta da FAQ-alvo — o dado que nomeia o que vai ser sobrescrito. */
  pergunta: string;
  respostaRotulo: string;
  /** O texto que será apagado. Pode vir vazio no contrato velho — o diálogo diz isso. */
  respostaAtual: string;
  /** O que acontece se cancelar. */
  rodape: string;
}

/**
 * Os dois rótulos, escritos UMA vez: os dois caminhos mostram a mesma coisa.
 *
 * 🔴 «continua a mesma» e «será apagada» são as duas frases que fazem o dono entender o
 * risco — a pergunta e o embedding NÃO mudam, então a Lu segue achando esta resposta pela
 * pergunta antiga, e o texto que estava lá some. Era isso que ninguém via antes de gravar.
 */
export const ROTULO_PERGUNTA =
  'PERGUNTA dela (continua a mesma — é por ela que a Lu vai achar o seu texto)';
export const ROTULO_RESPOSTA = 'RESPOSTA ATUAL (será apagada e trocada pelo seu texto)';

/**
 * O conteúdo do diálogo da FAQ que respondeu (caminho 1).
 *
 * Não há score aqui de propósito: em 13 dos 46 cards medidos o «match %» do card é de
 * outra busca, e um número que pode não ser do alvo tranquiliza sem informar.
 */
export function conteudoDaConfirmacao(
  c: CandidataFaq,
  indice: number,
  total: number,
): ConteudoConfirmacao {
  return {
    aviso: 'Sua correção vai SUBSTITUIR a resposta de uma pergunta que já está no acervo.',
    contador: total > 1 ? 'Opção ' + (indice + 1) + ' de ' + total : null,
    perguntaRotulo: ROTULO_PERGUNTA,
    pergunta: c.pergunta,
    respostaRotulo: ROTULO_RESPOSTA,
    respostaAtual: c.resposta_atual,
    rodape: indice + 1 < total ? 'Cancelar = ver a próxima' : 'Cancelar = não mexe em nada',
  };
}

/** O conteúdo do caminho da vizinha ≥0,90 — o «% igual» é dele, e só dele. */
export function conteudoDaVizinha(res: RespostaCorrigirLu): ConteudoConfirmacao {
  return {
    aviso:
      'Já existe uma resposta MUITO parecida no acervo (' +
      Math.round((res.score ?? 0) * 100) +
      '% igual). Sua correção vai SUBSTITUIR o texto dela.',
    contador: null,
    perguntaRotulo: ROTULO_PERGUNTA,
    pergunta: res.vizinha_pergunta ?? '',
    respostaRotulo: ROTULO_RESPOSTA,
    respostaAtual: res.vizinha_resposta_atual ?? '',
    rodape: 'Cancelar = não mexe em nada',
  };
}

/**
 * Percorre as candidatas mostrando uma por vez; a primeira que o dono aceitar é o alvo.
 *
 * `perguntar` é injetado (o diálogo da tela) para o teste poder medir O QUE foi mostrado —
 * um dublê que só devolve `true` provaria a escolha e não provaria a tela.
 *
 * 🔴 É `Promise` porque a confirmação agora é um diálogo na página, e não mais o
 * `window.confirm` (que travava a aba). O tipo é a guarda barata dessa troca: quem tentar
 * injetar o `window.confirm` de volta não compila — a assinatura dele é `(string) =>
 * boolean`, e não `(ConteudoConfirmacao) => Promise<boolean>`.
 */
export async function escolherCandidata(
  elegiveis: CandidataFaq[],
  perguntar: (conteudo: ConteudoConfirmacao) => Promise<boolean>,
): Promise<CandidataFaq | null> {
  for (let i = 0; i < elegiveis.length; i++) {
    const c = elegiveis[i];
    if (!c) continue;
    if (await perguntar(conteudoDaConfirmacao(c, i, elegiveis.length))) return c;
  }
  return null;
}
