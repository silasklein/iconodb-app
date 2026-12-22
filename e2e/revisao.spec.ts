import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * A Revisão com ações (Tarefa 13) no navegador de verdade, nos dois tamanhos, sobre o pacote sintético (TESTE): os grupos que
 * abrem, o lugar certo de cada tipo (citação → bibliografia, tradução → verbete, rascunho → escolha do período, sítio solto →
 * ficha no Sítio), «Deixar como está» e «Desfazer» (que sobrevivem a recarregar), a mesma contagem na página, no Menu e no ponto
 * da barra, e a volta à Revisão com os grupos abertos. Com SHOTS_DIR definido, guarda capturas.
 */
const celular = (page: Page) => (page.viewportSize()?.width ?? 0) < 768
async function foto(page: Page, nome: string, ver?: Locator | 'topo') {
  const pasta = process.env.SHOTS_DIR
  if (!pasta) return
  mkdirSync(pasta, { recursive: true })
  if (ver === 'topo') await page.evaluate(() => window.scrollTo(0, 0))
  else await ver?.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: join(pasta, `${nome}-${page.viewportSize()?.width ?? 0}.png`), fullPage: false })
}
async function entrar(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible()
}
async function alvoOk(el: Locator, celularOuNao: boolean, nome: string) {
  const caixa = (await el.boundingBox())!
  expect(Math.min(caixa.width, caixa.height), `alvo de ${nome}`).toBeGreaterThanOrEqual((celularOuNao ? 44 : 36) - 0.5)
}
const semRolagemHorizontal = async (page: Page, tela: string) => {
  const { scroll, janela } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, janela: window.innerWidth }))
  expect(scroll, `rolagem horizontal em ${tela}`).toBeLessThanOrEqual(janela)
}
/**
 * O lugar de uma ação do caso (Parte 2C, bloco 3): no celular, na linha; no computador, no detalhe à direita, depois de
 * escolher o caso pela linha.
 */
async function noCaso(page: Page, lista: Locator, texto: string): Promise<Locator> {
  if (celular(page)) return lista.getByRole('listitem').filter({ hasText: texto })
  await lista.getByRole('link', { name: new RegExp(`^${texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).first().click()
  const detalhe = page.getByRole('region', { name: 'O caso escolhido' })
  await expect(detalhe.getByRole('heading', { level: 2 })).toContainText(texto)
  return detalhe
}
const total = async (page: Page) => Number(/^([\d.]+) casos?/.exec((await page.getByText(/ · o que o processamento não decidiu sozinho/).textContent()) ?? '')![1]!.replace('.', ''))

/** O número que o Menu diz na seção Revisão (o ponto, com «N pendências» para o leitor de tela) (no celular o Menu abre do Início; no computador, da barra). */
async function contagemDoMenu(page: Page): Promise<number> {
  const volta = page.url()
  if (celular(page)) {
    await page.goto('#/')
    await page.getByRole('button', { name: 'Abrir o menu' }).click()
  } else {
    await page.getByRole('button', { name: 'Menu' }).click()
  }
  const link = page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: /^Revisão/ })
  await expect(link).toHaveAccessibleName(/^Revisão, [\d.]+ pendências?$/)
  const n = Number(/([\d.]+) pendências?/.exec((await link.getAttribute('aria-label'))!)![1]!.replace('.', ''))
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0)
  await page.goto(volta.slice(volta.indexOf('#')))
  return n
}

test('Revisão: ações por tipo, Deixar como está e Desfazer, a mesma conta no Menu e na barra, e a volta com os grupos abertos', async ({ page }) => {
  const toque = celular(page)
  await entrar(page)

  // Dois objetos SKC para termos mais tipos na fila: um rascunho («Ainda não sei») e um com o sítio só escrito.
  await page.goto('#/objeto/novo')
  await page.getByLabel('Tipo e descrição curta').fill('Rascunho sintético sem período.')
  await page.getByRole('radio', { name: 'Ainda não sei' }).click()
  await page.getByRole('button', { name: /Salvar rascunho/ }).first().click()
  await expect(page).toHaveURL(/#\/item\/OB-[a-z0-9]{8}-\d+/)
  await expect(page.getByRole('heading', { level: 1, name: 'Rascunho sintético sem período.' })).toBeVisible()
  await page.goto('#/objeto/novo')
  await page.getByLabel('Tipo e descrição curta').fill('Selo sintético com sítio solto.')
  await page.getByRole('radiogroup', { name: 'Período' }).getByRole('radio', { name: /Calcolítico/ }).click()
  await page.getByRole('combobox', { name: 'Sítio' }).fill('Miš de Teste')
  await page.getByRole('button', { name: /Salvar objeto/ }).first().click()
  await expect(page).toHaveURL(/#\/item\/OB-[a-z0-9]{8}-\d+/)
  await expect(page.getByRole('heading', { level: 1, name: 'Selo sintético com sítio solto.' })).toBeVisible()

  // A página: 2 do pacote + 4 verbetes a revisar + 1 elemento sem região + o rascunho + o sítio solto + os 2 pares de sítios que
  // podem ser o mesmo (Tarefa 15, 2C bloco 2) + as 3 citações não resolvidas de item do pacote 10 (2C, bloco 3).
  await page.goto('#/revisao')
  await expect(page.getByRole('heading', { level: 1, name: 'Revisão' })).toBeVisible()
  await expect(page.getByText(/^14 casos · o que o processamento não decidiu sozinho/)).toBeVisible()
  await foto(page, 'revisao-1-grupos', 'topo')
  await semRolagemHorizontal(page, 'Revisão fechada')
  const verbetes = page.getByRole('link', { name: /^Verbetes a revisar/ })
  await expect(verbetes).toHaveAttribute('href', /#\/glossario\?revisar=1$/)
  await alvoOk(verbetes, toque, 'o grupo Verbetes a revisar')

  // Citação (Parte 2C, bloco 3): o caso abre o detalhe, onde se liga a uma obra (no celular, a página do caso).
  await page.getByRole('button', { name: /^Citações não resolvidas/ }).click()
  const citacoes = page.getByRole('list', { name: 'Casos de Citações não resolvidas' })
  await expect(citacoes).toContainText('Fantasma 1888: 3')
  if (toque) {
    // pacote 10: mais 3 citações de item depois da «Fantasma 1888: 3»; as ações são as da linha dela
    const fantasma = citacoes.getByRole('listitem').filter({ hasText: 'Fantasma 1888: 3' })
    const ligarCitacao = fantasma.getByRole('link', { name: 'Ligar a uma obra' })
    await expect(ligarCitacao).toHaveAttribute('href', /#\/revisao\?abrir=citacoes-nao-resolvidas&caso=citacao_nao_resolvida/)
    await alvoOk(ligarCitacao, toque, 'Ligar a uma obra')
    await alvoOk(fantasma.getByRole('button', { name: /^Deixar como está/ }), toque, 'Deixar como está')
  } else {
    const detalhe = await noCaso(page, citacoes, 'Fantasma 1888: 3')
    await alvoOk(detalhe.getByRole('link', { name: 'Nova obra com esta citação' }), toque, 'Nova obra com esta citação')
    await alvoOk(detalhe.getByRole('button', { name: 'Marcar como resolvida sem ligar' }), toque, 'Marcar como resolvida sem ligar')
  }
  await foto(page, 'revisao-2-citacao', citacoes)
  await semRolagemHorizontal(page, 'Revisão com citações')

  // Tradução: abre o verbete.
  await page.getByRole('button', { name: /^Traduções com termo alterado/ }).click()
  const termos = page.getByRole('list', { name: 'Casos de Traduções com termo alterado' })
  await expect((await noCaso(page, termos, (await termos.locator('.revisao-caso-o-que').first().textContent())!)).getByRole('link', { name: 'Abrir o verbete' })).toHaveAttribute('href', /#\/verbete\/GL-900003$/)
  await foto(page, 'revisao-3-traducao', page.getByRole('list', { name: 'Casos de Traduções com termo alterado' }))

  // Rascunho e sítio solto (objetos SKC).
  await page.getByRole('button', { name: /^Objetos sem número/ }).click()
  const rascunhos = page.getByRole('list', { name: 'Casos de Objetos sem número' })
  await expect(rascunhos).toContainText('Rascunho sintético sem período.')
  await expect((await noCaso(page, rascunhos, 'Rascunho sintético sem período.')).getByRole('link', { name: 'Escolher o período' })).toHaveAttribute('href', /\?corrigir=periodo$/)
  await foto(page, 'revisao-4-rascunho', rascunhos)
  await page.getByRole('button', { name: /^Sítios não resolvidos/ }).click()
  const sitios = page.getByRole('list', { name: 'Casos de Sítios não resolvidos' })
  await expect(sitios).toContainText('«Miš de Teste» ainda não é um sítio do banco')
  await foto(page, 'revisao-5-sitio', sitios)
  await semRolagemHorizontal(page, 'Revisão com tudo aberto')

  // A mesma conta na página e no Menu (e, no computador, no ponto da barra).
  await page.goto('#/revisao?abrir=citacoes-nao-resolvidas,objetos-sem-numero,sitios-nao-resolvidos')
  expect(await total(page)).toBe(14)
  expect(await contagemDoMenu(page)).toBe(14)
  if (!toque) await expect(page.getByRole('link', { name: 'Revisão, 14 pendências', exact: true })).toBeVisible()

  // Deixar como está na citação: desce um em todo lugar, o caso passa para «Resolvidos por você», o foco não se perde.
  if (toque) await page.getByRole('button', { name: /^Deixar como está: / }).first().click()
  else await (await noCaso(page, page.getByRole('list', { name: 'Casos de Citações não resolvidas' }), 'Fantasma 1888: 3')).getByRole('button', { name: 'Marcar como resolvida sem ligar' }).click()
  await expect(page.getByText(/^13 casos · /)).toBeVisible()
  await expect(page.locator('.revisao-aviso')).toContainText('marcado como resolvido')
  await expect(page.getByRole('heading', { level: 3, name: 'Resolvidos por você · 1' })).toBeVisible()
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
  expect(await contagemDoMenu(page)).toBe(13)
  if (!toque) await expect(page.getByRole('link', { name: 'Revisão, 13 pendências', exact: true })).toBeVisible()
  await foto(page, 'revisao-6-resolvido-com-desfazer', page.getByRole('heading', { level: 3, name: 'Resolvidos por você · 1' }))
  // no computador, o «Desfazer» do resolvido fica no detalhe dele (escolhido pela linha)
  const desfazerOResolvido = async () =>
    toque
      ? page.getByRole('button', { name: /^Desfazer: / }).first()
      : (await noCaso(page, page.getByRole('list', { name: 'Resolvidos de Citações não resolvidas' }), 'Fantasma 1888: 3')).getByRole('button', { name: 'Devolver à fila' })
  await alvoOk(await desfazerOResolvido(), toque, 'Desfazer')

  // Recarregar: continua resolvido; Desfazer devolve à fila (e o Menu acompanha).
  await page.reload()
  await expect(page.getByText(/^13 casos · /)).toBeVisible()
  await expect(page.getByRole('heading', { level: 3, name: 'Resolvidos por você · 1' })).toBeVisible()
  await (await desfazerOResolvido()).click()
  await expect(page.getByText(/^14 casos · /)).toBeVisible()
  expect(await contagemDoMenu(page)).toBe(14)

  // O lugar certo: «Escolher o período» abre o rascunho na escolha do período; voltar encontra a Revisão como estava.
  await (await noCaso(page, page.getByRole('list', { name: 'Casos de Objetos sem número' }), 'Rascunho sintético sem período.')).getByRole('link', { name: 'Escolher o período' }).click()
  const periodo = page.getByRole('radiogroup', { name: 'Período' })
  await expect(periodo).toBeVisible()
  await expect.poll(() => periodo.evaluate((g) => g.contains(document.activeElement))).toBe(true)
  await expect(page).not.toHaveURL(/corrigir=/)
  await foto(page, 'revisao-7-periodo-aberto')
  await page.goBack()
  await expect(page.getByRole('list', { name: 'Casos de Objetos sem número' })).toBeVisible()
  await expect(page).toHaveURL(/abrir=/)

  // «Traduções não revisadas»: só consulta. Mostra a contagem e o aviso, tem as linhas limitadas, e não mexe no total.
  await page.goto('#/revisao?abrir=traducoes-nao-revisadas')
  const traducoes = page.getByRole('list', { name: 'Casos de Traduções não revisadas' })
  await expect(traducoes).toBeVisible()
  await expect(page.getByText('Só para consulta: não entra no total.')).toBeVisible()
  // pacote 9: 26 + os 3 trechos das introduções das subcoleções
  // pacote 11: mais os seis trechos do TESTEG; pacote 12 (Tarefas 22–23 da Nunn): mais os 28 do livro em capítulos TESTEN;
  // a nota 307 do TESTEG (Tarefa 5b da segunda passada do GGG)
  await expect(page.getByRole('button', { name: /^Traduções não revisadas/ })).toContainText('64')
  await expect(traducoes.getByRole('listitem')).toHaveCount(25)
  await expect(page.getByRole('button', { name: 'Mostrar mais 39 (25 de 64)' })).toBeVisible()
  await expect(traducoes.getByRole('button', { name: /Deixar como está/ })).toHaveCount(0)
  expect(await total(page)).toBe(14)
  await foto(page, 'revisao-8-traducoes-so-consulta', page.getByRole('button', { name: /^Traduções não revisadas/ }))
  await semRolagemHorizontal(page, 'Revisão com as traduções')

  // «Regiões a desenhar»: o visualizador abre pronto para desenhar o elemento; salvar a região resolve o caso.
  await page.goto('#/revisao?abrir=regioes-a-desenhar')
  const regioes = page.getByRole('list', { name: 'Casos de Regiões a desenhar' })
  await expect(regioes).toContainText('leão-de-teste (Testlöwe)')
  await foto(page, 'revisao-9-regioes', regioes)
  const desenharLink = (await noCaso(page, regioes, 'leão-de-teste (Testlöwe)')).getByRole('link', { name: 'Desenhar a região' })
  await alvoOk(desenharLink, toque, 'Desenhar a região')
  await desenharLink.click()
  await expect(page).toHaveURL(/#\/imagem\/IMG-TESTE-0001-1\?desenhar=EL-900002$/)
  const camada = page.getByTestId('desenho-camada')
  await expect(camada).toBeVisible()
  const caixa = (await camada.boundingBox())!
  for (const [x, y] of [[0.2, 0.2], [0.6, 0.2], [0.6, 0.6], [0.2, 0.6]] as const) {
    if (toque) await page.touchscreen.tap(caixa.x + caixa.width * x, caixa.y + caixa.height * y)
    else await page.mouse.click(caixa.x + caixa.width * x, caixa.y + caixa.height * y)
  }
  await page.getByRole('button', { name: 'Concluir a região' }).click()
  await expect(page.getByRole('combobox', { name: 'Ou é mais uma região de' })).toHaveValue('EL-900002')
  await foto(page, 'revisao-10-desenhando-o-elemento')
  await page.getByRole('button', { name: 'Salvar a região' }).click()
  // T17-B-21: o elemento da Revisão já foi atendido: o endereço perde o `?desenhar=` e uma nova marcação não vem travada nele
  await expect(page).toHaveURL(/#\/imagem\/IMG-TESTE-0001-1$/)
  await page.getByRole('button', { name: 'Fechar o visualizador' }).click()
  // no computador, o caso escolhido vem junto (`&caso=`): voltar encontra a Revisão como estava
  await expect(page).toHaveURL(toque ? /#\/revisao\?abrir=regioes-a-desenhar$/ : /#\/revisao\?abrir=regioes-a-desenhar&caso=regiao-a-desenhar[^&]*$/)
  await expect(page.getByText(/^13 casos · /)).toBeVisible()
  expect(await contagemDoMenu(page)).toBe(13)
  if (!toque) await expect(page.getByRole('link', { name: 'Revisão, 13 pendências', exact: true })).toBeVisible()

  // T17-B-22: aberto direto no endereço (primeira entrada da sessão do roteador), «Fechar» leva ao objeto e não sai do app pelo histórico
  await page.goto('#/imagem/IMG-TESTE-0001-1?desenhar=EL-900002')
  // o visualizador carregado (a casca de «carregando» não sabe o objeto e fecha nas Coleções, de propósito): sem esperar, o clique
  // corria contra a leitura da imagem, que fica na fila do banco atrás das consultas da Revisão que acabou de abrir
  await expect(page.getByRole('heading', { level: 1, name: /^Visualizador de imagem [A-Z]{2}\d{5}$/ })).toBeAttached()
  await page.getByRole('button', { name: 'Fechar o visualizador' }).click()
  await expect(page).toHaveURL(/#\/item\/[A-Z]{2}\d{5}/)
})
