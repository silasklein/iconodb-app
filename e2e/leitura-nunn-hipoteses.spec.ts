import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Segunda passada da Nunn, Tarefa 4 (decisão 119, n8): as citações das hipóteses na coluna alemã da seção do livro em
 * capítulos, no navegador de verdade, nos dois tamanhos, sobre o pacote sintético, com o mesmo componente e o mesmo visual
 * do § do GGG. Na seção K2.B.III.2 do TESTEN: «vgl. Musterglyptik» (HY-900301, sobre o selo Gl. 12 = PE00004) no 1º trecho;
 * «Die Musterfiguren mit Kind fehlen im Hinterland» (HY-900302, Tf. 9,2 = PE00002) e «fehlen im Hinterland; sie bleiben eine
 * Gruppe der Musterküste» (HY-900303, Tf. 9,1 = PE00001), que se cruzam (uma marca só, decisão 116, a9), no 2º; e «Die Farbe
 * der Musterfigur ist heute verblasst» (HY-900304) na nota 1 do capítulo. A seção K2.B.III.1 não tem hipótese. Tudo inventado.
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}

const SECAO = '#/ler/TESTEN/trecho/PA-TESTEN-K2.B.III.2-txt-1'
const SEM_HIPOTESE = '#/ler/TESTEN/trecho/PA-TESTEN-K2.B.III.1-txt-1'

/** O alemão à vista: no computador, aberto ao lado (o padrão da leitura, q2 A); no celular, a aba DE. */
async function alemao(page: Page) {
  if (celular(page)) await page.getByRole('tab', { name: 'DE' }).click()
  const de = page.getByRole('region', { name: 'Alemão' })
  await expect(de).toBeVisible()
  return de
}

const semRolagemHorizontal = async (page: Page) => {
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll).toBeLessThanOrEqual(janela)
}

/**
 * Com `SHOTS_DIR`, as capturas (sem `fullPage`) na largura das telas aprovadas (390 no celular), com o sistema em modo claro e
 * em modo escuro: as telas de consulta (a seção) ficam claras nos dois (a5; nada pode sumir), e a da peça, aonde o toque leva,
 * tem o tema escuro do item.
 */
async function capturar(page: Page, nome: string, ver?: Locator) {
  const pasta = process.env.SHOTS_DIR
  if (!pasta) return
  mkdirSync(pasta, { recursive: true })
  await ver?.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  for (const esquema of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: esquema })
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    const tela = celular(page) ? 'celular-390' : 'computador-1280'
    await page.screenshot({ path: join(pasta, `nunn-${nome}-${tela}-${esquema === 'light' ? 'claro' : 'escuro'}.png`), fullPage: false })
  }
  await page.emulateMedia({ colorScheme: 'light' })
}

test('a seção K2.B.III.2: as citações marcadas no alemão, a prévia com mouse e o toque que abre a peça com a hipótese', async ({ page }) => {
  if (process.env.SHOTS_DIR && celular(page)) await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  await page.goto(SECAO)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 2')

  const de = await alemao(page)
  const marcas = de.locator('.ancora')
  await expect(marcas).toHaveCount(3)
  await expect(marcas.locator(':scope > span[data-b]')).toHaveText([
    'vgl. Musterglyptik',
    'Die Musterfiguren mit Kind fehlen im Hinterland; sie bleiben eine Gruppe der Musterküste',
    'Die Farbe der Musterfigur ist heute verblasst',
  ])
  // o pontilhado do § do GGG (o mesmo componente)
  await expect(marcas.first()).toHaveCSS('text-decoration-style', 'dotted')
  await expect(de.getByRole('link', { name: /^vgl\. Musterglyptik ?, hipótese: iconográfico, provável$/ })).toBeVisible()
  // as menções do livro e a remissão continuam links, em negrito
  await expect(de.getByRole('button', { name: 'Ver as peças de TESTEN: Tf. 9,1–2 (2 peças)' })).toHaveCSS('font-weight', '600')
  await expect(de.getByRole('link', { name: 'Autorin 2021, 6' })).toHaveAttribute('href', '#/paragrafo/TESTEG/2')
  await semRolagemHorizontal(page)
  // o português não muda (no computador, ao lado)
  if (!celular(page)) await expect(page.getByRole('region', { name: 'Português' }).locator('.ancora')).toHaveCount(0)
  await capturar(page, 'secao-com-citacoes', marcas.nth(1))

  if (!celular(page)) {
    // com mouse: a prévia, com a peça como o livro a imprime, dentro da coluna
    const h1 = marcas.first()
    await h1.hover()
    const previa = h1.locator('.ancora-previa')
    await expect(previa).toBeVisible()
    await expect(previa).toContainText('Iconográfico · provável')
    await expect(previa).toContainText('Sobre TESTEN Gl. 12')
    const caixa = (await previa.boundingBox())!
    const coluna = (await de.boundingBox())!
    expect(caixa.x).toBeGreaterThanOrEqual(coluna.x - 1)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(coluna.x + coluna.width + 1)
    await capturar(page, 'previa-com-mouse')
    await page.keyboard.press('Escape')
    await expect(previa).toHaveCount(0)
    await expect(page).toHaveURL(/#\/ler\/TESTEN\/trecho\/PA-TESTEN-K2\.B\.III\.2-txt-1$/)
  }

  // o toque (ou o clique) leva à peça com a hipótese aberta; a origem volta à seção
  await de.getByRole('link', { name: /^vgl\. Musterglyptik ?, hipótese/ }).click()
  await expect(page).toHaveURL(/#\/item\/PE00004\?hipotese=HY-900301$/)
  const painel = page.getByRole('dialog', { name: /^Hipótese / })
  await expect(painel).toBeVisible()
  await expect(painel.locator('.painel-hipotese-etiqueta')).toHaveText(/^Iconográfico\s+provável$/)
  await expect(painel).toContainText('vgl. Musterglyptik')
  await capturar(page, 'peca-com-a-hipotese')
  if (celular(page)) await page.getByRole('link', { name: 'Voltar (Kap. 2 · B. III. 2)' }).first().waitFor()
  else await expect(page.getByRole('navigation', { name: 'Origem' }).getByRole('link', { name: 'Kap. 2 · B. III. 2' })).toBeVisible()
})

test('as citações que se cruzam (a9): uma marca só; a prévia lista as duas, cada uma com o link à sua peça', async ({ page }) => {
  if (process.env.SHOTS_DIR && celular(page)) await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  await page.goto(SECAO)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 2')
  const de = await alemao(page)
  const marca = de.getByRole('button', { name: /, 2 hipóteses: iconológico, possível; pré-iconográfico, afirmada$/ })
  await expect(marca).toHaveAttribute('data-hipoteses', 'HY-900302 HY-900303')
  await expect(marca).toHaveCSS('text-decoration-style', 'dotted')
  await marca.scrollIntoViewIfNeeded()
  await marca.click()
  await expect(page).toHaveURL(/#\/ler\/TESTEN\/trecho\/PA-TESTEN-K2\.B\.III\.2-txt-1$/)
  const previa = de.getByRole('group', { name: 'As 2 hipóteses deste trecho' })
  await expect(previa).toBeVisible()
  const linhas = previa.getByRole('link')
  await expect(linhas).toHaveCount(2)
  await expect(linhas.nth(0)).toContainText('Iconológico · possível')
  await expect(linhas.nth(0)).toContainText('Sobre TESTEN Tf. 9,2')
  await expect(linhas.nth(1)).toContainText('Pré-iconográfico · afirmada')
  await expect(linhas.nth(1)).toContainText('Sobre TESTEN Tf. 9,1')
  const caixa = (await previa.boundingBox())!
  const coluna = (await de.boundingBox())!
  expect(caixa.x).toBeGreaterThanOrEqual(coluna.x - 1)
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(coluna.x + coluna.width + 1)
  await semRolagemHorizontal(page)
  await capturar(page, 'previa-de-duas')

  await linhas.nth(1).click()
  await expect(page).toHaveURL(/#\/item\/PE00001\?hipotese=HY-900303$/)
  const painel = page.getByRole('dialog', { name: /^Hipótese / })
  await expect(painel).toBeVisible()
  await expect(painel).toContainText('fehlen im Hinterland; sie bleiben eine Gruppe der Musterküste')
})

test('a seção K2.B.III.1, sem hipótese: o alemão sem marca', async ({ page }) => {
  await entrar(page)
  await page.goto(SEM_HIPOTESE)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 1')
  const de = await alemao(page)
  await expect(de).toContainText('Die sitzenden Musterfiguren ohne Attribut bilden die größte Gruppe der Musterküste.')
  await expect(page.locator('.ancora')).toHaveCount(0)
  await expect(page.locator('.com-hipoteses')).toHaveCount(0)
})
