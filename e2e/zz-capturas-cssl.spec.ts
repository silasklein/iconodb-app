import { expect, test } from './fixtures'

const SAIDA = process.env.ICONODB_CAPTURAS
test.skip(!process.env.ICONODB_PACOTE_E2E || !SAIDA, 'só local')
test.setTimeout(900_000)

test('capturas: CSSL como livro e Glossário em ordem alfabética', async ({ page }) => {
  const celular = (page.viewportSize()?.width ?? 0) < 768
  const largura = celular ? 'celular' : 'computador'
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click({ timeout: 600_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible({ timeout: 180_000 })
  const foto = (nome: string) => page.screenshot({ path: `${SAIDA}/${nome}-${largura}.png` })
  await page.goto('#/colecoes?obra=CSSL')
  await expect(page.getByRole('region', { name: 'Sítios de CSSL' })).toBeVisible({ timeout: 240_000 })
  await page.waitForTimeout(3000)
  await foto('cssl-colecoes')
  await page.getByRole('link', { name: /Ler o livro/ }).first().click()
  await expect(page.getByRole('navigation', { name: 'Posição no grupo' })).toBeVisible({ timeout: 240_000 })
  await page.waitForTimeout(2500)
  await foto('cssl-peca-1')
  // até o fim do primeiro sítio e um passo além
  const nav = page.getByRole('navigation', { name: 'Posição no grupo' })
  const texto = (await nav.locator('.item-posicao-n').textContent({ timeout: 60_000 })) ?? ''
  const total = Number(texto.split('/')[1]?.trim() ?? '1')
  for (let i = 1; i < total; i++) {
    await nav.getByRole('link', { name: /^Próximo/ }).click()
    await expect(nav.locator('.item-posicao-n')).toHaveText(`${i + 1} / ${total}`, { timeout: 60_000 })
  }
  const primeiroSitio = (await nav.locator('.item-posicao-rotulo').textContent()) ?? ''
  await nav.getByRole('link', { name: /^Próximo/ }).click()
  await expect(nav.locator('.item-posicao-rotulo')).not.toHaveText(primeiroSitio, { timeout: 60_000 })
  await expect(nav.locator('.item-posicao-n')).toHaveText(/^1 \//, { timeout: 60_000 })
  await page.waitForTimeout(1500)
  await foto('cssl-peca-sitio-seguinte')
  // e de volta
  await nav.getByRole('link', { name: /^Anterior/ }).click()
  await expect(nav.locator('.item-posicao-rotulo')).toHaveText(primeiroSitio, { timeout: 60_000 })
  await page.goto('#/glossario?ver=facetas')
  await expect(page.getByRole('heading', { level: 2, name: 'Faceta' })).toBeVisible({ timeout: 240_000 })
  await page.getByRole('button', { name: /^Seres/ }).click()
  await page.getByRole('button', { name: /^híbridos e míticos/ }).click()
  await page.waitForTimeout(800)
  await foto('glossario-alfabetico')
})
