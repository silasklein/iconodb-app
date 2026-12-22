import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * A ordem das imagens de um objeto (pedido do usuário de 27/11/2026), no navegador de verdade e nos dois tamanhos: no
 * item CA00001 (o desenho e a foto do livro sintético), «Ordenar as imagens» abre a lista; arrastar (computador) ou
 * «Pôr em primeiro» (celular) põe a foto em primeiro; a escolha fica depois de recarregar (a camada do usuário, no
 * IndexedDB), e o item abre nela; «Ordem padrão» desfaz. Com SHOTS_DIR definido, guarda capturas da tela nessa pasta.
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768
async function foto(page: Page, nome: string) {
  const pasta = process.env.SHOTS_DIR
  if (!pasta) return
  mkdirSync(pasta, { recursive: true })
  await page.screenshot({ path: join(pasta, `${nome}-${page.viewportSize()?.width ?? 0}.png`), fullPage: false })
}
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}
const painel = (page: Page) => page.getByRole('region', { name: 'Imagem' }).first()
const nomes = (page: Page) =>
  page
    .getByRole('list', { name: 'Imagens do objeto, na ordem' })
    .locator('.ordem-imagens-nome')
    .evaluateAll((els) => els.map((el) => (el.textContent ?? '').replace(/^\d+\s*/, '')))

test('ordenar as imagens: a foto em primeiro, guardada depois de recarregar; «Ordem padrão» desfaz', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/CA00001')
  await expect(painel(page).getByText('1 / 2')).toBeVisible()
  await painel(page).getByRole('button', { name: 'Ordenar as imagens' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Ordenar as imagens de CA00001' })
  await expect(dialogo).toBeVisible()
  await expect.poll(() => nomes(page)).toEqual(['Desenho do livro', 'Foto do livro'])
  await expect(dialogo.locator('img.miniatura-imagem').first()).toBeVisible()
  await foto(page, 'ordem-1-lista')

  if (celular(page)) {
    await dialogo.getByRole('button', { name: 'Pôr em primeiro' }).tap()
  } else {
    // arrastar a foto pelo puxador para cima do desenho (eventos de ponteiro, mouse)
    const puxador = dialogo.getByRole('button', { name: 'Mover Foto do livro', exact: true })
    const alvo = dialogo.getByRole('listitem').first()
    const de = (await puxador.boundingBox())!
    const para = (await alvo.boundingBox())!
    await page.mouse.move(de.x + de.width / 2, de.y + de.height / 2)
    await page.mouse.down()
    await page.mouse.move(de.x + de.width / 2, para.y + 6, { steps: 8 })
    await page.mouse.up()
  }
  await expect.poll(() => nomes(page)).toEqual(['Foto do livro', 'Desenho do livro'])
  await expect(dialogo.getByRole('button', { name: 'Ordem padrão' })).toBeVisible()
  await foto(page, 'ordem-2-mudada')
  await dialogo.getByRole('button', { name: 'Concluir' }).click()
  await expect(dialogo).toBeHidden()
  await expect(painel(page).getByRole('button', { name: 'Ordenar as imagens' })).toBeFocused()

  // recarregar: o item abre na foto (a primeira da ordem), sem o desenho invertido
  await page.reload()
  await expect(painel(page).getByText('1 / 2')).toBeVisible()
  await expect(painel(page).getByRole('img', { name: 'Imagem 1 de CA00001' })).toBeVisible()
  await painel(page).getByRole('button', { name: 'Ordenar as imagens' }).click()
  await expect.poll(() => nomes(page)).toEqual(['Foto do livro', 'Desenho do livro'])
  await dialogo.getByRole('button', { name: 'Ordem padrão' }).click()
  await expect.poll(() => nomes(page)).toEqual(['Desenho do livro', 'Foto do livro'])
  await expect(dialogo.getByRole('button', { name: 'Ordem padrão' })).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(dialogo).toBeHidden()
  // a vista fica na imagem que estava à vista (a foto, agora a 2ª); ao reabrir, o item começa no desenho
  await expect(painel(page).getByText('2 / 2')).toBeVisible()
  await page.reload()
  await expect(painel(page).getByRole('img', { name: 'Imagem 1 de CA00001, invertida' })).toBeVisible()
})
