/** A imagem da peça ao lado do número do catálogo (sim do usuário, 2/1/2027), sobre o pacote sintético; tudo inventado. */
import { screen, waitFor } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { renderizarRota } from '../test/renderizarRota'
import { executar, usarMotor } from '../banco/cliente'
import { numerosDosItens } from '../banco/consultas'
import { pecasDoCatalogo } from '../banco/miniaturasDoCatalogo'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const UNIDADE = 'PA-TESTEG-§3-txt-1'
async function comTabela(linhas: readonly (readonly [string, string, number, string, string])[]) {
  usarMotor(await bancoDeTeste({ escrita: true }))
  await executar('CREATE TABLE main.citacao_de_peca (unidade TEXT, versao TEXT, ordinal INTEGER, de TEXT, para TEXT, antes TEXT, trecho TEXT, itens TEXT)')
  for (const [u, v, o, antes, itens] of linhas)
    await executar("INSERT INTO main.citacao_de_peca VALUES ($u,$v,$o,'TESTEG','TESTE',$a,'7',$i)", { $u: u, $v: v, $o: o, $a: antes, $i: itens })
}
const TESTEG = new Set(['TESTEG'])

describe('pecasDoCatalogo', () => {
  afterAll(() => usarMotor(null))

  it('dá a peça do link do número, com a miniatura dela', async () => {
    await comTabela([[UNIDADE, 'pt', 500, '', '["TESTE-0001"]']])
    const objeto = (await numerosDosItens(['TESTE-0001'])).get('TESTE-0001')!
    const pecas = await pecasDoCatalogo([UNIDADE], TESTEG)
    expect(pecas.get(UNIDADE)?.numero).toBe(objeto)
    expect(pecas.get(UNIDADE)?.miniatura).toMatch(/thumb/)
  })
  it('a peça citada no meio da frase não é a do número', async () => {
    await comTabela([[UNIDADE, 'pt', 0, 'cf. ', '["TESTE-0001"]'], [UNIDADE, 'pt', 801, '', '["TESTE-0001"]']])
    expect((await pecasDoCatalogo([UNIDADE], TESTEG)).size).toBe(0)
  })
  it('num livro sem catálogo destes, nem consulta', async () => {
    await comTabela([[UNIDADE, 'pt', 500, '', '["TESTE-0001"]']])
    expect((await pecasDoCatalogo([UNIDADE])).size).toBe(0)
  })
})

describe('na página de leitura', () => {
  afterAll(() => {
    usarMotor(null)
    vi.doUnmock('../banco/miniaturasDoCatalogo')
  })
  it('a imagem fica na linha do número e abre a peça', async () => {
    await comTabela([])
    const mod = await import('../banco/miniaturasDoCatalogo')
    const objeto = (await numerosDosItens(['TESTE-0001'])).get('TESTE-0001')!
    const espia = vi.spyOn(mod, 'pecasDoCatalogo').mockImplementation(async (us) => new Map(us.slice(0, 1).map((u) => [u, { numero: objeto, itemId: 'TESTE-0001', origem: 'TESTE: 1', tipo: 'Selo de teste', sitio: null, miniatura: 'imagens/x/thumb-1.webp', display_mode: null }])))
    renderizarRota(`/ler/TESTEN/trecho/${encodeURIComponent('PA-TESTEN-K3-txt-1')}`)
    await waitFor(() => expect(espia).toHaveBeenCalled())
    const link = await screen.findByRole('link', { name: `Abrir ${objeto}, Selo de teste` })
    expect(link).toHaveAttribute('href', expect.stringContaining(`/item/${objeto}`))
    expect(link.closest('.ler-linha')).toHaveClass('ler-linha-com-peca')
  })
})
