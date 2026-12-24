import { expect, test } from './fixtures'

/**
 * Conferir por peso (plano 6) e os ícones com o nome (plano 3), 24/12/2026: um verbete por vez, ✓ aprova, o desfazer traz de volta,
 * → deixa para depois; no celular, segurar o dedo num ícone mostra o nome dele e não aciona o botão. Tudo inventado (TESTE).
 */
test('conferir por peso: aprovar, desfazer e deixar para depois; nada passa da largura', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await page.goto('#/revisao')
  await page.getByRole('link', { name: /^Verbetes a revisar/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Conferir por peso' })).toBeVisible()
  const termo = page.getByRole('article').getByRole('heading', { level: 2 })
  await expect(page.getByRole('article').getByRole('link').first()).toBeVisible()
  const primeiro = (await termo.textContent())!

  await page.getByRole('button', { name: `Está certo: ${primeiro}` }).click()
  await expect(termo).not.toHaveText(primeiro)
  await page.getByRole('button', { name: 'Desfazer a última aprovação' }).click()
  await expect(termo).toHaveText(primeiro)

  await page.getByRole('button', { name: 'Deixar para depois' }).click()
  await expect(termo).not.toHaveText(primeiro)
  const segundo = (await termo.textContent())!
  // abrir o verbete para corrigir e voltar: a fila está onde estava
  await page.getByRole('link', { name: `Abrir e corrigir: ${segundo}` }).click()
  await expect(page.getByRole('button', { name: 'Editar o verbete' })).toBeVisible()
  await page.goBack()
  await expect(termo).toHaveText(segundo)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  for (const b of await page.getByRole('toolbar', { name: 'Decidir' }).locator('a, button').all()) {
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
})

test('no celular, segurar o dedo num ícone mostra o nome dele, sem acionar o botão', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 768, 'no computador o nome aparece com o mouse')
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await page.goto('#/verbete/GL-900001')
  const lapis = page.getByRole('button', { name: 'Editar o verbete' })
  await expect(lapis).toBeVisible()
  const dica = () => lapis.evaluate((el) => getComputedStyle(el, '::after').display)
  await lapis.dispatchEvent('pointerdown', { pointerType: 'touch' })
  await expect.poll(dica).toBe('block')
  await lapis.dispatchEvent('pointerup', { pointerType: 'touch' })
  await lapis.dispatchEvent('click')
  await expect(lapis).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(dica).toBe('none')
})
