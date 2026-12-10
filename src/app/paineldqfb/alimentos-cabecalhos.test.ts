/**
 * /paineldqfb/alimentos.html — cabeçalhos e varredura de segredo (app-dqfb, Story 18.76,
 * PEND-18.76-17).
 *
 * O que se prova aqui:
 *   1. a rota recebe o host do Supabase no `img-src` (sem isso a foto do rótulo não
 *      aparece) e `X-Robots-Tag: noindex, nofollow`;
 *   2. nenhuma outra rota recebe nenhum dos dois (controle);
 *   3. o arquivo publicado em public/ não carrega chave, token nem credencial.
 *
 * Como os cabeçalhos são resolvidos: as regras de `headers()` do next.config.ts são
 * casadas com o mesmo `getPathMatch` que o Next usa, e quando duas regras definem a
 * mesma chave a última vence (comportamento documentado do Next). A conferência de
 * ponta a ponta, com `next start` + `curl -sI`, está no registro da story 18.76.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import nextConfig from '../../../next.config';

const SUPABASE = 'https://xwiomidydfappnrrsjqh.supabase.co';
const ROTA = '/paineldqfb/alimentos.html';

async function cabecalhosDe(rota: string): Promise<Record<string, string>> {
  const regras = (await nextConfig.headers?.()) ?? [];
  const saida: Record<string, string> = {};
  for (const regra of regras) {
    if (getPathMatch(regra.source, { strict: true })(rota) === false) continue;
    for (const h of regra.headers) saida[h.key.toLowerCase()] = h.value;
  }
  return saida;
}

function diretiva(csp: string | undefined, nome: string): string | undefined {
  return csp
    ?.split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${nome} `));
}

describe('cabeçalhos de /paineldqfb/alimentos.html', () => {
  it('img-src libera o host do Supabase dos links assinados da foto', async () => {
    const h = await cabecalhosDe(ROTA);
    expect(diretiva(h['content-security-policy'], 'img-src')).toBe(
      `img-src 'self' data: blob: ${SUPABASE}`,
    );
  });

  it('X-Robots-Tag é noindex, nofollow', async () => {
    const h = await cabecalhosDe(ROTA);
    expect(h['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('o resto do CSP é o mesmo do painel: só o img-src difere', async () => {
    const alimentos = (await cabecalhosDe(ROTA))['content-security-policy'].split('; ');
    const painel = (await cabecalhosDe('/paineldqfb'))['content-security-policy'].split('; ');
    const semImg = (l: string[]) => l.filter((d) => !d.startsWith('img-src '));
    expect(semImg(alimentos)).toEqual(semImg(painel));
    expect(alimentos).toContain("frame-ancestors 'none'");
    // os demais cabeçalhos do bloco 2 continuam valendo nesta rota
    expect((await cabecalhosDe(ROTA))['x-frame-options']).toBe('DENY');
  });

  // Controle: o host novo e o noindex não vazam para nenhuma outra rota.
  it.each([
    '/paineldqfb',
    '/',
    '/lu-curso',
    '/paineldqfb/outra.html',
    '/paineldqfb/alimentos.htm',
    '/paineldqfb/alimentos.html/x',
  ])('%s não recebe o host no img-src nem o X-Robots-Tag', async (rota) => {
    const h = await cabecalhosDe(rota);
    const img = diretiva(h['content-security-policy'], 'img-src');
    expect(img).toBe("img-src 'self' data: blob:");
    expect(h['x-robots-tag']).toBeUndefined();
  });
});

describe('public/paineldqfb/alimentos.html não carrega segredo', () => {
  const html = readFileSync(
    path.resolve(__dirname, '../../../public/paineldqfb/alimentos.html'),
    'utf8',
  );

  const PADROES: Array<[string, RegExp]> = [
    ['service_role', /service_role/i],
    ['chave secreta nova do Supabase', /sb_secret_/i],
    ['chave publicável do Supabase', /sb_publishable_/i],
    ['JWT (anon/service)', /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
    ['token de acesso do Supabase', /sbp_[A-Za-z0-9]{20,}/],
    ['chave OpenAI/Anthropic', /\bsk-(ant-)?[A-Za-z0-9_-]{16,}/],
    ['Bearer com valor literal', /Bearer\s+[A-Za-z0-9._-]{16,}/],
    ['apikey com valor literal', /apikey["']?\s*[:=]\s*["'][A-Za-z0-9._-]{16,}/i],
    ['senha literal', /(senha|password|passwd)["']?\s*[:=]\s*["'][^"']{6,}["']/i],
  ];

  function achados(texto: string): string[] {
    return PADROES.filter(([, re]) => re.test(texto)).map(([nome]) => nome);
  }

  it('o arquivo lido é a página certa (o teste não está olhando para o vazio)', () => {
    expect(html.length).toBeGreaterThan(10_000);
    expect(html).toContain(`${SUPABASE}/functions/v1/painel-alimento`);
  });

  it('a varredura enxerga segredo quando ele existe (controle positivo)', () => {
    const plantado =
      'const k = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.x"; // sb_secret_abc';
    expect(achados(plantado)).toEqual(
      expect.arrayContaining(['JWT (anon/service)', 'chave secreta nova do Supabase']),
    );
  });

  it('nenhuma chave, token ou credencial no HTML publicado', () => {
    expect(achados(html)).toEqual([]);
  });
});
