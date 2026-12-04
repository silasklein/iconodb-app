import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * A classe do artefato na ficha (pedido do usuário de 04/12/2026): a linha «Classe» com a fonte, o lápis que a troca (um
 * registro `classe` na camada), «no livro: …» depois da troca, a classe escolhida valendo no filtro do mapa, e a volta à do livro.
 */
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}

test('trocar a classe na ficha, vê-la no filtro do mapa e voltar à do livro', async ({ page }, info) => {
  const celular = info.project.name.startsWith('celular')
  await entrar(page)
  await page.goto('#/item/CA00003')
  const ficha = page.getByRole('group', { name: 'Ficha' })
  const linha = ficha.getByTestId('classe-da-ficha')
  await expect(linha).toBeVisible()
  await expect(linha).not.toHaveText('…')
  const antes = (await linha.locator('.item-ficha-sitio-nome > span').first().textContent()) ?? ''
  const nova = antes === 'Pingente' ? 'Joia' : 'Pingente'

  const lapis = linha.getByRole('button', { name: 'Trocar a classe do artefato' })
  await lapis.click()
  const dialogo = page.getByRole('dialog', { name: 'Classe deste objeto' })
  await expect(dialogo).toBeVisible()
  await expect(dialogo.getByRole('radio', { checked: true })).toHaveCount(1)
  await dialogo.getByRole('radio', { name: nova, exact: true }).click()
  await dialogo.getByRole('button', { name: 'Trocar', exact: true }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(linha.locator('.item-ficha-sitio-nome > span').first()).toHaveText(nova)
  await expect(linha.getByText(/^(no livro|na CSSL): /)).toContainText(antes === 'Sem classe' ? 'sem classe' : antes)
  if (celular) {
    const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
    expect(scroll).toBeLessThanOrEqual(janela)
  }

  // o filtro do mapa usa a classe escolhida: o sítio do objeto aparece em «Pingente»/«Joia»
  const codigo = nova === 'Pingente' ? 'pingente' : 'joia'
  await page.goto(`#/sitios?classes=${codigo}`)
  await expect(page.locator('.sitio-linha').first()).toBeVisible()

  // voltar à do livro
  await page.goto('#/item/CA00003')
  await linha.getByRole('button', { name: 'Trocar a classe do artefato' }).click()
  await dialogo.getByRole('button', { name: /^Voltar à classe / }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(linha.locator('.item-ficha-sitio-nome > span').first()).toHaveText(antes)
  await expect(linha.getByText(/^(no livro|na CSSL): /)).toHaveCount(0)
})
