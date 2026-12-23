import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Passo 2 do plano geral (aprovado em 23/12/2026), no navegador de verdade e nos dois tamanhos, sobre o pacote sintético: o intervalo
 * citado no texto de um livro («(1–3)») é um link só, na linha do texto, que abre a folha com as figuras de todas as peças; e cada
 * peça diz onde é citada, contando os intervalos. Tudo inventado (repositório público).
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

test('o intervalo no texto do livro abre a folha com todas as peças, e a peça do meio diz que é citada ali', async ({ page }) => {
  await entrar(page)
  await page.goto('#/ler/TESTE/trecho/PA-TESTE-I.S.9-ovw-1')
  await expect(page.getByRole('heading', { level: 1, name: 'TESTE I, p. 9' })).toBeVisible()
  const intervalo = page.getByRole('button', { name: 'Ver as peças de TESTE I: 1–3 (3 peças)' }).first()
  await expect(intervalo).toHaveText('1–3')
  // corre na linha do texto, colado ao parêntese
  expect(await intervalo.evaluate((el) => getComputedStyle(el).display)).toBe('inline')

  await intervalo.click()
  const folha = page.getByRole('dialog', { name: 'TESTE I: 1–3' })
  const pecas = folha.getByRole('link')
  await expect(pecas).toHaveCount(3)
  await expect(pecas.nth(1)).toContainText('CA00002')
  await expect(folha.getByRole('button', { name: 'Comparar todos' })).toBeVisible()
  await expect(folha).toBeInViewport()
  await semRolagemHorizontal(page, 'a folha do intervalo')
  await page.keyboard.press('Escape')
  await expect(folha).toHaveCount(0)
  await expect(intervalo).toBeFocused()
  // também pelo teclado: Espaço abre, como num botão
  await page.keyboard.press('Space')
  await folha.getByRole('link', { name: /CA00002/ }).click()
  await expect(page).toHaveURL(/#\/item\/CA00002$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // a peça 2 não tem o número dela no texto: está dentro de «1–3»
  const citada = page.getByRole('group', { name: 'Onde a peça é citada' })
  if (celular(page)) {
    await expect(citada.getByRole('listitem')).toHaveCount(0)
    await citada.getByRole('button', { name: 'Citada em 1 lugar' }).click()
  }
  const lugar = citada.getByRole('listitem')
  await expect(lugar).toHaveCount(1)
  await expect(lugar).toContainText('TESTE I · p. 9')
  await expect(lugar.locator('.discutida-fig')).toHaveText('1–3')
  await semRolagemHorizontal(page, 'a peça com «Citada em»')
  await lugar.getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1, name: 'TESTE I, p. 9' })).toBeVisible()
})
