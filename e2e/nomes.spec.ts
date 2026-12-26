import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { pacoteComNomes } from '../tests/suporte/csslComNomes'
import { expect, test } from './fixtures'

/**
 * A camada dos nomes no navegador de verdade, nos dois tamanhos, sobre o pacote sintético com os nomes (tudo inventado):
 * - a ficha do objeto com Inscrição, Dono e Pai à vista, o hebraico da direita para a esquerda e a transliteração em itálico;
 * - o nome leva ao verbete («Nome pessoal»), o elemento ao verbete dele, com os nomes;
 * - a busca por «Javé» acha o objeto pelo nome em -yhw, com os filtros «Nome na inscrição» e «Elemento teofórico»;
 * - nada rola na horizontal.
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

let pacote: { raiz: string; limpar: () => void }
test.beforeAll(() => {
  pacote = pacoteComNomes()
})
test.afterAll(() => pacote.limpar())
test.beforeEach(({ dropbox }) => {
  for (const a of ['comum.sqlite', 'cssl.sqlite', 'busca.sqlite', 'manifest.json']) dropbox.pacoteTrocado.set(`nucleo/${a}`, readFileSync(join(pacote.raiz, 'nucleo', a)))
})

test('a ficha com a inscrição e os nomes; o nome leva ao verbete, o elemento aos nomes', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/PE00005')
  const ficha = page.getByRole('group', { name: 'Ficha', exact: true })
  await expect(ficha.getByRole('term')).toHaveText(['Sítio', 'Classe', 'Data', 'Medidas', 'Inscrição', 'Dono', 'Pai'])
  const he = ficha.getByText('לגמריהו / <ב>ן שפן')
  await expect(he).toHaveAttribute('dir', 'rtl')
  const tr = ficha.getByText('lgmryhw / <b>n špn')
  expect(await tr.evaluate((e) => getComputedStyle(e).fontStyle)).toBe('italic')
  await semRolagemHorizontal(page, 'a ficha com os nomes')

  await ficha.getByRole('link', { name: 'Gemarias' }).click()
  await expect(page.getByText(/^Nome pessoal ·/).first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Dados do verbete' }).first()).toContainText('5 óstracos (Arad ×3, Jerusalém, Laquis)')
  await semRolagemHorizontal(page, 'o verbete do nome')

  await page.goto('#/verbete/GL-990110')
  await expect(page.getByRole('region', { name: 'Nomes pessoais com este elemento' }).first().getByRole('link', { name: /Gemarias/ })).toBeVisible()
})

test('a busca por «Javé» acha o objeto pelo nome em -yhw, com os filtros novos', async ({ page }) => {
  await entrar(page)
  await page.goto('#/busca?q=Jav%C3%A9')
  await expect(page.getByRole('link', { name: /PE00005/ }).first()).toBeVisible()
  const telaPequena = (page.viewportSize()?.width ?? 0) < 768
  // busca avançada (26/12/2026): os dois filtros ficam no grupo «Inscrição» (no celular, atrás do ícone do campo)
  if (telaPequena) await page.getByRole('button', { name: 'Filtrar os objetos' }).click()
  const inscricao = page.getByRole('button', { name: /^Inscrição/ }).first()
  if ((await inscricao.getAttribute('aria-expanded')) !== 'true') await inscricao.click()
  await expect(page.getByText('Nome na inscrição').first()).toBeVisible()
  await expect(page.getByText('Elemento teofórico').first()).toBeVisible()
  await semRolagemHorizontal(page, 'a busca pelo nome')
})
