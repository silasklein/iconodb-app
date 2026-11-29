import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * O filtro de período dos Sítios (pedido do usuário de 29/11/2026) no navegador de verdade, nos dois tamanhos, sobre o pacote
 * sintético: a faixa «Período» recolhida, as siglas com a dica, o filtro na lista e no mapa, o «n/total», o endereço, o
 * teclado e o «Limpar filtro». O filtro de região continua como era.
 */
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}
const linhas = (page: Page) => page.locator('.sitio-linha')

test('o filtro de período: faixa recolhida, siglas, lista, endereço e «Limpar filtro»', async ({ page }, info) => {
  const celular = info.project.name.startsWith('celular')
  await entrar(page)
  await page.goto('#/sitios')
  await expect(linhas(page)).toHaveCount(10)
  const faixa = page.getByRole('button', { name: 'Período', exact: true })
  await expect(faixa).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('group', { name: 'Filtrar por período' })).toBeHidden()
  // o teclado abre a faixa
  await faixa.focus()
  await page.keyboard.press('Enter')
  await expect(faixa).toHaveAttribute('aria-expanded', 'true')
  const grupo = page.getByRole('group', { name: 'Filtrar por período' })
  await expect(grupo).toBeVisible()
  const f2 = grupo.getByRole('button', { name: 'Ferro II, 2 sítios' })
  await expect(f2).toHaveText(/^F2\s*2$/)
  await f2.click()
  await expect(f2).toHaveAttribute('aria-pressed', 'true')
  await expect(linhas(page)).toHaveCount(2)
  await expect(page).toHaveURL(/periodos=F2/)
  await expect(page.locator('.sitio-linha[data-sitio="TESTE-2"] .lista-n')).toHaveText(/^1\/4/)
  await expect(page.getByRole('status').filter({ hasText: '2 sítios' })).toBeVisible()
  // as regiões continuam: cruzam com o período
  await expect(page.getByRole('group', { name: 'Filtrar por região' })).toBeVisible()
  if (!celular) {
    // o mapa mostra só os pontos dos sítios filtrados
    const mapa = page.getByRole('group', { name: 'Mapa dos sítios' })
    await expect(mapa).toBeVisible()
    await expect(mapa.getByRole('button', { name: /^Tell Probe Teste/ })).toHaveCount(1)
    await expect(mapa.getByRole('button', { name: /^Maḥteṣ Teste/ })).toHaveCount(0)
  }
  // fechada, a faixa diz o marcado
  const fechar = page.getByRole('button', { name: 'Período: Ferro II' })
  await fechar.click()
  await expect(fechar).toHaveText(/Período · F2/)
  // o endereço guarda o filtro
  await page.reload()
  await expect(linhas(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Limpar filtro' }).click()
  await expect(linhas(page)).toHaveCount(10)
  await expect(page).not.toHaveURL(/periodos=/)
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll).toBeLessThanOrEqual(janela)
})
