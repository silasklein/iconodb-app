import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Tarefa 23 da Nunn: a leitura do livro em capítulos (tela 1, 1b e 1c) e os títulos das partes do IPIAO (tela 6) no
 * navegador de verdade, nos dois tamanhos, sobre o pacote sintético. O `TESTEN` faz as vezes da Nunn; no `TESTE`, a p. 3 tem
 * dois trechos de partes diferentes. Tudo inventado (repositório público).
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

const semRolagemHorizontal = async (page: Page, tela: string) => {
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll, `rolagem horizontal em ${tela}`).toBeLessThanOrEqual(janela)
}

async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}

const SECAO = '#/ler/TESTEN/trecho/PA-TESTEN-K2.B.III.2-txt-1'
const portugues = (page: Page) => (celular(page) ? page.getByRole('tabpanel') : page.getByRole('region', { name: 'Português' }))

test('a seção (tela 1): a trilha, o título e o da seção, a meta, os links do livro, a nota e ‹ › pelas seções irmãs', async ({ page }) => {
  await entrar(page)
  await page.goto(SECAO)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 2')
  await expect(page.locator('.ler-subtitulo')).toHaveText('2. Figuras-modelo com criança')
  await expect(page.getByTestId('paragrafo-caminho')).toHaveText('TESTEN · 2. As terracotas-modelo › B. Os tipos-modelo › III. Figuras-modelo sentadas')
  await expect(page.getByTestId('ler-meta')).toHaveText('pp. 47–48 · seção 2 de 3 de «III. Figuras-modelo sentadas» · ler do começo')
  await semRolagemHorizontal(page, 'a seção')

  // celular: as abas, o PT primeiro; computador: DE | PT lado a lado
  if (celular(page)) {
    await expect(page.getByRole('tab', { name: 'PT' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('region', { name: 'Alemão' })).toHaveCount(0)
  } else {
    await expect(page.getByRole('region', { name: 'Alemão' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Alemão' }).getByText('TESTEN 2000, pp. 47–48')).toBeVisible()
  }

  // a menção do próprio livro em negrito; a chamada da nota em <sup> leva à nota, que volta à chamada
  const pt = portugues(page)
  const tf = pt.getByRole('button', { name: 'Ver as peças de TESTEN: Tf. 9,1–2 (2 peças)' })
  await expect(tf).toHaveCSS('font-weight', '600')
  await expect(pt.getByRole('link', { name: 'Autorin 2021, 6' })).toHaveAttribute('href', '#/paragrafo/TESTEG/2')
  await pt.getByRole('link', { name: 'nota 1', exact: true }).click()
  await expect(pt.locator('li.paragrafo-nota').first()).toBeFocused()
  await pt.getByRole('link', { name: 'Voltar à chamada da nota 1' }).click()
  await expect(pt.getByRole('link', { name: 'nota 1', exact: true })).toBeFocused()

  // ‹ › pelas seções do capítulo, com os rótulos curtos
  await page.getByRole('navigation', { name: 'Passos vizinhos' }).getByRole('link', { name: 'Seguinte: B. III. 3' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 3')
  await expect(page.locator('.ler-subtitulo')).toHaveText('3. Musterfiguren auf dem Thron')
  await expect(page.locator('.ler-subtitulo')).toHaveAttribute('lang', 'de')
  await page.getByRole('navigation', { name: 'Passos vizinhos' }).getByRole('link', { name: 'Anterior: B. III. 2' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 2')

  // o intervalo abre a folha com as peças dele, e a figura abre a peça
  await portugues(page).getByRole('button', { name: 'Ver as peças de TESTEN: Tf. 9,1–2 (2 peças)' }).click()
  await page.getByRole('dialog', { name: 'TESTEN: Tf. 9,1–2' }).getByRole('link').first().click()
  await expect(page).toHaveURL(/#\/item\//)
})

test('a entrada G (tela 1b) e a sem figura (tela 1c): o título pelo apelido, a meta do bloco, a prancha, a escala e o painel', async ({ page }) => {
  await entrar(page)
  await page.goto('#/ler/TESTEN/entrada/G12')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEN Gl. 12')
  await expect(page.getByTestId('paragrafo-caminho')).toHaveText('TESTEN · 3. A glíptica-modelo › C. Catálogo-modelo › A. I. 1. O primeiro grupo-modelo')
  await expect(page.getByTestId('ler-meta')).toHaveText('p. 118 · entrada 1 de 3 do bloco «A. I. 1» (Gl. 12–13a)')
  await expect(page.locator('.ler-peca-imagem small')).toHaveText('TESTEN Tf. 44,12')
  await expect(portugues(page).locator('.medida-escala')).toHaveText('(prancha 2:1)')
  await expect(portugues(page).getByText(/1,9 × 1,4 × 0,6 cm/)).toBeVisible()
  await semRolagemHorizontal(page, 'a entrada G 12')

  await page.getByRole('navigation', { name: 'Passos vizinhos' }).getByRole('link', { name: 'Seguinte: TESTEN Gl. 13' }).click()
  await page.getByRole('navigation', { name: 'Passos vizinhos' }).getByRole('link', { name: 'Seguinte: TESTEN Gl. 13a' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEN Gl. 13a')
  const painel = page.locator('.ler-peca-sem-figura')
  await expect(painel).toBeVisible()
  await expect(painel).toContainText('Sem figura no livro')
  await expect(painel).toHaveCSS('border-top-style', 'dashed')
  await expect(page.getByRole('link', { name: 'Abrir a ficha completa' })).toBeVisible()
  await semRolagemHorizontal(page, 'a entrada sem figura')
})

test('o IPIAO (tela 6): a parte na trilha e o título dela onde ela começa, no meio da página', async ({ page }) => {
  await entrar(page)
  await page.goto('#/ler/TESTE/trecho/PA-TESTE-I.S.3-txt-1')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTE I, p. 3')
  await expect(page.getByTestId('paragrafo-caminho')).toHaveText('TESTE I · Introdução geral de teste › II. Sobre a história de teste')
  await expect(portugues(page).getByRole('heading', { level: 2, name: '2. A ordem dos grupos' })).toBeVisible()
  if (celular(page)) {
    await page.getByRole('tab', { name: 'DE' }).click()
    await expect(page.getByRole('tabpanel').getByRole('heading', { level: 2, name: '2. Die Gruppenordnung' })).toBeVisible()
  } else {
    // o título fica na mesma linha da grade nas duas línguas
    const de = page.getByRole('region', { name: 'Alemão' }).getByRole('heading', { level: 2, name: '2. Die Gruppenordnung' })
    const em = page.getByRole('region', { name: 'Português' }).getByRole('heading', { level: 2, name: '2. A ordem dos grupos' })
    const [a, b] = await Promise.all([de.boundingBox(), em.boundingBox()])
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2)
  }
  await semRolagemHorizontal(page, 'a p. 3 do TESTE I')
})
