import type { Page } from '@playwright/test'
import { ligarDropboxSimulado } from './dropboxSimulado'
import { expect, test } from './fixtures'

/**
 * As imagens do pacote em poucos arquivos grandes (24/12/2026): no iPhone, uma entrada de cache por miniatura fazia o app demorar 36
 * segundos a abrir. Aqui, no navegador de verdade: um aparelho novo nunca cria aquele cache; um que o tem muda-se sozinho, sem rede, e
 * as imagens aparecem antes e depois. Só dados sintéticos (TESTE).
 */
const capaCarregou = async (page: Page) => {
  const imagem = page.getByRole('img', { name: /^Imagem 1 de CA00001/ })
  await expect(imagem).toBeVisible()
  await expect.poll(() => imagem.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
}
const guardado = (page: Page) =>
  page.evaluate(async () => {
    const pasta = (await (await navigator.storage.getDirectory()).getDirectoryHandle('imagens').catch(() => null)) as (FileSystemDirectoryHandle & { keys(): AsyncIterable<string> }) | null
    const arquivos: string[] = []
    if (pasta) for await (const n of pasta.keys()) arquivos.push(n)
    return { arquivos: arquivos.length, caches: (await caches.keys()).filter((c) => c.startsWith('iconodb')), mudou: localStorage.getItem('iconodb:imagens-em-pacotes') }
  })

test('um aparelho novo não cria o cache; um de antes muda as imagens sozinho, sem rede', async ({ page, context }) => {
  await ligarDropboxSimulado(context)
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await page.evaluate(() => void (window.location.hash = '#/item/CA00001'))
  await capaCarregou(page)
  // as miniaturas do primeiro download, o índice e a imagem de tela que se abriu
  await expect.poll(async () => (await guardado(page)).arquivos).toBeGreaterThan(2)
  expect((await guardado(page)).caches).toEqual([])

  // Como um aparelho de antes: as mesmas imagens, cada uma numa entrada do cache, e nenhum arquivo.
  await page.goto('./manifest.webmanifest')
  const quantas = await page.evaluate(async () => {
    const raiz = await navigator.storage.getDirectory()
    const pasta = (await raiz.getDirectoryHandle('imagens')) as FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemHandle]> }
    const cache = await caches.open('iconodb-imagens')
    let n = 0
    for await (const [nome, h] of pasta.entries()) {
      if (!nome.endsWith('.img')) continue
      const bytes = await (await (h as FileSystemFileHandle).getFile()).arrayBuffer()
      if (bytes.byteLength < 8) continue // a gravação que a saída da página cortou: o app também a ignora
      const fim = 8 + new DataView(bytes).getUint32(4, true)
      let em = fim
      for (const [caminho, tamanho] of JSON.parse(new TextDecoder().decode(bytes.slice(8, fim))) as [string, number][]) {
        await cache.put(new Request(`${location.origin}/__imagens/${encodeURI(caminho)}`), new Response(bytes.slice(em, em + tamanho), { headers: { 'Content-Type': 'image/webp' } }))
        em += tamanho
        n++
      }
    }
    await raiz.removeEntry('imagens', { recursive: true })
    localStorage.removeItem('iconodb:imagens-em-pacotes')
    return n
  })
  expect(quantas).toBeGreaterThan(5)

  await context.setOffline(true)
  await page.goto('./#/item/CA00001')
  await capaCarregou(page)
  await expect.poll(() => guardado(page), { timeout: 20_000 }).toMatchObject({ caches: [], mudou: '1' })
  await page.reload()
  await capaCarregou(page)
  expect((await guardado(page)).caches).toEqual([])
})
