import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Os livros ficam só no pool do OPFS (auditoria de código de 04/12/2026, T1): depois da primeira abertura, os blobs dos
 * .sqlite saem do aparelho e fica a marca «.no-pool». O pool é de uma aba por vez: uma segunda aba diz o que fazer, e
 * abre depois que a primeira fecha.
 */
const PASTA = 'pacote'

async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}

/** Os nomes em pacote/blobs/ no OPFS. */
async function blobs(page: Page, pasta: string): Promise<string[]> {
  return page.evaluate(async (pasta) => {
    const raiz = await navigator.storage.getDirectory()
    const dir = await (await raiz.getDirectoryHandle(pasta)).getDirectoryHandle('blobs')
    const nomes: string[] = []
    for await (const [nome] of (dir as unknown as { entries(): AsyncIterable<[string, unknown]> }).entries()) nomes.push(nome)
    return nomes.sort()
  }, pasta)
}

test('os bancos ficam só no pool; uma segunda aba diz para fechar a outra, e abre quando ela fecha', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('celular'), 'o mesmo nos dois tamanhos: basta um')
  await entrar(page)
  // O banco aberto: cada .sqlite virou uma marca; o fold.json (lido fora do banco) continua como blob.
  await expect.poll(async () => (await blobs(page, PASTA)).filter((n) => n.endsWith('.no-pool')).length).toBeGreaterThan(0)
  const nomes = await blobs(page, PASTA)
  const marcas = nomes.filter((n) => n.endsWith('.no-pool'))
  for (const m of marcas) expect(nomes, `o blob de ${m} saiu`).not.toContain(m.replace(/\.no-pool$/, ''))

  // Uma segunda aba: o pool está com a primeira.
  const contexto = page.context()
  const outra = await contexto.newPage()
  await outra.goto(page.url().replace(/#.*$/, '#/item/CA00001'))
  await expect(outra.getByText('O IconoDB está aberto em outra janela ou aba. Feche-a e tente de novo.').first()).toBeVisible({ timeout: 15_000 })

  // A primeira fecha; «Tentar de novo» abre o objeto.
  await page.close()
  await expect(async () => {
    await outra.getByRole('button', { name: 'Tentar de novo' }).first().click()
    await expect(outra.getByTestId('item-cabeca')).toContainText('CA00001', { timeout: 3000 })
  }).toPass({ timeout: 20_000 })
})
