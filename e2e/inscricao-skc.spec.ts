import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { pacoteComNomes } from '../tests/suporte/csslComNomes'
import { expect, test } from './fixtures'

/**
 * A inscrição e os nomes de um objeto SKC no navegador de verdade, nos dois tamanhos (04/12/2026): criar o objeto, escrever a
 * transliteração (vira SBL e dá o hebraico), escolher um nome do glossário (o elemento proposto) e ver as linhas na ficha;
 * nada rola na horizontal.
 */
const semRolagemHorizontal = async (page: Page, tela: string) => {
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll, `rolagem horizontal em ${tela}`).toBeLessThanOrEqual(janela)
}

let pacote: { raiz: string; limpar: () => void }
test.beforeAll(() => {
  pacote = pacoteComNomes()
})
test.afterAll(() => pacote.limpar())
test.beforeEach(({ dropbox }) => {
  for (const a of ['comum.sqlite', 'cssl.sqlite', 'busca.sqlite', 'manifest.json']) dropbox.pacoteTrocado.set(`nucleo/${a}`, readFileSync(join(pacote.raiz, 'nucleo', a)))
})

test('a inscrição e um nome num objeto SKC: o formulário e a ficha', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
  await page.goto('#/objeto/novo')
  await page.getByLabel('Tipo e descrição curta').fill('Selo escaraboide. Calcário.')
  await page.getByRole('radiogroup', { name: 'Período' }).getByRole('radio', { name: /Calcolítico/ }).click()
  await page.getByRole('button', { name: /Salvar objeto/ }).first().click()
  await expect(page).toHaveURL(/#\/item\/OB-[a-z0-9]{8}-\d+/)

  await page.getByRole('button', { name: 'Editar a ficha' }).click()
  const editar = page.getByRole('region', { name: 'Editar a ficha' })
  const tr = editar.getByLabel(/^Transliteração/)
  await tr.fill('lgmrjhw bn špn')
  expect(await tr.evaluate((e) => getComputedStyle(e).fontStyle)).toBe('italic')
  await tr.blur()
  await expect(tr).toHaveValue('lgmryhw bn špn')
  await expect(editar.getByLabel('Hebraico')).toHaveValue('לגמריהו בן שפן')
  await editar.getByRole('button', { name: 'Acrescentar nome' }).click()
  const nome = editar.getByRole('group', { name: 'Nome 1' })
  await nome.getByRole('combobox', { name: 'Nome' }).fill('Gemar')
  await nome.getByRole('option', { name: /Gemarias/ }).click()
  await expect(nome.getByLabel('Elemento teofórico')).toHaveValue('GL-990110')
  await semRolagemHorizontal(page, 'o formulário da inscrição')
  await editar.getByRole('button', { name: 'Pronto' }).click()

  const ficha = page.getByRole('group', { name: 'Ficha', exact: true })
  await expect(ficha.getByText('לגמריהו בן שפן')).toHaveAttribute('dir', 'rtl')
  await expect(ficha.getByRole('link', { name: 'Gemarias' })).toBeVisible()
  await semRolagemHorizontal(page, 'a ficha com a inscrição')
})
