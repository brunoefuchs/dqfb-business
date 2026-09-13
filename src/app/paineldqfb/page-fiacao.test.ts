/**
 * Guard de FIAÇÃO: a tela usa os módulos testados, ou os testes são teatro.
 *
 * 🔴 Por que um teste que lê o `page.tsx` como TEXTO:
 *
 * O defeito que ele trava já aconteceu três vezes neste projeto (2.19, 2.21 e a primeira
 * versão da 12.B4): o teste exercita um módulo, a tela calcula a mesma coisa inline, e os
 * dois ficam verdes sem nunca se falarem. Mutar o módulo não quebra nada — logo o módulo
 * não é o que está no ar.
 *
 * Renderizar o `page.tsx` de verdade seria melhor e não é viável: é um client component de
 * ~2700 linhas que faz fetch na montagem. Enquanto isso, verificar que a CHAMADA existe no
 * fonte custa milissegundos e mata exatamente o mutante "voltou a calcular inline".
 *
 * ⛔ Isto NÃO cobre o JSX. Não afirma que o texto aparece bonito na tela — afirma que a
 * tela pergunta ao módulo. O resto continua declarado como não coberto.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Caminho a partir da raiz do projeto: no ambiente `jsdom` o `import.meta.url` não é
// `file:` e `readFileSync(new URL(...))` recusa. O vitest roda com a cwd na raiz.
const PAGE = readFileSync(resolve(process.cwd(), 'src/app/paineldqfb/page.tsx'), 'utf8');

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⛔ FRONTEIRA DECLARADA — A GUARDA DE TEXTO SOBRE O `page.tsx` PARA AQUI.
 *
 * Esta função caiu QUATRO vezes nesta story, e cada queda foi mais barroca que a anterior:
 * F-02 (defeito no JSX, frases num comentário) · F-11 (prop removida, decoy no comentário)
 * · F-12 (a ordem entre limpar e ancorar) · F-13 (alias no import + `erro={undefined}` +
 * decoy em string JSX, três passos combinados).
 *
 * 🔴 **Nenhuma heurística de texto a mais entra aqui.** Cada rodada mostrou que uma leitura
 * de fonte é derrotável por alguém disposto a compor passos, e correr atrás disso vira uma
 * corrida sem linha de chegada — com o custo de uma guarda cada vez mais difícil de
 * entender, que é o oposto do que uma guarda serve.
 *
 * **O que esta função afirma, e é tudo o que ela afirma:** que a aba Contas monta um
 * elemento `<UsoEsparsoCard`, começando uma linha de JSX, com as duas props escritas.
 *
 * **De onde vem a garantia daqui em diante:**
 *   1. o **teste de DOM** do card (`uso-esparso-card.test.tsx`), que RENDERIZA e afirma
 *      sobre o que aparece na tela — imune a decoy, porque comentário e string não viram DOM;
 *   2. o **`tsc`**, para o eixo da OMISSÃO de prop (`TS2741`) — mas não para o do VALOR,
 *      porque `erro={undefined}` é parte do tipo;
 *   3. a **revisão humana** do diff, para o resto — renomear o import e mover a montagem
 *      para outro lugar é uma mudança VISÍVEL, e é onde ela deve ser pega.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * 🔴 Recorta SÓ o bloco do card de uso esparso, entre âncoras — nunca o arquivo inteiro.
 *
 * A lição de F-2.66-02: `expect(PAGE).toMatch(…)` prova que o texto existe EM ALGUM LUGAR
 * do arquivo, não que ele está no trecho que vai à tela. Qualquer segunda ocorrência
 * (comentário, bloco comentado, card irmão) satisfaz a asserção.
 *
 * **Como o recorte funciona HOJE**, em três passos, e a ORDEM entre eles é parte da regra:
 *   1. **limpar ANTES de ancorar** — `semComentarios(PAGE)` roda sobre o arquivo INTEIRO,
 *      e só então se procura a âncora. O inverso era o F-2.66-12: um comentário acima da
 *      montagem que citasse o elemento retargetava a fatia;
 *   2. **a âncora inicial exige COMEÇO DE LINHA DE JSX** (`/^[ \t]*<UsoEsparsoCard\b/m`),
 *      não uma ocorrência qualquer do nome. É o discriminador de FORMA do F-2.66-13: uma
 *      montagem tem só indentação antes dela; um decoy dentro de string vem precedido de
 *      `{'` ou `{"`. A âncora final é o `/>` que fecha o elemento;
 *   3. **a contagem e o recorte usam a MESMA régua** — a unicidade é medida com a mesma
 *      regex da busca, senão as duas mediriam coisas diferentes e a fatia poderia ser a
 *      errada em silêncio.
 *
 * Se qualquer âncora deixar de casar, ou se houver mais de uma montagem, a função LEVANTA
 * em vez de devolver string vazia — fatia vazia passaria verde em toda asserção negativa.
 *
 * ⚠️ **Este parágrafo já esteve VENCIDO uma vez**, e o achado é instrutivo: ele descrevia as
 * âncoras anteriores ao F-2.66-12 (o comentário do card, a linha seguinte ao componente)
 * enquanto o código já usava outras — texto desatualizado **dentro da declaração de
 * fronteira**, que é justamente o lugar feito para ser lido ANTES de alguém mexer. Quem
 * mudar as âncoras muda este bloco no mesmo commit.
 */
function fatiaDoCard(): string {
  // 🔴 LIMPAR PRIMEIRO, ANCORAR DEPOIS — e a ORDEM É O CONSERTO (F-2.66-12).
  //
  // As duas operações já existiam desde o F-2.66-11; o que estava errado era a sequência.
  // A versão anterior procurava `<UsoEsparsoCard` no arquivo CRU e só limpava comentários
  // DEPOIS do recorte. A `@qa` explorou a fresta: um comentário ACIMA do elemento que
  // CITE o elemento **retargeta a fatia** — o `indexOf` para no comentário, o recorte
  // começa ali, e a limpeza posterior devolve um trecho que não é a montagem real. Com
  // `erro={undefined}` na tela e o decoy no comentário, a guarda ficava verde E o `tsc`
  // também (prop obrigatória cobre OMISSÃO, não VALOR).
  //
  // Limpando o arquivo inteiro antes, o comentário deixa de existir para o `indexOf`, e a
  // âncora só pode parar na montagem de verdade. É a terceira vez que uma guarda de texto
  // sobre o `page.tsx` cai nesta story, e a lição já não é sobre regex: o texto tem de ser
  // NORMALIZADO antes de qualquer busca, não depois.
  const limpo = semComentarios(PAGE);

  // 🔴 A ÂNCORA TEM DE COMEÇAR UMA LINHA DE JSX (F-2.66-13) — `^[ \t]*<UsoEsparsoCard`.
  //
  // A `@qa` montou um caminho de TRÊS passos combinados que passava por tudo: (1) `import
  // { UsoEsparsoCard as Card }`, de modo que a montagem real virou `<Card …>` e o nome
  // sumiu dela; (2) `erro={undefined}` na tela, que o `tsc` aceita porque é parte do tipo;
  // (3) o texto do elemento dentro de uma STRING JSX, que passou a ser a ÚNICA ocorrência
  // de `<UsoEsparsoCard` — satisfazendo a unicidade E fornecendo a fatia inteira.
  // ⚠️ Cada passo sozinho era pego; só os três juntos abriam a porta.
  //
  // O discriminador é barato e é de FORMA, não de conteúdo: uma montagem JSX começa a
  // linha (só indentação antes dela); um decoy dentro de string vem precedido de `{'` ou
  // `{"`. Uma âncora, não uma heurística nova.
  const RE_MONTAGEM = /^[ \t]*<UsoEsparsoCard\b/gm;

  // 🔬 E a âncora tem de ser ÚNICA — pela MESMA régua da busca, senão a contagem e o
  // recorte mediriam coisas diferentes. Duas montagens fariam a fatia ser a errada em
  // silêncio: é "substituição que casa noutro lugar", do lado da leitura.
  const ocorrencias = limpo.match(RE_MONTAGEM)?.length ?? 0;
  if (ocorrencias !== 1) {
    throw new Error(
      `esperava UMA montagem de <UsoEsparsoCard começando linha no page.tsx limpo, achei ` +
        `${ocorrencias} — a fatia seria a errada sem ninguém notar`,
    );
  }

  const casou = /^[ \t]*(<UsoEsparsoCard\b)/m.exec(limpo);
  if (!casou) throw new Error('âncora inicial do card de uso esparso não casou no page.tsx');
  const i = casou.index + casou[0].indexOf('<');
  const j = limpo.indexOf('/>', i);
  if (j < 0) throw new Error('âncora final do card de uso esparso não casou no page.tsx');
  return limpo.slice(i, j + 2);
}

/**
 * 🔴 Tira comentários antes de asserir — a segunda metade do conserto de F-2.66-11.
 *
 * Mover a âncora sozinha não bastaria: dentro da própria tag cabe comentário de bloco
 * (`<UsoEsparsoCard /* erro={…} *​/ semanas={…} />`), e um decoy ali satisfaria a guarda
 * do mesmo jeito. Guarda de texto só é honesta sobre o que a tela EXECUTA, e comentário
 * não é executado.
 *
 * ⚠️ Isto é a defesa BARATA. A que de fato fecha o achado é estrutural e mora noutro
 * gate: a prop `erro` do `UsoEsparsoCard` deixou de ser opcional, então removê-la da
 * montagem **reprova no `tsc`** — e não há comentário que salve um compilador vermelho.
 * As duas juntas porque falham em gates diferentes (`npm test` e `npm run typecheck`).
 */
function semComentarios(t: string): string {
  return t
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ') // {/* comentário JSX */}
    .replace(/\/\*[\s\S]*?\*\//g, ' ') //      /* comentário de bloco */
    .replace(/^\s*\/\/.*$/gm, ' '); //            // comentário de linha
}

describe('a tela chama os módulos, não uma cópia', () => {
  it('o card de aparelhos usa `estadoDosAparelhos` e o campo `semDado`', () => {
    expect(PAGE).toContain('estadoDosAparelhos(d.aparelhos_resumo)');
    expect(PAGE).toContain('aparelhos.semDado');
  });

  it('🔴 as duas mensagens de "sem linha" são DIFERENTES', () => {
    // "não apurado" e "apurado, ninguém bate" não podem sair com a mesma frase — era
    // esse colapso que fazia o card afirmar sobre número que ninguém olhou.
    expect(PAGE).toContain('ainda não medido');
    expect(PAGE).toContain('nenhuma conta com mais de um aparelho registrado');
  });

  it('(2.27/T10) o card do registro legal usa `estadoDoRegistroLegal`, não uma cópia', () => {
    expect(PAGE).toContain("estadoDoRegistroLegal(d.registro_legal)");
    // e a lista renderizada vem do módulo — não de `d.registro_legal` direto, que é o
    // caminho pelo qual a régua voltaria a ser recalculada aqui dentro
    expect(PAGE).toMatch(/regLegal\.linhas\.map\(/);
  });

  it('🔴 (2.27/T10) o card distingue os TRÊS estados de um sinal', () => {
    // aceso · apagado · SEM RESPOSTA. Se `l.aceso === null` sumir daqui, um sinal que
    // não respondeu volta a sair como "ok" — o zero inventado com outra roupa.
    expect(PAGE).toMatch(/l\.aceso === true[\s\S]{0,200}l\.aceso === null/);
    expect(PAGE).toContain('sem resposta');
  });

  it('🔴 (2.27/T10) o card NUNCA escreve "tudo certo" sem medição', () => {
    // O ramo sem medição só pode dizer "ainda não medido" ou nomear a falha de leitura.
    expect(PAGE).toContain('registro_legal_erro');
    expect(PAGE).not.toMatch(/registro legal[\s\S]{0,600}tudo certo/i);
  });

  it('o rótulo do sinal vem de `rotuloSinal` E é de fato renderizado', () => {
    // 🔴 Não basta a chamada existir em algum lugar do arquivo: o primeiro mutante
    // ("{false ? (" no lugar da condição) sobreviveu porque a chamada continuava escrita
    // dentro do ramo morto. A regex exige a condição E o valor impresso logo abaixo.
    expect(PAGE).toMatch(/rotuloSinalAparelho\(l\)\s*\?[\s\S]{0,300}\{rotuloSinalAparelho\(l\)\}/);
  });

  it('a legenda do "Olhar" e AS DUAS ressalvas estão na tela', () => {
    expect(PAGE).toContain('LEGENDA_OLHAR');
    expect(PAGE).toContain('RESSALVAS_APARELHOS.map');
  });

  /**
   * 🔴 (2.66) A METADE QUE ESTA GUARDA PODE PROVAR — e a que ela NÃO pode.
   *
   * A `@qa` derrubou a versão anterior destes testes (F-2.66-02): eles casavam regex sobre
   * o ARQUIVO INTEIRO, então ela pôs o defeito no JSX e as frases procuradas num
   * COMENTÁRIO — 15/15 verdes com a tela dizendo o oposto do banco.
   *
   * O conserto tem duas partes, e esta é a segunda:
   *   1. o JSX saiu para `uso-esparso-card.tsx` e é RENDERIZADO em
   *      `uso-esparso-card.test.tsx`, onde as asserções são sobre o DOM (comentário não
   *      entra no DOM);
   *   2. aqui fica só o que o render NÃO alcança: que a TELA usa aquele card, com as duas
   *      props certas. Amarrado ao TRECHO recortado por âncoras, nunca ao arquivo todo.
   */
  it('(2.66/AC7) a aba Contas monta o `UsoEsparsoCard`, com as DUAS props', () => {
    const trecho = fatiaDoCard();
    expect(trecho).toMatch(/<UsoEsparsoCard\b/);
    expect(trecho).toMatch(/semanas=\{d\.medicao_uso_esparso\}/);
    // ⛔ A prop de ERRO é obrigatória: sem ela, "nunca medido" e "a leitura quebrou"
    // voltam a sair com a mesma frase, que é o colapso que o card existe para desfazer.
    expect(trecho).toMatch(/erro=\{d\.medicao_uso_esparso_erro\}/);
  });

  it('🔴 (2.66) o card NÃO volta a ser calculado inline nesta tela', () => {
    // O mutante P7: a tela recalcula o estado por dentro e o módulo deixa de ser o que
    // está no ar. Se `estadoDoUsoEsparso` reaparecer no `page.tsx`, é isso que aconteceu.
    expect(PAGE).not.toMatch(/estadoDoUsoEsparso\s*\(/);
    expect(PAGE).not.toMatch(/rotuloDaSemana\s*\(/);
    // 🔬 CONTROLE POSITIVO do instrumento: as negativas acima são satisfeitas
    // trivialmente por um arquivo vazio ou por um caminho errado. Um irmão que SABIDAMENTE
    // calcula inline tem de ser encontrado.
    expect(PAGE).toMatch(/estadoDosAparelhos\s*\(/);
  });

  it('🔴 (2.66) a fatia do card NÃO é vazia — o recorte precisa de controle', () => {
    // Fatia vazia satisfaz `not.toMatch` trivialmente, e as asserções acima passariam a
    // medir nada. É o mesmo defeito de afirmar ausência sem controle positivo.
    const trecho = fatiaDoCard();
    expect(trecho.length).toBeGreaterThan(60);
    expect(trecho).toContain('UsoEsparsoCard');
  });

  it('🔴 (2.66/F-12) um comentário ACIMA que cite o elemento não retargeta a fatia', () => {
    // A fresta que a `@qa` explorou: com a busca no arquivo CRU, um comentário que cite
    // `<UsoEsparsoCard` faz o `indexOf` parar NELE, e a fatia deixa de ser a montagem.
    // Aqui a asserção é sobre a ORDEM das duas operações, medida no comportamento.
    const trecho = fatiaDoCard();
    // a fatia real começa na montagem e é curta; se tivesse começado num comentário, ela
    // carregaria o texto do comentário junto
    expect(trecho.startsWith('<UsoEsparsoCard')).toBe(true);
    expect(trecho.endsWith('/>')).toBe(true);
    // e não sobra comentário nenhum dentro dela
    expect(trecho).not.toContain('/*');
    expect(trecho).not.toContain('//');
  });

  it('🔴 (2.66/F-13) a âncora é a montagem que COMEÇA linha, não texto dentro de string', () => {
    // O caminho de três passos da `@qa`: com `import { UsoEsparsoCard as Card }`, a
    // montagem real perde o nome, e um decoy em string JSX vira a única ocorrência —
    // satisfazendo a unicidade E fornecendo a fatia. O discriminador é de FORMA: montagem
    // começa linha (só indentação antes); decoy em string vem precedido de `{'`.
    const re = /^[ \t]*<UsoEsparsoCard\b/gm;
    expect("      <UsoEsparsoCard semanas={x} />".match(re)?.length ?? 0).toBe(1);
    // 🔬 e o par NEGATIVO, que é o ataque: dentro de string, a mesma busca não casa
    re.lastIndex = 0;
    expect("      {'<UsoEsparsoCard erro={d.medicao_uso_esparso_erro} />'}".match(re)).toBeNull();
    re.lastIndex = 0;
    expect('      {"<UsoEsparsoCard erro={d.x} />"}'.match(re)).toBeNull();
  });

  it('🔬 (2.66/F-11) o limpador de comentários FUNCIONA — controle do instrumento', () => {
    // Sem este par, «o decoy não passa» seria satisfeito por um limpador que apaga tudo
    // (fatia vazia) ou por um que não apaga nada (e aí o decoy volta a passar). Os dois
    // lados são exercitados com texto conhecido.
    expect(semComentarios('a {/* erro={d.x} */} b')).not.toContain('erro={d.x}');
    expect(semComentarios('a /* erro={d.x} */ b')).not.toContain('erro={d.x}');
    expect(semComentarios('  // erro={d.x}\nreal')).not.toContain('erro={d.x}');
    // 🔴 e o lado POSITIVO: o que NÃO é comentário tem de sobreviver intacto
    expect(semComentarios('<X erro={d.y} />')).toContain('erro={d.y}');
    expect(semComentarios('a {/* c */} b')).toContain('b');
  });

  it('a data do card da cota passa por `fmtDataBr`', () => {
    expect(PAGE).toContain('fmtDataBr(mq.periodo_fim)');
  });

  it('🔴 "Medido em" lê `cota.medidoEmMs`, nunca o campo cru', () => {
    // Com `mq.medido_em` a condição passa mesmo com data corrompida e a tela imprime
    // `Invalid Date`. O estado validado é o único que pode governar essa linha.
    expect(PAGE).toContain('cota.medidoEmMs != null');
    expect(PAGE).not.toContain('new Date(mq.medido_em)');
  });

  // ─── Story 16.15 — a correção da Lu ────────────────────────────────────────────
  it('🔴 (16.15) o item só sai da fila DEPOIS do `gravou(...)` — não no caminho comum', () => {
    // O defeito de origem: o `setLu(... filter ...)` rodava depois do if/else, então
    // qualquer 200 com `modo` desconhecido tirava o card da fila anunciando «salva ✅».
    expect(PAGE).toMatch(/if \(!gravou\(final\?\.modo\)\)[\s\S]{0,220}setLu\(\(d\) =>/);
    expect(PAGE).not.toContain("window.alert('Correção salva. ✅')");
  });

  it('🔴 (16.15) a confirmação DISCRIMINA os dois contratos, e o desconhecido não confirma', () => {
    // Sem o `ramoDaConfirmacao`, o painel novo mandaria `confirmar: true` para qualquer
    // pedido de confirmação — inclusive um que ele não sabe nomear na tela.
    expect(PAGE).toContain('ramoDaConfirmacao(res)');
    expect(PAGE).toMatch(/ramo === 'faq'[\s\S]{0,600}ramo === 'vizinha'/);
    expect(PAGE).toMatch(/else \{[\s\S]{0,160}AVISO_NADA_GRAVADO[\s\S]{0,80}return false;/);
  });

  it('🔴 (16.15) o reenvio do caminho 1 leva o `kb_qa_id` escolhido', () => {
    // É o `kb_qa_id` que a edge exige SEMPRE (AC-1.3). Sem ele o POST é recusado — e a
    // tela precisa mandá-lo, não só ter a lista na mão.
    expect(PAGE).toContain('extra = { confirmar: true, kb_qa_id: alvo.id }');
    expect(PAGE).toContain('escolherCandidata(candidatasElegiveis(res.candidatas)');
    // e o conteúdo mostrado é o do módulo, não um texto recopiado aqui dentro
    expect(PAGE).not.toContain("'% igual). Sua correção vai SUBSTITUIR");
  });

  /**
   * ─── 08/09/2026 · a confirmação virou um diálogo NA PÁGINA ─────────────────────
   *
   * O dono reprovou o `window.confirm` olhando a tela: com resposta longa a caixa nativa
   * corta o texto e os botões dizem «OK». Trocar quem MOSTRA é exatamente onde se perde a
   * proteção sem perceber — basta o novo confirmar sozinho e a gravação cega volta calada.
   *
   * O que se prova AQUI: que a tela injeta o diálogo e o MONTA. O que ele mostra e que ele
   * não responde sozinho é medido no DOM, em `confirmacao-lu-dialogo.test.tsx`.
   */
  it('🔴 (16.15/visual) quem responde ao módulo é o DIÁLOGO da tela, não um `true` embutido', () => {
    expect(PAGE).toContain('useConfirmacaoLu()');
    expect(PAGE).toContain(
      'escolherCandidata(candidatasElegiveis(res.candidatas), perguntarConfirmacaoLu)',
    );
    expect(PAGE).toContain('await perguntarConfirmacaoLu(conteudoDaVizinha(res))');
    // 🔴 E a caixa tem de estar MONTADA: sem ela a promessa do `perguntar` nunca resolve e
    // a correção fica pendurada para sempre — pior que o confirm feio.
    expect(PAGE).toContain('{dialogoConfirmacaoLu}');
  });

  it('🔴 (16.15/visual) os DOIS pontos da correção da Lu saíram do `window.confirm`', () => {
    // ⚠️ As duas negativas abaixo são TRIPWIRE, e não a trava — elas nomeiam a forma exata
    // que existia até 08/09/2026 e nada mais. Quem de fato reprova a volta do
    // `window.confirm` NESTES dois pontos é o COMPILADOR: `perguntar` é tipado
    // `(ConteudoConfirmacao) => Promise<boolean>` e o `window.confirm` é
    // `(string) => boolean`. Ficam porque custam zero; não conte com elas sozinhas.
    expect(PAGE).not.toContain('(t) => window.confirm(t)');
    expect(PAGE).not.toContain('window.confirm(textoDaVizinha');
    // 🔬 CONTROLE POSITIVO: o instrumento AINDA acha `window.confirm` neste arquivo — os
    // outros usos (arquivar/reabrir/exemplo/descartar) seguem lá e estão fora deste pedido.
    // Sem este par, as duas negativas acima seriam satisfeitas por um caminho errado.
    expect(PAGE).toContain('window.confirm(');
  });

  it('🔴 (16.15/visual) a resposta atual tem área ROLÁVEL — foi o que o dono reprovou', () => {
    // ⛔ Guarda de TEXTO sobre o CSS desta tela, e é o que dá para provar sem navegador:
    // jsdom não tem layout. Que o texto vá para dentro deste bloco é medido no DOM.
    const regra = /\.pdqfb-conf-resp\{([^}]*)\}/.exec(PAGE);
    expect(regra).not.toBeNull();
    expect(regra?.[1]).toContain('overflow:auto');
    expect(regra?.[1]).toContain('max-height:');
    // as quebras de linha da resposta precisam sobreviver, senão ela vira um parágrafo só
    expect(regra?.[1]).toContain('white-space:pre-wrap');
    // 🔬 CONTROLE do instrumento: a regex recorta UM bloco, não o arquivo inteiro — a
    // regra irmã da pergunta não tem rolagem, e a mesma busca tem de mostrar isso.
    const irma = /\.pdqfb-conf-perg\{([^}]*)\}/.exec(PAGE);
    expect(irma).not.toBeNull();
    expect(irma?.[1]).not.toContain('overflow:auto');
  });

  it('🔴 (16.15) a frase de sucesso vem de `mensagemDoModo`, não de um if/else recopiado', () => {
    expect(PAGE).toContain('window.alert(mensagemDoModo(final.modo))');
  });
});

/**
 * 2026-09-13 — o rascunho barrado chega por DOIS campos, e a tela tem de ler os dois.
 *
 * `scores.gen` só existe quando a resposta foi ABSTENÇÃO: o motor copia o `dbg` para o trace
 * dentro de `abster()`. A rota do guard mudou e hoje devolve `geracao` com a ficha despejada
 * («Não consegui montar…») — medido: **72 respostas nesse formato, todas `geracao`, ZERO com
 * `gen`**. O campo novo `scores.resposta_barrada` cobre essa rota.
 *
 * Este teste trava o mutante «voltou a ler só o `gen`», que deixaria a tela vazia justamente
 * nos casos que motivaram o pedido do dono.
 */
describe('bastidores do guard — a tela lê as DUAS origens do rascunho', () => {
  it('lê `resposta_barrada` além de `gen`', () => {
    expect(PAGE).toMatch(/scores\?\.resposta_barrada/);
    expect(PAGE).toMatch(/scores\?\.gen/);
  });

  it('COMBINA as duas origens — declarar a variável não basta', () => {
    // 🔴 A primeira versão deste bloco só checava que a string `resposta_barrada` aparecia no
    // arquivo. O mutante «volta a ler só o gen» (`const tentativas = genTent;`) passou VERDE,
    // porque a declaração de `barradas` continuava lá, sem uso. Teste que não morde é teatro
    // — e este arquivo existe justamente para isso não acontecer.
    expect(PAGE).toMatch(/const tentativas = genTent \?\? barradas;/);
  });

  it('usa a variável combinada no render, não o `genTent` cru', () => {
    // Se o JSX voltar a `genTent[i]`, a rota nova nunca aparece na tela.
    expect(PAGE).toMatch(/\{tentativas\?\.\[i\] \?/);
    expect(PAGE).not.toMatch(/\{genTent\?\.\[i\] \?/);
  });

  it('a contagem de tentativas considera a origem nova', () => {
    expect(PAGE).toMatch(/const nTent = Math\.max\(tentativas\?\.length/);
  });

  it('a nota de rodapé não promete mais que a aluna viu só abstenção', () => {
    // Com o despejo da ficha, «recebeu só a abstenção» virou falso.
    expect(PAGE).not.toMatch(/A aluna recebeu só a abstenção/);
    expect(PAGE).toMatch(/só a abstenção ou a ficha da receita/);
  });
});
