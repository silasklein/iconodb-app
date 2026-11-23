import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Tarefa 24b da Nunn: a tela 4 (o sítio do Anhang) no navegador de verdade, nos dois tamanhos, sobre o pacote sintético. O
 * `TESTEN` faz as vezes da Nunn: `TESTEN-10` «Tell Musterhügel» (com coordenada; o achado do G 12, `PE00004`) e `TESTEN-11`
 * «Ḫirbet Musterquelle» (sem coordenada). Decisão 110, q4 A: o texto em português, com «Mostrar o alemão»; as peças da linha
 * «Achados» são links. Tudo inventado (repositório público).
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768
const ROTULO = 'No livro: TESTEN, Anhang'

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

/**
 * Os erros da página (exceções e `console.error`), para conferir que nada quebrou. As respostas 409 do Dropbox simulado (a
 * sincronização que acha a pasta já criada) são do simulado, não da tela: o «Failed to load resource» do navegador fica de fora.
 */
function vigiarErros(page: Page): string[] {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) erros.push(m.text())
  })
  return erros
}

test('o sítio do Anhang (tela 4): a seção «No livro», as partes, os links da linha «Achados», o alemão e «Ler no livro»', async ({ page }) => {
  const erros = vigiarErros(page)
  await entrar(page)
  await page.goto('#/sitio/TESTEN-10')
  await expect(page.getByRole('heading', { level: celular(page) ? 1 : 2, name: 'Tell Musterhügel' })).toBeVisible()
  const secao = page.getByRole('region', { name: ROTULO })
  await expect(secao.getByRole('heading', { level: 2, name: ROTULO })).toBeVisible()
  await expect(secao.locator('.detalhe-secao-topo .codigo')).toHaveText('p. 208')
  await expect(secao.locator('.sitio-anhang-bib')).toHaveText('E. Musterfrau, Grabungen im Musterland, 1990.')
  await expect(secao.locator('.ler-etiqueta')).toHaveText(['a · Localização', 'b · Cronologia', 'Achados'])
  const achados = secao.locator('p').filter({ has: page.locator('.ler-etiqueta', { hasText: 'Achados' }) })
  await expect(achados.getByRole('link')).toHaveText(['Nr. 12', '13a', 'Tf. 9,1'])
  await expect(achados.getByRole('link', { name: 'Tf. 9,1' })).toHaveCSS('font-weight', '600')
  // a etiqueta e o texto na mesma linha, a etiqueta antes
  const [etiqueta, link] = await Promise.all([achados.locator('.ler-etiqueta').boundingBox(), achados.getByRole('link').first().boundingBox()])
  expect(etiqueta!.x).toBeLessThan(link!.x)
  // a seção fica entre a coordenada e os objetos
  const [coordenada, anhang, objetos] = await Promise.all([
    page.getByRole('region', { name: 'Coordenada' }).boundingBox(),
    secao.boundingBox(),
    page.getByRole('region', { name: 'Objetos deste sítio' }).boundingBox(),
  ])
  expect(coordenada!.y).toBeLessThan(anhang!.y)
  expect(anhang!.y + anhang!.height).toBeLessThanOrEqual(objetos!.y + 1)
  await expect(page.getByRole('region', { name: 'Objetos deste sítio' }).getByRole('link', { name: /PE00004/ })).toBeVisible()
  // a marca do achado «do texto» diz de onde veio o lugar: a linha do achado da entrada (Tarefa 25a), com o link a ela
  const marca = page.getByRole('region', { name: 'Objetos deste sítio' }).getByTestId('marca-do-texto')
  await expect(marca).toHaveText('do texto na entrada TESTEN Gl. 12')
  await expect(marca.getByRole('link', { name: 'TESTEN Gl. 12' })).toHaveAttribute('href', '#/ler/TESTEN/entrada/G12')
  await semRolagemHorizontal(page, 'o sítio do Anhang')

  // a chamada da nota leva à nota
  await secao.getByRole('link', { name: 'nota 1', exact: true }).click()
  await expect(secao.locator('.sitio-anhang-notas li')).toBeFocused()

  // «Mostrar o alemão»: o original, com as etiquetas do livro
  const chave = secao.getByRole('switch', { name: 'Mostrar o alemão' })
  await chave.click()
  await expect(chave).toHaveAttribute('aria-checked', 'true')
  await expect(secao.locator('.ler-etiqueta')).toHaveText(['a · Lage', 'b · Chronologie', 'Funde'])
  await expect(secao.locator('.sitio-anhang-texto')).toHaveAttribute('lang', 'de')
  await chave.click()
  await expect(secao.locator('.ler-etiqueta')).toHaveText(['a · Localização', 'b · Cronologia', 'Achados'])

  // a peça da linha «Achados» abre o objeto
  await achados.getByRole('link', { name: 'Nr. 12' }).click()
  await expect(page.getByTestId('numeros-nas-fontes')).toHaveText('TESTEN Gl. 12')
  await page.goBack()
  // «Ler no livro» abre o passo do Anhang na leitura
  await page.getByRole('region', { name: ROTULO }).getByRole('link', { name: 'Ler no livro' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Anhang · Tell Musterhügel')
  expect(erros).toEqual([])
})

test('o sítio do Anhang sem coordenada: a página sem «Abrir no mapa», com o trecho; na lista, «sem coordenada»; no mapa, sem ponto', async ({ page }) => {
  const erros = vigiarErros(page)
  await entrar(page)
  await page.goto('#/sitio/TESTEN-11')
  await expect(page.getByRole('heading', { level: celular(page) ? 1 : 2, name: 'Ḫirbet Musterquelle' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Coordenada' })).toHaveText('sem coordenada')
  await expect(page.getByRole('link', { name: 'Abrir no mapa' })).toHaveCount(0)
  const secao = page.getByRole('region', { name: ROTULO })
  await expect(secao.locator('.detalhe-secao-topo .codigo')).toHaveText('p. 209')
  await expect(secao.getByRole('link', { name: 'AI/Nr. 907' })).toBeVisible()
  await semRolagemHorizontal(page, 'o sítio sem coordenada')

  await page.goto('#/sitios')
  const linha = page.locator('.sitio-linha[data-sitio="TESTEN-11"]')
  await expect(linha).toContainText('sem coordenada')
  await expect(linha.getByRole('button', { name: /no mapa/ })).toHaveCount(0)
  if (!celular(page)) {
    // o mapa ao lado da lista: o ponto do TESTEN-10, nenhum do TESTEN-11
    const mapa = page.getByRole('group', { name: 'Mapa dos sítios' })
    await expect(mapa.getByRole('button', { name: /^Tell Musterhügel, / })).toHaveCount(1)
    await expect(mapa.getByRole('button', { name: /Ḫirbet Musterquelle/ })).toHaveCount(0)
  }
  expect(erros).toEqual([])
})
