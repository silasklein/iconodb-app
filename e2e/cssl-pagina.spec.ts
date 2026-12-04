import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * A CSSL integrada à página do objeto (auditoria e plano de 29/11/2026, fase 1), no navegador de verdade, nos dois tamanhos e
 * com movimento reduzido, sobre o pacote sintético (tudo inventado; repositório público):
 * - a cabeça diz «CSSL Teste-CSSL 1», com o DOI; a ligação a confirmar mostra o motivo ao receber o foco (dica real);
 * - a descrição é uma voz, depois da voz do livro, e não leva o marcador de seleção para hipótese;
 * - a ficha traz os dados da CSSL com a marca (no celular, Achado e Tipo atrás de «Mais dados da ficha»);
 * - a Bibliografia tem a citação da CSSL e «Fontes e licenças»; não há mais acordeão «CSSL»;
 * - nada rola na horizontal.
 */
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

test('a peça com CSSL (PE00005): cabeça, voz, ficha e bibliografia integradas; sem acordeão «CSSL»', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/PE00005')

  const cabeca = page.getByTestId('numeros-nas-fontes')
  await expect(cabeca).toContainText('CSSL Teste-CSSL 1')
  await expect(cabeca.getByRole('link', { name: 'Teste-CSSL 1' })).toHaveAttribute('href', 'https://doi.org/10.0000/teste-1')

  const leituras = page.getByRole('region', { name: 'Leituras' })
  const voz = leituras.getByRole('group', { name: 'CSSL Teste-CSSL 1' })
  await expect(voz).toContainText('Um leão-de-teste com prova e a deusa (Teste 1).')
  await expect(voz.locator('[data-trecho-fonte]')).toHaveCount(0)

  // Sítio, Data e Medidas à vista; Achado, Tipo e Acervo começam fechados em «Mais dados da ficha» (29/11), nos dois tamanhos
  const ficha = page.getByRole('group', { name: 'Ficha', exact: true })
  await expect(ficha.getByRole('term')).toHaveText(['Sítio', 'Classe', 'Data', 'Medidas'])
  await expect(ficha).toContainText('Tell Probe Teste CSSL')
  await expect(ficha).toContainText('MB II B (teste) CSSL')
  const mais = page.getByRole('button', { name: 'Mais dados da ficha (3)' })
  await expect(mais).toHaveAttribute('aria-expanded', 'false')
  // fechado, o grupo não aparece (o `hidden` vence o display da ficha)
  await expect(page.locator('.ficha-mais-lista')).toBeHidden()
  await mais.click()
  await expect(page.locator('.ficha-mais-lista')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Mais dados', exact: true })).toContainText('Tomb teste 1. CSSL')

  await expect(page.getByRole('button', { name: /^CSSL/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Bibliografia/ }).click()
  const bibliografia = page.getByRole('region', { name: 'Bibliografia' })
  await expect(bibliografia.getByRole('link', { name: 'Obra Teste 2030' })).toHaveAttribute('href', /#\/obra\/BIB-990001$/)
  await expect(bibliografia.getByRole('heading', { name: 'Fontes e licenças' })).toBeVisible()
  await expect(bibliografia).toContainText('Dados: CC BY-NC 4.0; imagens: CC BY-NC-ND 4.0')
  await semRolagemHorizontal(page, 'a peça com CSSL')
})

test('a ligação a confirmar (PE00006): a dica com o motivo aparece com o foco do teclado', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/PE00006')
  const marca = page.getByTestId('numeros-nas-fontes').getByText('ligação a confirmar')
  await expect(marca).toHaveAttribute('data-tip', 'inventado')
  // pelo teclado (o foco visível): do link do DOI, Tab vai à marca
  await page.getByTestId('numeros-nas-fontes').getByRole('link', { name: 'Teste-CSSL 3' }).focus()
  await page.keyboard.press('Tab')
  await expect(marca).toBeFocused()
  const dica = await marca.evaluate((e) => getComputedStyle(e, '::after').display)
  expect(dica).toBe('block')
  await semRolagemHorizontal(page, 'a ligação a confirmar')
})

test('a imagem da CSSL (F200002): o texto alternativo e a legenda dizem o registro e a vista', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/F200002')
  const painel = page.getByRole('region', { name: 'Imagem' }).first()
  await expect(painel.getByRole('img', { name: 'Imagem 1 de F200002: CSSL Teste-CSSL 2, desenho da base, invertida' })).toBeVisible()
  await expect(painel).toContainText('desenho da base · © Teste/OBO · CSSL, Teste-CSSL 2 · CC BY-NC-ND 4.0')
  await expect(page.getByText('Nenhuma fonte tem texto sobre este objeto.')).toHaveCount(0)
  await semRolagemHorizontal(page, 'a imagem da CSSL')
})
