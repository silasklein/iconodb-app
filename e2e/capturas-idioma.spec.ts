import { expect, test } from './fixtures'

/**
 * Capturas da língua do original (10/12/2026: a MAQ é em francês, a KATZ em inglês) sobre um pacote REAL montado pelo
 * processamento: só roda com `ICONODB_PACOTE_E2E=<pasta do pacote>` e `ICONODB_CAPTURAS=<pasta das capturas>` (fora disso,
 * pulado: o repositório é público e não tem os livros). O pacote precisa ter só as imagens que estão nele (o manifesto filtrado).
 * Não confere nada além de a tela abrir: as capturas são para olhar.
 */
const PACOTE = process.env.ICONODB_PACOTE_E2E
const SAIDA = process.env.ICONODB_CAPTURAS
const PREFIXO = process.env.ICONODB_CAPTURAS_PREFIXO ?? ''

test.skip(!PACOTE || !SAIDA, 'só com ICONODB_PACOTE_E2E e ICONODB_CAPTURAS (pacote real, local)')
test.setTimeout(600_000)

const TELAS: [string, string][] = [
  ['maq-leitura-secao', '#/ler/MAQ/trecho/PA-MAQ-K1.A-txt-1'],
  ['maq-leitura-entrada', '#/ler/MAQ/trecho/PA-MAQ-001-cat-1'],
  ['maq-item', '#/item/BA00222'],
  ['maq-prancha', '#/item/MAQ-Pl-II'],
  ['maq-grupo', '#/grupo/GR-MAQ-02'],
  ['katz-leitura-secao', '#/ler/KATZ/trecho/PA-KATZ-K1-txt-1'],
  ['katz-item', '#/item/BA00257'],
  ['busca-merlons', '#/busca?q=merlons'],
  ['busca-maquette', '#/busca?q=maquette%20de%20temple'],
  ['verbete-ameia', '#/verbete/GL-005296'],
]

test('as telas da MAQ e da KATZ (capturas)', async ({ page }, info) => {
  const largura = (page.viewportSize()?.width ?? 0) < 768 ? 'celular' : 'computador'
  await page.goto('./')
  await page.getByRole('button', { name: 'Entrar com o Dropbox' }).click()
  await page.getByRole('button', { name: 'Abrir o app' }).click({ timeout: 480_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeVisible({ timeout: 120_000 })
  for (const [nome, rota] of TELAS) {
    await page.goto(rota)
    await page.waitForTimeout(4000)
    await page.screenshot({ path: `${SAIDA}/${PREFIXO}${nome}-${largura}.png`, fullPage: false })
  }
  info.annotations.push({ type: 'capturas', description: SAIDA! })
})
