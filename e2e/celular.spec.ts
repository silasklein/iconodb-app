import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * O celular depois do plano 2 (22/12/2026, navegação A): o Menu em toda tela, com as cinco seções; a imagem da peça logo depois
 * do título, dentro da primeira tela; o topo com os oito ícones sem rolagem de lado, também num aparelho mais estreito; e a
 * certeza à vista (plano 1) no verbete. Tudo inventado (repositório público).
 */
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}
const rolagem = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

const TELAS = [
  '#/',
  '#/colecoes',
  '#/colecoes?vista=periodos',
  '#/colecoes?obra=SKC',
  '#/colecoes?obra=TESTE-I',
  '#/grupo/GR-TESTE-I-01',
  '#/item/CA00001',
  '#/item/F200001',
  '#/item/PE00006',
  '#/ler/TESTE/entrada/2',
  '#/paragrafo/TESTEG/2',
  '#/glossario',
  '#/verbete/GL-900001',
  '#/sitios',
  '#/sitio/TESTE-1',
  '#/bibliografia',
  '#/revisao',
  '#/busca?q=leão',
  '#/notas',
  '#/comparar',
  '#/copias',
  '#/excluidos',
  '#/atalhos',
  '#/sincronizacao',
  '#/objeto/novo',
]

test.beforeEach(({ page }) => test.skip((page.viewportSize()?.width ?? 0) >= 768, 'só o celular'))

test('o Menu está em toda tela, sem rolagem de lado em 375 nem em 360 px', async ({ page }) => {
  test.setTimeout(180_000)
  await entrar(page)
  for (const largura of [375, 360]) {
    await page.setViewportSize({ width: largura, height: 812 })
    for (const tela of TELAS) {
      await page.goto(tela)
      const menu = page.getByRole('button', { name: 'Abrir o menu' })
      await expect(menu, `o Menu em ${tela}`).toHaveCount(1)
      await expect(menu).toBeInViewport()
      const caixa = (await menu.boundingBox())!
      expect(caixa.width, `o alvo do Menu em ${tela}`).toBeGreaterThanOrEqual(largura === 375 ? 44 : 40)
      expect(caixa.x + caixa.width, `o Menu dentro da tela em ${tela}`).toBeLessThanOrEqual(largura)
      expect(await rolagem(page), `rolagem de lado em ${tela} (${largura} px)`).toBeLessThanOrEqual(0)
    }
  }
})

test('da peça a outra seção pelo Menu, sem passar pelo Início', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/CA00001')
  await page.getByRole('button', { name: 'Abrir o menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await expect(menu.locator('.menu-secao')).toHaveText(['Coleções', 'Glossário', 'Sítios', 'Bibliografia', 'Bíblia', 'Revisão'])
  await expect(menu.getByRole('button', { name: 'Salvar e sincronizar' })).toBeInViewport()
  await menu.getByRole('link', { name: 'Glossário' }).click()
  await expect(menu).toHaveCount(0)
  await expect(page).toHaveURL(/#\/glossario$/)
  await page.getByRole('button', { name: 'Abrir o menu' }).click()
  await expect(menu.getByRole('link', { name: 'Glossário' })).toHaveAttribute('aria-current', 'page')
})

test('a imagem da peça vem logo depois do título, dentro da primeira tela; a ficha e «No livro» embaixo', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/CA00001')
  const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  const painel = (await page.locator('.imagem-item-painel').boundingBox())!
  const ficha = (await page.getByRole('group', { name: 'Ficha' }).first().boundingBox())!
  const noLivro = (await page.getByRole('region', { name: 'No livro' }).boundingBox())!
  expect(painel.y).toBeGreaterThan(titulo.y)
  expect(painel.y, 'a imagem começa na metade de cima da tela').toBeLessThan(812 / 2)
  expect(ficha.y).toBeGreaterThan(painel.y + painel.height)
  expect(noLivro.y).toBeGreaterThan(ficha.y)
})

test('no verbete, a peça que a fonte questiona fica à parte e a dúvida tem sinal no cartão', async ({ page }) => {
  await entrar(page)
  await page.goto('#/verbete/GL-900001')
  const objetos = page.getByRole('region', { name: 'Objetos com este termo' })
  await expect(objetos.locator('.cartao-objeto', { hasText: 'CA00002' }).locator('[data-certeza="probable"]')).toBeVisible()
  await page.goto('#/verbete/GL-900002')
  const aParte = page.getByRole('region', { name: 'Objetos em que a fonte questiona este termo' })
  await expect(aParte.getByRole('link')).toHaveCount(1)
  await aParte.getByRole('button', { name: /^Questionados pela fonte/ }).click()
  await expect(aParte.getByRole('link')).toHaveCount(0)
})
