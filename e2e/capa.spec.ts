import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * A capa do Início e a da coleção levam à peça que mostram, com um toque em qualquer ponto da imagem (23/12/2026: no iPhone o bloco
 * do texto, transparente, ficava por cima da capa do Início e recebia o toque). O toque é dado na posição da tela, não no elemento.
 */
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click({ timeout: 600_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible({ timeout: 180_000 })
}

/** Quem recebe o toque no centro e perto dos quatro cantos da capa. */
async function quemRecebe(page: Page, capa: Locator) {
  const c = (await capa.boundingBox())!
  const pontos = [0.5, 0.1, 0.9].flatMap((x) => [0.5, 0.06, 0.94].map((y) => [c.x + c.width * x, c.y + c.height * y]))
  return page.evaluate((ps) => ps.map(([x, y]) => document.elementFromPoint(x!, y!)?.closest('a')?.getAttribute('aria-label') ?? 'outro'), pontos)
}

async function tocarNoCentro(page: Page, capa: Locator) {
  const c = (await capa.boundingBox())!
  const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
  if ((page.viewportSize()?.width ?? 0) < 768) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

test('a capa do Início abre a peça, com um toque em qualquer ponto dela', async ({ page }) => {
  await entrar(page)
  const capa = page.getByRole('link', { name: 'Abrir a peça da imagem' })
  await expect(capa).toBeVisible()
  expect(new Set(await quemRecebe(page, capa))).toEqual(new Set(['Abrir a peça da imagem']))
  await tocarNoCentro(page, capa)
  await expect(page).toHaveURL(/#\/item\//)
})

test('no celular com a barra de estado por cima, a capa continua depois do cabeçalho', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 768, 'só o celular')
  await entrar(page)
  const topo = (await page.locator('.inicio-topo').boundingBox())!
  const capa = (await page.locator('.inicio-capa').boundingBox())!
  const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  expect(capa.y).toBeGreaterThanOrEqual(topo.y + topo.height)
  expect(titulo.y).toBeGreaterThanOrEqual(capa.y + capa.height)
})

test('a capa da coleção abre a peça, com um toque em qualquer ponto dela', async ({ page }) => {
  await entrar(page)
  await page.goto('#/grupo/GR-TESTE-I-02')
  const capa = page.getByRole('link', { name: 'Abrir a peça da imagem' })
  await expect(capa).toBeVisible()
  expect(new Set(await quemRecebe(page, capa))).toEqual(new Set(['Abrir a peça da imagem']))
  await tocarNoCentro(page, capa)
  await expect(page).toHaveURL(/#\/item\//)
})
