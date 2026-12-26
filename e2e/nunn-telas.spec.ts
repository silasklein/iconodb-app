import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Tarefa 24a da Nunn: as telas 2 (a peça sem figura), 3 (a figura), 5 (as Coleções) e 7 (a Busca) no navegador de verdade, nos
 * dois tamanhos, sobre o pacote sintético. O `TESTEN` faz as vezes da Nunn: `PE00006` é o selo G 13a sem figura no livro,
 * `PE00001` a figura T 1 («Tf. 9,1»). Tudo inventado (repositório público).
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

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

test('a peça sem figura (tela 2): o painel tracejado no lugar da imagem, o rótulo impresso, a data do capítulo e «Ler no livro»', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/PE00006')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cone-modelo. Material?')
  // a ligação à CSSL «a confirmar» (do pacote sintético) chega depois e vem em seguida; o rótulo impresso vem primeiro
  await expect(page.getByTestId('numeros-nas-fontes')).toHaveText(/^TESTEN Gl\. 13a( · CSSL .*)?$/)
  const painel = page.locator('.imagem-item-sem-figura .imagem-item-painel')
  await expect(painel).toContainText('Sem figura no livro')
  await expect(painel).toContainText('O catálogo da TESTEN descreve este selo só em texto.')
  await expect(painel).toHaveCSS('border-top-style', 'dashed')
  await expect(painel.getByRole('button', { name: 'Adicionar imagem' })).toBeVisible()
  // a marca da data diz o livro (o objeto pode ser aberto de fora da leitura do livro); «do texto do capítulo» fica na dica
  const marca = page.getByTestId('marca-do-capitulo')
  await expect(marca).toContainText('TESTEN')
  await expect(marca.locator('[data-tip]')).toHaveAttribute('data-tip', 'do texto do capítulo')
  const noLivro = page.getByRole('region', { name: 'No livro' })
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await expect(noLivro.locator('.no-livro-livro')).toHaveText('TESTEN')
    await expect(noLivro.locator('.no-livro-grupo')).toHaveAttribute('href', /GR-TESTEN-02/)
  } else {
    await expect(noLivro.locator('.no-livro-caminho')).toHaveText('TESTEN · 3. A glíptica-modelo › C. Catálogo-modelo › A. I. 1. O primeiro grupo-modelo')
    await expect(noLivro.getByRole('link', { name: 'C. Catálogo-modelo' })).toHaveAttribute('href', '#/grupo/GR-TESTEN-02?sub=GR-TESTEN-02-03')
  }
  await semRolagemHorizontal(page, 'a peça sem figura')
  await noLivro.getByRole('link', { name: 'Ler no livro' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEN Gl. 13a')
})

test('a figura (tela 3): «TESTEN Tf. 9,1», «Discutida em 2 seções» com o lugar acima da frase, e o link à seção', async ({ page }) => {
  await entrar(page)
  await page.goto('#/item/PE00001')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEN Tf. 9,1')
  await expect(page.getByTestId('numeros-nas-fontes')).toHaveText('figura da TESTEN')
  const voz = page.getByRole('group', { name: 'TESTEN Tf. 9,1' })
  await expect(voz.getByText('Discutida em 2 seções')).toBeVisible()
  const primeira = voz.getByRole('listitem').first()
  // q3 A: o lugar numa linha própria, acima da frase
  const [lugar, frase] = await Promise.all([primeira.locator('.discutida-paragrafo').boundingBox(), primeira.locator('.discutida-frase').boundingBox()])
  expect(lugar!.y + lugar!.height).toBeLessThanOrEqual(frase!.y + 1)
  await expect(primeira.locator('.discutida-paragrafo')).toHaveText('Kap. 2 · B. III. 2')
  await expect(primeira.locator('.discutida-fig')).toHaveText('(Tf. 9,1-2)')
  await expect(voz.getByRole('listitem').nth(1).locator('.discutida-frase')).toHaveText('Achados: glíptica Nr. 12, 13a; terracotas Tf. 9,1.')
  await expect(voz.getByRole('listitem').nth(1).locator('.discutida-paragrafo')).toHaveText('Anhang · Tell Musterhügel')
  await semRolagemHorizontal(page, 'a figura')
  await primeira.getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kap. 2 · B. III. 2')
})

test('as Coleções (tela 5 e 5b): os capítulos, «Ler o livro», o capítulo com o catálogo e o bloco com «Ler o bloco»', async ({ page }) => {
  await entrar(page)
  await page.goto('#/colecoes')
  await page.getByRole('navigation', { name: 'Obras' }).getByRole('link', { name: /^TESTEN / }).click()
  const cap3 = page.getByRole('link', { name: /3\. A glíptica-modelo/ })
  await expect(cap3).toContainText('4 peças')
  await expect(page.getByRole('link', { name: /Apêndice: sítios-modelo/ })).toContainText('pp. 208–209')
  await expect(page.getByRole('link', { name: 'Ler o livro' })).toBeVisible()
  await semRolagemHorizontal(page, 'a aba da TESTEN')

  await cap3.click()
  await expect(page.getByRole('heading', { level: 1, name: '3. A glíptica-modelo' })).toBeVisible()
  await expect(page.getByText('TESTEN · Capítulo 3')).toBeVisible()
  await expect(page.getByRole('link', { name: /Ler o capítulo/ })).toContainText('pp. 110–120, em sequência')
  await expect(page.getByText('C. Catálogo-modelo', { exact: true })).toBeVisible()
  await expect(page.locator('.sem-figura-cartao')).toHaveText('sem figura no livro')
  await semRolagemHorizontal(page, 'o capítulo 3')

  await page.getByRole('link', { name: 'A. I. 1. O primeiro grupo-modelo, 3 peças' }).click()
  if (celular(page)) await expect(page.locator('.subcolecao-caminho')).toHaveText('TESTEN › 3. A glíptica-modelo › C. Catálogo-modelo')
  else await expect(page.getByText('TESTEN · Kap. 3 · C. Catálogo-modelo')).toBeVisible()
  await expect(page.getByText('3 peças · Gl. 12–13a · 1 sem figura no livro')).toBeVisible()
  await semRolagemHorizontal(page, 'o bloco A. I. 1')
  await page.getByRole('link', { name: 'Ler o bloco' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEN Gl. 12')
})

test('as Abbildungen (Tarefa 25b): fora das peças, no bloco «Abbildungen» do capítulo e da seção, e a imagem ampliada com a legenda', async ({ page }) => {
  await entrar(page)
  await page.goto('#/colecoes')
  await page.getByRole('navigation', { name: 'Obras' }).getByRole('link', { name: /^TESTEN / }).click()
  const cap2 = page.getByRole('link', { name: /2\. As terracotas-modelo/ })
  await expect(cap2).toContainText('2 peças')
  await cap2.click()
  await expect(page.getByRole('heading', { level: 1, name: '2. As terracotas-modelo' })).toBeVisible()
  const pecas = page.getByRole('region', { name: 'Peças do capítulo' })
  await expect(pecas.getByRole('heading', { level: 2 })).toHaveText('Todas as peças 2')
  await expect(pecas.locator('a[href*="TESTEN-A001"]')).toHaveCount(0)
  const abb = page.locator('section.abbildungen-do-grupo')
  await expect(abb.getByRole('heading', { level: 2 })).toHaveText('Abbildungen 1')
  await expect(abb.getByRole('link')).toHaveText('TESTEN Abb. 1Molde-modelo de uma terracota')
  // o rótulo tem a coluna dele: não entra no título (a coluna de 76 px da lista das seções o cortava)
  const rotulo = abb.locator('.grupo-subcolecao-numero')
  expect(await rotulo.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  const [caixa, titulo] = await Promise.all([rotulo.boundingBox(), abb.locator('.grupo-subcolecao-titulo').boundingBox()])
  expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(titulo!.x)
  await semRolagemHorizontal(page, 'o capítulo 2')

  // tocar na seção abre logo o texto dela, com a Abb. (26/12/2026); voltar traz o capítulo
  await page.getByRole('link', { name: 'A. A fabricação-modelo, 0 peças' }).click()
  await expect(page).toHaveURL(/#\/ler\/TESTEN\/trecho\//)
  await expect(page.locator('main')).toContainText('Molde-modelo de uma terracota')
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: '2. As terracotas-modelo' })).toBeVisible()

  // a página da seção A (de um link de fora) só tem a Abb.: sem a grade vazia das peças
  await page.goto('#/grupo/GR-TESTEN-01-01')
  await expect(page.locator('section.abbildungen-do-grupo').getByRole('link', { name: /TESTEN Abb\. 1/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Peças da seção' })).toHaveCount(0)
  await semRolagemHorizontal(page, 'a seção A')

  await page.locator('section.abbildungen-do-grupo').getByRole('link', { name: /TESTEN Abb\. 1/ }).click()
  // não é peça: abre a imagem ampliada com a legenda, e fechar volta à seção (24/12/2026)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Figura ampliada: TESTEN Abb. 1')
  await expect(page.getByRole('group', { name: 'Legenda' })).toContainText('Molde-modelo de uma terracota')
  await expect(page.getByText('TESTEN-A001')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Adicionar à coleção' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /^Ler no livro/ })).toBeVisible()
  await semRolagemHorizontal(page, 'a figura ampliada')
  await page.getByRole('button', { name: 'Fechar o visualizador' }).click()
  await expect(page.locator('section.abbildungen-do-grupo').getByRole('link', { name: /TESTEN Abb\. 1/ })).toBeVisible()
})

test('o capítulo sem seções (o Apêndice; revisão, I1): pelo cartão da aba, a página do capítulo nos dois tamanhos', async ({ page }) => {
  await entrar(page)
  await page.goto('#/colecoes')
  await page.getByRole('navigation', { name: 'Obras' }).getByRole('link', { name: /^TESTEN / }).click()
  await page.getByRole('link', { name: /Apêndice: sítios-modelo/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Apêndice: sítios-modelo' })).toBeVisible()
  await expect(page.locator('.grupo-etiqueta')).toHaveText('TESTEN')
  await expect(page.getByText(/Grupo 3/)).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'O que há no capítulo' })).toContainText('Sítios')
  await expect(page.getByRole('link', { name: /Ler o capítulo/ })).toContainText('pp. 208–209, em sequência')
  await semRolagemHorizontal(page, 'o Apêndice')
  await page.getByRole('link', { name: /Ler o capítulo/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Anhang · Tell Musterhügel')
})

test('a Busca (tela 7): uma lista só, com o rótulo do livro e o lugar, a etiqueta e o caminho; o cartão sem figura', async ({ page }) => {
  await entrar(page)
  await page.goto('#/busca?q=trono&escopo=texto')
  const lista = page.getByRole('region', { name: 'Trechos achados' })
  const secao = lista.getByRole('link', { name: /^TESTEN, Kap\. 2 · B\. III\. 3, Seção/ })
  await expect(secao).toBeVisible()
  await expect(secao.locator('.busca-paragrafo-trilha')).toContainText('2. As terracotas-modelo › B. Os tipos-modelo › III. Figuras-modelo sentadas')
  const nota = lista.getByRole('link', { name: /^TESTEN, Kap\. 2, nota 3, Nota/ })
  await expect(nota.locator('.busca-paragrafo-tipo')).toHaveText('Nota')
  await semRolagemHorizontal(page, 'a busca')

  await page.goto('#/busca?q=Deusa-modelo&escopo=texto')
  const entrada = page.getByRole('region', { name: 'Trechos achados' }).getByRole('link', { name: /^TESTEN Gl\. 12, Entrada do catálogo/ })
  await expect(entrada).toBeVisible()
  await entrada.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TESTEN Gl. 12')

  // revisão do branch (I1, I2): a Abb. não vira cartão (nem com o id cru); a forma impressa acha a peça dela
  await page.goto('#/busca?q=fabricação-modelo')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('TESTEN-A001')).toHaveCount(0)
  await expect(page.locator('a[href*="TESTEN-A001"]')).toHaveCount(0)
  await page.goto('#/busca?q=TESTEN%20Gl.%2012')
  await expect(page.locator('a[href*="/item/PE00004"]').first()).toBeVisible()
  await expect(page.locator('a[href*="/item/PE0000"]')).toHaveCount(await page.locator('a[href*="/item/PE00004"]').count())

  await page.goto('#/busca?q=Cone-modelo')
  await expect(page.locator('.sem-figura-cartao')).toHaveText('sem figura no livro')
  if (!celular(page)) await expect(page.locator('.cartao-sitio').filter({ hasText: 'TESTEN Gl. 13a' })).toBeVisible()
})
