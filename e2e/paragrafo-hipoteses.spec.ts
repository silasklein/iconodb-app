import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Segunda passada do GGG, Tarefa 5 (decisão 115, q8): as citações das hipóteses na coluna alemã da página do §, no navegador
 * de verdade, nos dois tamanhos, sobre o pacote sintético. No § 2 do TESTEG: «zeigen einen Testlöwen» (HY-900201, sobre a
 * fig. 1a) e «seine Rückseite» (HY-900202, fig. 1b = CA00004) no primeiro trecho, «Die Testgravur beider Probesiegel ist
 * flach» (HY-900205, iconológica) e «der Probestern fehlt» (HY-900203, o elemento da 1b) no segundo, «Probenote zur
 * Testgravur» (HY-900204, sobre a 1b) e «zur Testgravur, erfunden» (HY-900206, sobre a 1a) na nota 2, que se cruzam: uma
 * marca só, cuja prévia lista as duas, cada uma com o link à sua figura (decisão 116, a9; Tarefa 5b). Os §§ 1 e 3 não têm
 * hipótese; o § 3 tem a nota 307 (o número de três algarismos). Tudo inventado.
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}

async function abrirAlemao(page: Page) {
  if (celular(page)) await page.getByRole('tab', { name: 'DE' }).click()
  else await page.getByRole('button', { name: /^Abrir o Alemão · TESTEG/ }).click()
  const de = page.getByRole('region', { name: 'Alemão' })
  await expect(de).toBeVisible()
  return de
}

test('o § 2: as citações marcadas no alemão, a prévia com mouse e o toque que abre a figura com a hipótese', async ({ page }) => {
  await entrar(page)
  await page.goto('#/paragrafo/TESTEG/2')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEG § 2')
  // o português não muda: nenhuma marca de hipótese
  await expect(page.getByRole('region', { name: 'Português' }).locator('.ancora')).toHaveCount(0)

  const de = await abrirAlemao(page)
  const marcas = de.locator('.ancora')
  await expect(marcas).toHaveCount(5)
  await expect(marcas.locator(':scope > span[data-b]')).toHaveText([
    'zeigen einen Testlöwen',
    'seine Rückseite',
    'Die Testgravur beider Probesiegel ist flach',
    'der Probestern fehlt',
    // as duas citações da nota que se cruzam: uma marca só (Tarefa 5b)
    'Probenote zur Testgravur, erfunden',
  ])
  // o pontilhado da leitura do IPIAO
  await expect(marcas.first()).toHaveCSS('text-decoration-style', 'dotted')
  // (o Chromium põe um espaço entre o trecho e a nota do leitor de tela, como na leitura do IPIAO)
  await expect(de.getByRole('link', { name: /^seine Rückseite ?, hipótese: iconográfico, provável$/ })).toBeVisible()
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll).toBeLessThanOrEqual(janela)

  if (!celular(page)) {
    // com mouse: a prévia da leitura, invertida sobre o fundo claro, dentro da coluna
    const h1 = marcas.first()
    await h1.hover()
    const previa = h1.locator('.ancora-previa')
    await expect(previa).toBeVisible()
    await expect(previa).toContainText('Pré-iconográfico · afirmada')
    await expect(previa).toContainText('Sobre TESTEG: 1a')
    await expect(previa).toContainText('Clique no trecho para abrir a figura')
    // o fundo da dica (o token `--tip-fundo`), resolvido pelo navegador
    const fundoDaDica = await page.evaluate(() => {
      const prova = document.createElement('span')
      prova.style.backgroundColor = 'var(--tip-fundo)'
      document.body.append(prova)
      const cor = getComputedStyle(prova).backgroundColor
      prova.remove()
      return cor
    })
    expect(fundoDaDica).not.toBe('rgba(0, 0, 0, 0)')
    await expect(previa.locator('.ancora-previa-caixa')).toHaveCSS('background-color', fundoDaDica)
    const caixa = (await previa.boundingBox())!
    const coluna = (await de.boundingBox())!
    expect(caixa.x).toBeGreaterThanOrEqual(coluna.x - 1)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(coluna.x + coluna.width + 1)
    // Esc dispensa a prévia sem sair da página
    await page.keyboard.press('Escape')
    await expect(previa).toHaveCount(0)
    await expect(page).toHaveURL(/#\/paragrafo\/TESTEG\/2$/)
  }

  // o toque (ou o clique) leva à figura com a hipótese aberta; a origem volta ao §
  await de.getByRole('link', { name: /^seine Rückseite ?, hipótese/ }).click()
  await expect(page).toHaveURL(/#\/item\/CA00004\?hipotese=HY-900202$/)
  const painel = page.getByRole('dialog', { name: /^Hipótese / })
  await expect(painel).toBeVisible()
  await expect(painel.locator('.painel-hipotese-etiqueta')).toHaveText(/^Iconográfico\s+provável$/)
  await expect(painel).toContainText('seine Rückseite')
  if (celular(page)) await page.getByRole('link', { name: 'Voltar (TESTEG § 2)' }).first().waitFor()
  else await expect(page.getByRole('navigation', { name: 'Origem' }).getByRole('link', { name: 'TESTEG § 2' })).toBeVisible()
})

test('o § 1, sem hipótese: o alemão sem marca', async ({ page }) => {
  await entrar(page)
  await page.goto('#/paragrafo/TESTEG/1')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEG § 1')
  const de = await abrirAlemao(page)
  await expect(de).toContainText('Dieses erfundene Testbuch ordnet seine Probebilder in Paragraphen')
  await expect(page.locator('.ancora')).toHaveCount(0)
  await expect(page.locator('.com-hipoteses')).toHaveCount(0)
})

/** Com `SHOTS_DIR`, a captura (sem `fullPage`, README, «Limites conhecidos») na largura das telas aprovadas (390 no celular). */
async function capturar(page: Page, nome: string) {
  const pasta = process.env.SHOTS_DIR
  if (!pasta) return
  mkdirSync(pasta, { recursive: true })
  await page.screenshot({ path: join(pasta, `5b-${nome}-${celular(page) ? 'celular-390' : 'computador-1280'}.png`), fullPage: false })
}

test('as citações que se cruzam (decisão 116, a9): uma marca só; a prévia lista as duas, cada uma com o link à sua figura', async ({ page }) => {
  if (process.env.SHOTS_DIR && celular(page)) await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  await page.goto('#/paragrafo/TESTEG/2')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEG § 2')
  const de = await abrirAlemao(page)
  const nota = de.getByRole('list', { name: 'Notas' })
  // uma marca só, sem pedaços: o trecho todo, das duas
  const marca = nota.getByRole('button', { name: /^Probenote zur Testgravur, erfunden ?, 2 hipóteses: pré-iconográfico, afirmada; iconográfico, provável$/ })
  await expect(nota.locator('.ancora')).toHaveCount(1)
  await expect(marca).toHaveAttribute('data-hipoteses', 'HY-900204 HY-900206')
  await expect(marca).toHaveCSS('text-decoration-style', 'dotted')
  await expect(marca).toHaveAttribute('aria-expanded', 'false')
  await marca.scrollIntoViewIfNeeded()

  // o toque (ou o clique) abre a prévia, sem sair do §
  await marca.click()
  await expect(page).toHaveURL(/#\/paragrafo\/TESTEG\/2$/)
  await expect(marca).toHaveAttribute('aria-expanded', 'true')
  const previa = de.getByRole('group', { name: 'As 2 hipóteses deste trecho' })
  await expect(previa).toBeVisible()
  await expect(previa).not.toContainText('no mesmo trecho')
  await expect(previa).toContainText('Escolha a hipótese para abrir a figura')
  const linhas = previa.getByRole('link')
  await expect(linhas).toHaveCount(2)
  await expect(linhas.nth(0)).toContainText('Pré-iconográfico · afirmada')
  await expect(linhas.nth(0)).toContainText('Sobre TESTEG: 1b')
  await expect(linhas.nth(1)).toContainText('Iconográfico · provável')
  await expect(linhas.nth(1)).toContainText('Sobre TESTEG: 1a')
  // a caixa fica dentro da coluna, e a página não rola de lado
  const caixa = (await previa.boundingBox())!
  const coluna = (await de.boundingBox())!
  expect(caixa.x).toBeGreaterThanOrEqual(coluna.x - 1)
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(coluna.x + coluna.width + 1)
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll).toBeLessThanOrEqual(janela)
  await capturar(page, 'previa-de-duas')

  if (!celular(page)) {
    // com mouse: passar por cima também mostra; a Esc fecha e devolve o foco ao trecho
    await page.keyboard.press('Escape')
    await expect(previa).toHaveCount(0)
    await page.mouse.move(0, 0)
    await marca.hover()
    await expect(previa).toBeVisible()
    await page.mouse.move(0, 0)
    await expect(previa).toHaveCount(0)
    // pelo teclado: o foco no trecho, Enter, Tab até a segunda linha
    await marca.focus()
    await page.keyboard.press('Enter')
    await expect(previa).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(linhas.nth(0)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(linhas.nth(1)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(previa).toHaveCount(0)
    await expect(marca).toBeFocused()
    await marca.click()
  } else {
    // no toque: outro toque fora (no título do §) fecha
    await page.getByRole('heading', { level: 1 }).click()
    await expect(previa).toHaveCount(0)
    await marca.click()
  }

  // cada linha leva à sua figura, com a hipótese aberta e a origem do §
  await linhas.nth(1).click()
  await expect(page).toHaveURL(/#\/item\/F200001\?hipotese=HY-900206$/)
  const painel = page.getByRole('dialog', { name: /^Hipótese / })
  await expect(painel).toBeVisible()
  await expect(painel.locator('.painel-hipotese-etiqueta')).toHaveText(/^Iconográfico\s+provável$/)
  await expect(painel).toContainText('zur Testgravur, erfunden')
  if (celular(page)) await page.getByRole('link', { name: 'Voltar (TESTEG § 2)' }).first().waitFor()
  else await expect(page.getByRole('navigation', { name: 'Origem' }).getByRole('link', { name: 'TESTEG § 2' })).toBeVisible()
})

test('a nota de número com três algarismos (§ 3, nota 307): o número não encosta no texto, no alemão e no português', async ({ page }) => {
  if (process.env.SHOTS_DIR && celular(page)) await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  // a medida das notas de um algarismo (§ 2, nota 2): a coluna de sempre, 22 px
  await page.goto('#/paragrafo/TESTEG/2')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEG § 2')
  const colunaDe = (li: import('@playwright/test').Locator) =>
    li.evaluate((el) => {
      const n = el.firstElementChild!.getBoundingClientRect()
      const t = el.lastElementChild!.getBoundingClientRect()
      const r = document.createRange()
      r.selectNodeContents(el.firstElementChild!)
      const numero = r.getBoundingClientRect()
      return { coluna: t.left - el.getBoundingClientRect().left, folga: t.left - numero.right, numero: n.width }
    })
  const pt = page.getByRole('region', { name: 'Português' })
  const dois = await colunaDe(pt.getByRole('list', { name: 'Notas' }).getByRole('listitem').first())
  expect(Math.round(dois.coluna)).toBe(22)

  await page.goto('#/paragrafo/TESTEG/3')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEG § 3')
  const nota = pt.getByRole('list', { name: 'Notas' }).getByRole('listitem')
  await expect(nota).toHaveCount(1)
  await expect(nota.locator(':scope > :first-child')).toHaveText('307')
  const m = await colunaDe(nota)
  // o respiro antes do texto: pelo menos o das notas de dois algarismos «99» (≈ 5 px)
  expect(m.folga).toBeGreaterThanOrEqual(5)
  await nota.scrollIntoViewIfNeeded()
  await capturar(page, 'nota-307-pt')
  const de = await abrirAlemao(page)
  const notaDe = de.getByRole('list', { name: 'Notas' }).getByRole('listitem')
  await expect(notaDe).toContainText('Eine dreistellige Testnummer')
  const mDe = await colunaDe(notaDe)
  expect(mDe.folga).toBeGreaterThanOrEqual(5)
  await notaDe.scrollIntoViewIfNeeded()
  await capturar(page, 'nota-307-de')
})
