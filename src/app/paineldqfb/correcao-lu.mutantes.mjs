#!/usr/bin/env node
/**
 * Bancada de MUTAÇÃO do painel — Story 16.15 (`.claude/rules/test-must-prove.md`).
 *
 * Mede as asserções de `correcao-lu.test.ts` e os guards de fiação de `page-fiacao.test.ts`.
 * Cada mutante é gerado A PARTIR do fonte real, por substituição, numa CÓPIA de `src/` —
 * a árvore de trabalho nunca é tocada (ela é compartilhada entre sessões).
 *
 * A cópia leva os configs e um SYMLINK de `node_modules` (copiar 500 MB por mutante seria
 * a bancada mais lenta desta casa). O `vitest.config.ts` usa `__dirname`, então o alias
 * `@` resolve dentro da cópia.
 *
 * Rodar (da raiz do repo dqfb-business):
 *   node src/app/paineldqfb/correcao-lu.mutantes.mjs
 */
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RAIZ = process.cwd();
const MOD = 'src/app/paineldqfb/correcao-lu.ts';
const PAGE = 'src/app/paineldqfb/page.tsx';
// (08/09/2026) A confirmação virou um diálogo NA PÁGINA — o terceiro arquivo mutável, e o
// único cujas asserções são sobre o DOM renderizado.
const DLG = 'src/app/paineldqfb/confirmacao-lu-dialogo.tsx';
const SUITE = [
  'src/app/paineldqfb/correcao-lu.test.ts',
  'src/app/paineldqfb/page-fiacao.test.ts',
  'src/app/paineldqfb/confirmacao-lu-dialogo.test.tsx',
];

const BASE = new Map([MOD, PAGE, DLG].map((f) => [f, readFileSync(join(RAIZ, f), 'utf8')]));
const baseMod = BASE.get(MOD);

// O byte ESC (0x1b) vai CRU — sem ele o `×` do vitest fica colado a códigos de cor e o
// parser de nomes devolve lixo. Mesma lição da bancada da edge.
const semAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

const MUTANTES = [
  {
    id: 'F1 · AC-6.1 — `gravou` volta a aceitar qualquer coisa (o «Correção salva ✅» otimista)',
    arquivo: MOD,
    aplica: (s) =>
      s.replace(
        "  return typeof modo === 'string' && MODOS_QUE_GRAVAM.includes(modo);",
        '  return true; // (MUTANTE F1)',
      ),
    marca: 'modo desconhecido NÃO conta como gravação',
    asercao: 'AC-6.1 · só um `modo` NOMEADO tira o card da fila',
  },
  {
    id: 'F2 · AC-6.2 — confirmação desconhecida vira «vizinha» (confirmação cega)',
    arquivo: MOD,
    aplica: (s) => s.replace("  return 'nenhum';\n}", "  return 'vizinha'; // (MUTANTE F2)\n}"),
    marca: 'não é nem uma nem outra NÃO vira confirmação cega',
    asercao: 'AC-6.2 · payload que o painel não sabe ler não pode virar `confirmar: true`',
  },
  {
    id: 'F3 · AC-8.2 — o painel deixa de tolerar o contrato VELHO (só conhece o novo)',
    arquivo: MOD,
    aplica: (s) =>
      s.replace(
        "  if (res.modo_previsto === 'vizinha-atualizada' || typeof res.vizinha_pergunta === 'string') {\n    return 'vizinha';\n  }",
        '  // (MUTANTE F3) o ramo da vizinha some',
      ),
    marca: 'contrato VELHO (caminho 3, que segue no ar)',
    asercao: 'AC-8.2 · o front sobe ANTES da edge e conversa com a edge velha na janela',
  },
  {
    id: 'F4 · AC-2.4 — o diálogo perde a RESPOSTA ATUAL (só a pergunta sobra)',
    arquivo: MOD,
    aplica: (s) =>
      s.replace('    respostaAtual: c.resposta_atual,', "    respostaAtual: '', // (MUTANTE F4)"),
    marca: 'o texto traz a pergunta da FAQ-alvo e a resposta que será apagada',
    asercao: 'AC-2.4 · em 26% dos cards o texto na tela é GERADO — sem a resposta atual não dá para ver',
  },
  {
    id: 'F5 · AC-1 — `escolherCandidata` devolve a 1ª sem PERGUNTAR nada',
    arquivo: MOD,
    aplica: (s) =>
      s.replace(
        '    if (await perguntar(conteudoDaConfirmacao(c, i, elegiveis.length))) return c;',
        '    return c; // (MUTANTE F5)',
      ),
    marca: 'recusar TODAS devolve null',
    asercao: 'AC-1 · sem OK do dono não há alvo, e sem alvo não há POST',
  },
  {
    id: 'F6 · AC-1.3 — `candidatasElegiveis` para de filtrar por `aprovado`',
    arquivo: MOD,
    aplica: (s) =>
      s.replace(
        "  return (candidatas ?? []).filter((c) => c?.id && c.curadoria_status === 'aprovado');",
        '  return candidatas ?? []; // (MUTANTE F6)',
      ),
    marca: 'só as APROVADAS são oferecidas',
    asercao: 'AC-1.3 · oferecer uma candidata que a edge recusa é oferecer erro',
  },
  {
    // QA-16.15-04 (10/10/2026): o F6 tira os DOIS predicados; este tira SÓ o guard de
    // identidade, que era o que sobrevivia (Q8 do @qa).
    id: 'F6b · QA-16.15-04 — `candidatasElegiveis` para de exigir `id`',
    arquivo: MOD,
    aplica: (s) =>
      s.replace(
        "  return (candidatas ?? []).filter((c) => c?.id && c.curadoria_status === 'aprovado');",
        "  return (candidatas ?? []).filter((c) => c && c.curadoria_status === 'aprovado'); // (MUTANTE F6b)",
      ),
    marca: 'candidata APROVADA sem `id` não é oferecida',
    asercao: 'QA-16.15-04 · candidata sem id viraria `kb_qa_id: undefined` no reenvio',
  },
  {
    id: 'F7 · fiação — o `setLu` volta para o caminho comum (tira o card da fila sempre)',
    arquivo: PAGE,
    aplica: (s) =>
      s.replace(
        `      if (!gravou(final?.modo)) {
        window.alert(AVISO_NADA_GRAVADO);
        return false;
      }
      window.alert(mensagemDoModo(final.modo));`,
        '      window.alert(mensagemDoModo(final.modo)); // (MUTANTE F7)',
      ),
    marca: 'o item só sai da fila DEPOIS do `gravou',
    asercao: 'fiação · a regra existe no módulo MAS a tela não a consulta — o teste vira teatro',
  },
  {
    id: 'F8 · fiação — a tela volta a montar o diálogo inline, ignorando o módulo',
    arquivo: PAGE,
    aplica: (s) =>
      s.replace(
        '          const alvo = await escolherCandidata(candidatasElegiveis(res.candidatas), perguntarConfirmacaoLu);',
        '          const alvo = (res.candidatas ?? [])[0] ?? null; // (MUTANTE F8)',
      ),
    marca: 'o reenvio do caminho 1 leva o `kb_qa_id` escolhido',
    asercao: 'fiação · escolher sem MOSTRAR é o defeito original com outra roupa',
  },
  // ─── 08/09/2026 · a troca do `window.confirm` pelo diálogo da página ──────────────
  //
  // 🔴 Trocar QUEM MOSTRA é onde a proteção se perde sem sintoma: o texto continua escrito,
  // a chamada continua no lugar, e a gravação passa a acontecer sem ninguém ver nada. Os
  // três mutantes abaixo miram as três formas dessa perda — a peça que confirma sozinha, a
  // tela que injeta um `true`, e a área de leitura que deixa de rolar (o defeito ORIGINAL,
  // que é o motivo de o dono ter reprovado a caixa nativa).
  {
    id: 'F9 · visual — o diálogo CONFIRMA SOZINHO (o `perguntar` resolve sem perguntar)',
    arquivo: DLG,
    aplica: (s) =>
      s.replace(
        `    (c: ConteudoConfirmacao) =>
      new Promise<boolean>((resolve) => {
        responderRef.current = resolve;
        setConteudo(c);
      }),`,
        '    () => Promise.resolve(true), // (MUTANTE F9)',
      ),
    marca: 'perguntar ABRE o diálogo e NÃO resolve enquanto ninguém clicou',
    asercao: 'visual · confirmação que responde sozinha é a gravação cega de volta, calada',
  },
  {
    id: 'F10 · fiação — a tela injeta um confirmador cego no lugar do diálogo',
    arquivo: PAGE,
    aplica: (s) =>
      s.replace(
        'escolherCandidata(candidatasElegiveis(res.candidatas), perguntarConfirmacaoLu)',
        'escolherCandidata(candidatasElegiveis(res.candidatas), async () => true) /* (MUTANTE F10) */',
      ),
    marca: 'quem responde ao módulo é o DIÁLOGO da tela',
    asercao: 'fiação · o módulo continua perfeito e ninguém é perguntado — F5 do lado da tela',
  },
  {
    id: 'F11 · visual — a resposta atual PERDE a rolagem (o defeito que o dono reprovou)',
    arquivo: PAGE,
    aplica: (s) =>
      s.replace(
        '.pdqfb-conf-resp{font-size:14px;line-height:1.55;color:var(--ink-2);white-space:pre-wrap;background:var(--off);border:1px solid var(--hairline);border-radius:10px;padding:12px;max-height:34vh;overflow:auto;}',
        '.pdqfb-conf-resp{font-size:14px;line-height:1.55;color:var(--ink-2);background:var(--off);border-radius:10px;padding:12px;}',
      ),
    marca: 'a resposta atual tem área ROLÁVEL',
    asercao: 'visual · sem rolagem a resposta longa empurra os botões para fora — é a caixa nativa de novo',
  },
];

function rodarCopia(mutacoes) {
  const tmp = mkdtempSync(join(tmpdir(), 'mut-16.15-front-'));
  cpSync(join(RAIZ, 'src'), join(tmp, 'src'), { recursive: true });
  for (const f of ['package.json', 'tsconfig.json', 'vitest.config.ts', 'next-env.d.ts']) {
    cpSync(join(RAIZ, f), join(tmp, f));
  }
  symlinkSync(join(RAIZ, 'node_modules'), join(tmp, 'node_modules'), 'dir');
  for (const [rel, texto] of mutacoes) writeFileSync(join(tmp, rel), texto);

  let status = 0;
  let saida = '';
  try {
    saida = execFileSync(
      resolve(RAIZ, 'node_modules/.bin/vitest'),
      ['run', ...SUITE, '--reporter=verbose'],
      { encoding: 'utf8', cwd: tmp, stdio: ['pipe', 'pipe', 'pipe'] },
    );
  } catch (e) {
    status = e.status ?? 1;
    saida = (e.stdout || '') + (e.stderr || '');
  }
  rmSync(tmp, { recursive: true, force: true });
  return { status, saida };
}

/** Nomes dos testes que o vitest marcou com `×`. */
const nomesFalhos = (limpo) =>
  limpo
    .split('\n')
    .filter((l) => /\s×\s/.test(l))
    .map((l) => l.replace(/^.*?\s×\s/, '').replace(/\s+\d+ms\s*$/, '').trim());

// ═══ RODADA BASE ═══════════════════════════════════════════════════════════════════════
console.log('▶ rodada BASE (sem mutante) — se não vier verde, «N/N morderam» não vale nada');
{
  // `MUT_QUEBRAR_BASE=1` é o mutante DESTA guarda: a bancada tem de ABORTAR sem rodar
  // mutante nenhum. Sem ele, «base verde» seria uma frase que ninguém viu falhar.
  const quebrar = process.env.MUT_QUEBRAR_BASE === '1';
  // 🔴 A 1ª versão deste knob prependia texto no `AVISO_NADA_GRAVADO` e a base seguia
  // VERDE: os testes comparam com a PRÓPRIA constante (`toBe(AVISO_NADA_GRAVADO)`), então
  // mudá-la é autorreferente e não morde nada. Mutação inócua num knob de controle é pior
  // que knob nenhum — ela CERTIFICA uma guarda que nunca foi exercitada. O alvo agora é a
  // régua, e o teste que tem de vermelhar é «os quatro modos reais de gravação contam».
  const usada = quebrar
    ? baseMod.replace(
      "  return typeof modo === 'string' && MODOS_QUE_GRAVAM.includes(modo);",
      '  return false; // (MUT_QUEBRAR_BASE)',
    )
    : null;
  if (quebrar && usada === baseMod) {
    console.error('🔴 ABORTADO — MUT_QUEBRAR_BASE não casou; a âncora mudou.');
    process.exit(1);
  }
  const { status, saida } = rodarCopia(usada ? [[MOD, usada]] : []);
  if (status !== 0) {
    console.error('\n🔴 ABORTADO — a rodada BASE não passou. Com a base quebrada todo mutante «morde».\n' +
      semAnsi(saida).slice(-2000));
    process.exit(1);
  }
  console.log('   ✅ base verde\n');
}

let mordeu = 0;
const sobreviventes = [];

for (const m of MUTANTES) {
  const original = BASE.get(m.arquivo);
  const out = m.aplica(original);
  if (out === original) {
    console.error(`\n🔴 ABORTADO — ${m.id}: a substituição NÃO casou (no-op mudo). Reancore o alvo.`);
    process.exit(1);
  }
  const { status, saida } = rodarCopia([[m.arquivo, out]]);
  const limpo = semAnsi(saida);
  const nomes = nomesFalhos(limpo);
  const falhou = status !== 0 || nomes.length > 0;
  if (!falhou) {
    sobreviventes.push(m);
    console.log(`\n❌ SOBREVIVEU — ${m.id}\n   esperava vermelhar: ${m.asercao}`);
    continue;
  }
  // Não basta um teste qualquer vermelhar: tem de ser o VISADO.
  const acertouOAlvo = nomes.some((n) => n.includes(m.marca));
  const valida = nomes.length > 0 && acertouOAlvo;
  console.log(`\n${valida ? '✅' : '⚠️ '} MORDEU — ${m.id}`);
  console.log(`   efeito:  ${nomes.length ? nomes.join(' | ').slice(0, 300) : '(nenhum teste × — falha fora das asserções)'}`);
  if (valida) mordeu++;
  else {
    console.error(
      `   🔴 mordida INVÁLIDA: ${
        !nomes.length ? 'nenhum teste vermelhou nominalmente' : `o teste visado não vermelhou (esperava «${m.marca}»)`
      }.`,
    );
    process.exitCode = 1;
  }
  if (process.env.MUT_DEBUG) console.log(limpo.slice(-3000));
}

console.log(`\n════ ${mordeu}/${MUTANTES.length} mutantes morderam ════`);
if (sobreviventes.length) {
  console.log('🔴 SOBREVIVENTES (asserções que não estavam medindo nada):');
  sobreviventes.forEach((m) => console.log(`   • ${m.id} → ${m.asercao}`));
  process.exitCode = 1;
}
process.exit(process.exitCode ?? 0);
