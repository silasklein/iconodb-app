import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const semRolagemHorizontal = async (page: Page, tela: string) => {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(sobra, `rolagem horizontal: ${tela}`).toBeLessThanOrEqual(0)
}

/**
 * A busca avançada (aprovada em 25/12/2026, 23:58) no navegador de verdade, sobre o pacote sintético: o ícone dos filtros
 * abre todos os objetos sem palavra nenhuma; um motivo reduz a lista; a busca é guardada com um nome, volta depois de
 * recarregar o app e refaz o resultado; no celular, «Voltar» vai do resultado à lista de filtros (com os
 * filtros dela) e à abertura.
 */
test('filtrar sem palavra, guardar a busca e abri-la de novo', async ({ page }) => {
  const cel = (page.viewportSize()?.width ?? 0) < 768
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()

  await page.getByRole('button', { name: 'Filtrar os objetos' }).click()
  await expect(page.getByText(/^14 objetos/).first()).toBeVisible()
  await semRolagemHorizontal(page, 'os filtros')

  if (cel) await page.getByRole('button', { name: 'Motivos' }).click()
  await page.getByRole('searchbox', { name: 'Procurar um motivo' }).fill('leao')
  await page.getByRole('button', { name: 'Com leão-de-teste', exact: true }).click()
  if (cel) {
    await semRolagemHorizontal(page, 'os motivos')
    await page.getByRole('button', { name: 'Ver 3 objetos' }).click()
  }
  await expect(page.getByRole('heading', { name: '3 objetos' })).toBeVisible()
  await expect(page).toHaveURL(/motivo=GL-/)
  await expect(page.getByRole('button', { name: 'Filtros: 1 escolhido' })).toBeVisible()
  await semRolagemHorizontal(page, 'o resultado')

  await page.getByRole('button', { name: 'Guardar esta busca' }).click()
  await page.getByRole('textbox', { name: 'Nome da busca' }).fill('Leões de teste')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Nome da busca' })).toHaveCount(0)

  // fica no aparelho: depois de recarregar, a busca guardada refaz o resultado
  await page.goto('#/')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
  await page.getByRole('button', { name: 'Filtrar os objetos' }).click()
  await page.getByRole('link', { name: /Leões de teste/ }).click()
  await expect(page.getByRole('heading', { name: '3 objetos' })).toBeVisible()

  if (cel) {
    // a lista fica com os filtros da busca que se abriu, para ajustá-los
    await page.goBack()
    await expect(page.getByText('3 de 14').first()).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
  }
})
