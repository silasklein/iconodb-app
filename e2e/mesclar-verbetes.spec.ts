import type { Page } from '@playwright/test'
import { expect, test, abrirSanfona } from './fixtures'

/**
 * Mesclar verbetes do glossário no navegador de verdade (04/12/2026), nos dois tamanhos: a caixa «Mesclar com outro
 * verbete…» na página, «Qual fica?», o que ficou com «Mesclado aqui» e o desfazer; a lista sem o que saiu; nada rola na
 * horizontal.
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

test('mesclar «estrela de prova» em «figura denteada», ver a lista e desfazer', async ({ page }, info) => {
  await entrar(page)
  await page.goto('#/verbete/GL-900008')
  await expect(page.getByRole('heading', { name: 'estrela de prova', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Mesclar com outro verbete', exact: true }).click()
  await page.getByRole('combobox', { name: 'Com qual verbete?' }).fill('figura')
  await page.getByRole('option', { name: /^figura denteada/ }).click()
  const caixa = page.getByRole('group', { name: 'Mesclar estrela de prova e figura denteada' })
  await expect(caixa.getByRole('radio', { name: /figura denteada/ })).toBeChecked()
  await semRolagemHorizontal(page, 'caixa')
  await caixa.screenshot({ path: info.outputPath('caixa.png') })
  await caixa.getByRole('button', { name: 'Mesclar' }).click()
  await expect(page.getByRole('heading', { name: 'figura denteada', exact: true })).toBeVisible()
  await expect(page.getByText('figura denteada e estrela de prova agora são um só.')).toBeVisible()
  const linha = page.getByText('Mesclado aqui').locator('..')
  await expect(linha).toContainText('estrela de prova(dos livros)· GL-900008desfazer')
  await page.screenshot({ path: info.outputPath('pagina.png'), fullPage: true })
  await semRolagemHorizontal(page, 'página')

  await page.goto('#/glossario?ver=az')
  await expect(page.locator('[data-verbete="GL-900002"]')).toBeVisible()
  await expect(page.locator('[data-verbete="GL-900008"]')).toHaveCount(0)

  await page.goto('#/verbete/GL-900002')
  await abrirSanfona(page, 'Dados do verbete')
  await page.getByRole('button', { name: 'Desfazer a mescla de estrela de prova' }).click()
  await page.getByRole('group', { name: 'Desfazer a mescla de estrela de prova?' }).getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByText('«estrela de prova» voltou ao glossário.')).toBeVisible()
  await page.goto('#/glossario?ver=az')
  await expect(page.locator('[data-verbete="GL-900008"]')).toBeVisible()
})
