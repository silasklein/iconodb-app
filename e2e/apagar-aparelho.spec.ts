import type { Page } from '@playwright/test'
import { ligarDropboxSimulado, novoDropboxSimulado } from './dropboxSimulado'
import { expect, test, vigiarCsp } from './fixtures'
import { escreverNota } from './notasNaTela'

/**
 * «Apagar os dados deste aparelho» (plano 7, 24/12/2026), no navegador de verdade (OPFS, IndexedDB, caches): com uma nota por enviar
 * não apaga; sincronizada, apaga tudo e volta à tela de entrar; o Dropbox fica como estava, e entrando de novo a nota volta. Com o
 * app aberto em outra aba, nada some e a tela diz por quê. Só dados sintéticos (TESTE).
 */
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}
const irA = (page: Page, rota: string) => page.evaluate((r) => void (window.location.hash = r), rota)

/** Os arquivos do OPFS (o app reaberto recria as pastas, vazias), os caches e as preferências do app. */
const oQueHa = (page: Page) =>
  page.evaluate(async () => {
    type Pasta = FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemHandle]> }
    const arquivos: string[] = []
    const ver = async (pasta: Pasta, caminho: string): Promise<void> => {
      for await (const [nome, h] of pasta.entries()) {
        if (h.kind === 'directory') await ver(h as Pasta, `${caminho}${nome}/`)
        else arquivos.push(caminho + nome)
      }
    }
    await ver((await navigator.storage.getDirectory()) as Pasta, '')
    return { arquivos, caches: (await caches.keys()).filter((c) => c.startsWith('iconodb')), locais: Object.keys(localStorage).filter((c) => c.startsWith('iconodb')) }
  })

test('não apaga com algo por enviar; sincronizado, apaga tudo, e o Dropbox devolve a nota', async ({ browser }, info) => {
  const u = info.project.use
  const dropbox = novoDropboxSimulado()
  dropbox.usuarioReal = true
  const context = await browser.newContext({ baseURL: u.baseURL, viewport: u.viewport, hasTouch: u.hasTouch, isMobile: u.isMobile, serviceWorkers: u.serviceWorkers })
  const csp = await vigiarCsp(context)
  await ligarDropboxSimulado(context, { compartilhado: dropbox, quem: 'A' })
  const page = await context.newPage()
  await entrar(page)

  await irA(page, '#/item/CA00001')
  await context.setOffline(true)
  await escreverNota(page, 'TESTE nota que não pode sumir')
  await irA(page, '#/sincronizacao')
  const secao = page.getByRole('region', { name: 'Este aparelho' })
  await secao.getByRole('button', { name: 'Apagar os dados deste aparelho…' }).click()
  await expect(secao.getByText(/Ainda não dá para apagar: .* neste aparelho\./)).toBeVisible({ timeout: 20_000 })
  await expect(secao.getByRole('button', { name: 'Apagar deste aparelho', exact: true })).toHaveCount(0)
  await secao.getByRole('button', { name: 'Fechar' }).click()

  await context.setOffline(false)
  await secao.getByRole('button', { name: 'Apagar os dados deste aparelho…' }).click()
  await expect(secao.getByText(/Tudo o que é seu já está no Dropbox/)).toBeVisible({ timeout: 20_000 })
  const antes = await oQueHa(page)
  expect(antes.arquivos.length).toBeGreaterThan(0)
  await secao.getByRole('button', { name: 'Apagar deste aparelho', exact: true }).click()

  await expect(page.getByRole('button', { name: 'Entrar com o Dropbox' })).toBeVisible({ timeout: 20_000 })
  const depois = await oQueHa(page)
  expect(depois.arquivos).toEqual([])
  expect(depois.caches).toEqual([])
  expect(depois.locais).toEqual([])

  await entrar(page)
  await irA(page, '#/item/CA00001')
  await expect(page.getByText('TESTE nota que não pode sumir').first()).toBeVisible({ timeout: 20_000 })
  expect(csp).toEqual([])
  await context.close()
})

test('com o app aberto em outra aba, os livros ficam e a tela diz para fechá-la', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('celular'), 'o mesmo nos dois tamanhos: basta um')
  await entrar(page)
  const outra = await page.context().newPage()
  await outra.goto(page.url().replace(/#.*$/, '#/sincronizacao'))
  const secao = outra.getByRole('region', { name: 'Este aparelho' })
  await secao.getByRole('button', { name: 'Apagar os dados deste aparelho…' }).click()
  await secao.getByRole('button', { name: 'Apagar deste aparelho', exact: true }).click({ timeout: 20_000 })
  await expect(outra.getByText(/o app deve estar aberto em outra janela/)).toBeVisible({ timeout: 20_000 })
  await page.bringToFront()
  await irA(page, '#/item/CA00001')
  await expect(page.getByTestId('item-cabeca')).toContainText('CA00001')
})
