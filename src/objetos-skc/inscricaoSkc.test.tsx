/**
 * A inscrição e os nomes de um objeto SKC (pedido do usuário, 04/12/2026; layout aprovado, tela «Coleção pessoal»): a
 * ficha mostra as mesmas linhas dos selos da CSSL com a marca «SKC»; a «Editar a ficha» escreve a inscrição e os nomes
 * (do glossário ou novos, como verbetes seus); a busca acha o objeto pelo nome, pelo elemento, pela divindade e pelo título.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { GEMARIAS, JHWH, SAFA, SERVO, YHW, pacoteComNomes } from '../../tests/suporte/csslComNomes'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { reabrirBanco, usarMotor } from '../banco/cliente'
import { numerosDosObjetos } from '../banco/consultas'
import { buscar } from '../busca/consulta'
import { lerTabelaDeFold } from '../busca/fold'
import { usarArmazemDasImagens, usarCacheDasImagens } from '../imagens-usuario/local'
import { usarEscritaDasImagens } from '../imagens-usuario/urls'
import { armazemMemoria } from '../pacote/armazem'
import { cacheMemoria } from '../pacote/imagens'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'
import { estadoAtual, registrar } from '../usuario/estado'
import { lerNomes } from './inscricao'
import { definirFonteDosNumerosDoPacote, recarregarNumerosDoPacote } from './pacote'

vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)
vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
let pacote: { raiz: string; limpar: () => void }
beforeAll(async () => {
  pacote = pacoteComNomes()
  usarMotor(await bancoDeTeste({ raiz: pacote.raiz }))
  await reabrirBanco()
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => {
  usarMotor(null)
  pacote.limpar()
})
beforeEach(async () => {
  instalarMatchMedia(1280)
  usarArmazemDasImagens(armazemMemoria())
  usarCacheDasImagens(cacheMemoria())
  usarEscritaDasImagens(async () => null)
  definirFonteDosNumerosDoPacote(numerosDosObjetos)
  await recarregarNumerosDoPacote()
  for (const r of estadoAtual().registros.get('objeto')?.values() ?? []) if (!r.excluido) await registrar('objeto', r.id, 'excluir')
})
afterEach(() => {
  usarArmazemDasImagens(undefined)
  usarCacheDasImagens(undefined)
  usarEscritaDasImagens(undefined)
  definirFonteDosNumerosDoPacote(null)
})

let n = 0
async function objeto(campos: Record<string, unknown>): Promise<string> {
  const id = `OB-testeaaa-${900 + ++n}`
  await registrar('objeto', id, 'criar', { origemTipo: 'publicacao', periodo: 'CA', titulo: 'Selo escaraboide. Calcário.', ...campos } as never)
  return id
}
function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
}
const valorDe = async (rotulo: string) => {
  const ficha = await screen.findByRole('group', { name: 'Ficha' })
  const dt = await within(ficha).findByText(rotulo, { selector: 'dt' })
  return dt.nextElementSibling as HTMLElement
}
const NOMES = [
  { papel: 'dono', genero: 'm', nome: GEMARIAS, leitura: 'gmryhw', elemento: YHW, divindade: JHWH, elementoRotulo: '-yhw · JHWH', titulos: [SERVO] },
  { papel: 'genitor', genero: 'm', nome: SAFA, leitura: 'špn', elemento: null, divindade: null, elementoRotulo: null, titulos: [] },
]

it('a ficha do objeto SKC: a inscrição e os nomes, com a marca «SKC» e a língua', async () => {
  const id = await objeto({ inscricaoTranslit: 'lgmryhw bn špn', inscricaoHe: '', inscricaoTraducao: '(Pertencente) a Gemarias, filho de Safã', inscricaoLingua: 'hebraico', inscricaoWss: '', nomes: NOMES })
  abrir(`/item/${id}`)
  const insc = await valorDe('Inscrição')
  expect(within(insc).getByText('לגמריהו בן שפן')).toHaveAttribute('dir', 'rtl')
  expect(within(insc).getByText('lgmryhw bn špn').tagName).toBe('I')
  expect(within(insc).getAllByTestId('marca-da-fonte').map((m) => m.querySelector('.marca-skc')!.textContent)).toEqual(['SKC'])
  expect(insc).toHaveTextContent('«(Pertencente) a Gemarias, filho de Safã»')
  expect(insc).toHaveTextContent('Língua: hebraico (você)')
  const dono = await valorDe('Dono')
  expect(within(dono).getByRole('link', { name: 'Gemarias' })).toHaveAttribute('href', `/verbete/${GEMARIAS}`)
  expect(within(dono).getByText('גמריהו')).toHaveAttribute('lang', 'he')
  expect(within(dono).getByRole('link', { name: '-yhw' })).toHaveAttribute('href', `/verbete/${YHW}`)
  expect(within(dono).getByRole('link', { name: 'JHWH' })).toBeInTheDocument()
  expect(within(dono).getByRole('link', { name: 'servo do rei' })).toBeInTheDocument()
  expect(within(await valorDe('Pai')).getByRole('link', { name: 'Safã' })).toBeInTheDocument()
})

it('com o número de Avigad e Sass, a língua é a do corpus', async () => {
  const id = await objeto({ inscricaoTranslit: 'lʾlšmʿ', inscricaoLingua: 'hebraico', inscricaoWss: '859' })
  abrir(`/item/${id}`)
  expect(await valorDe('Inscrição')).toHaveTextContent('Língua: amonita (Avigad e Sass 1997, nº 859)')
})

it('a «Editar a ficha»: a transliteração vira SBL e preenche o hebraico; um nome do glossário com o elemento proposto; um nome novo vira verbete seu', async () => {
  const id = await objeto({})
  abrir(`/item/${id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Editar a ficha' }))
  const editar = await screen.findByRole('region', { name: 'Editar a ficha' })
  const tr = within(editar).getByLabelText(/^Transliteração/)
  await userEvent.type(tr, "lgmrjhw bn šbnjhw")
  await act(async () => tr.blur())
  await waitFor(() => expect(estadoAtual().registro('objeto', id)!.campos.inscricaoTranslit).toBe('lgmryhw bn šbnyhw'))
  await waitFor(() => expect(estadoAtual().registro('objeto', id)!.campos.inscricaoHe).toBe('לגמריהו בן שבניהו'))

  await userEvent.click(within(editar).getByRole('button', { name: 'Acrescentar nome' }))
  const linhas = () => within(editar).getAllByRole('group', { name: /^Nome \d/ })
  await userEvent.type(within(linhas()[0]!).getByRole('combobox', { name: 'Nome' }), 'Gemar')
  await userEvent.click(await within(linhas()[0]!).findByRole('option', { name: /Gemarias/ }))
  await waitFor(() =>
    expect(lerNomes(estadoAtual().registro('objeto', id)!.campos)).toEqual([
      expect.objectContaining({ papel: 'dono', genero: 'm', nome: GEMARIAS, leitura: 'gmryhw', elemento: YHW, divindade: JHWH, elementoRotulo: '-yhw · JHWH' }),
    ]),
  )

  await userEvent.click(within(editar).getByRole('button', { name: 'Acrescentar nome' }))
  const segunda = linhas()[1]!
  await userEvent.selectOptions(within(segunda).getByRole('combobox', { name: 'Papel' }), 'Pai')
  await userEvent.type(within(segunda).getByRole('combobox', { name: 'Nome' }), 'Sebanias')
  await userEvent.click(await within(segunda).findByRole('option', { name: /Novo nome «Sebanias»/ }))
  const leitura = within(segunda).getByLabelText('Leitura (transliteração)')
  await userEvent.type(leitura, 'šbnyhw')
  await act(async () => leitura.blur())
  await waitFor(() => {
    const [, pai] = lerNomes(estadoAtual().registro('objeto', id)!.campos)
    expect(pai).toMatchObject({ papel: 'genitor', genero: 'm', leitura: 'šbnyhw', elemento: YHW, divindade: JHWH })
    expect(pai!.nome).toMatch(/^GL-[a-z0-9]{8}-\d+$/)
    const v = estadoAtual().registro('verbete', pai!.nome!)!
    expect(v.campos).toMatchObject({ forma: 'Sebanias', tipo: 'name' })
  })
})

it('a busca acha o objeto SKC pelo nome, pela divindade, pelo elemento e pelo título; e conta nos filtros', async () => {
  const id = await objeto({ inscricaoTranslit: 'lgmryhw', nomes: NOMES })
  const numero = (await import('./atual')).numeroDoObjeto(estadoAtual(), id)!
  for (const q of ['Gemarias', 'Javé', 'yhw', 'servo do rei', 'Safã']) {
    const r = await buscar(q, { escopo: 'tudo', filtros: {}, tabela })
    expect(r.numeros, q).toContain(numero)
  }
  const r = await buscar('Javé', { escopo: 'tudo', filtros: { elemento: [YHW] }, tabela })
  expect(r.numeros).toContain(numero)
  const papel = r.facetas.find((f) => f.chave === 'papel')!
  expect(papel.opcoes.find((o) => o.valor === 'genitor')?.n).toBeGreaterThanOrEqual(1)
})

it('o verbete do nome (e o do elemento) lista também o objeto SKC com ele', async () => {
  const { renderizarRota, usarFoldDoPacoteSintetico } = await import('../test/renderizarRota')
  usarFoldDoPacoteSintetico()
  await objeto({ inscricaoTranslit: 'lgmryhw', nomes: NOMES })
  renderizarRota(`/verbete/${GEMARIAS}`)
  const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
  await waitFor(() => expect(within(objetos).getAllByText(/SKC/).length).toBeGreaterThan(0))
})

it('escrever em hebraico: o hebraico preenche a transliteração; o hebraico no campo da transliteração vira transliteração; a leitura do nome também', async () => {
  const id = await objeto({})
  abrir(`/item/${id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Editar a ficha' }))
  const editar = await screen.findByRole('region', { name: 'Editar a ficha' })
  const he = within(editar).getByLabelText('Hebraico')
  await userEvent.type(he, 'לחגי בן שבניהו')
  await act(async () => he.blur())
  await waitFor(() => expect(estadoAtual().registro('objeto', id)!.campos.inscricaoTranslit).toBe('lḥgy bn šbnyhw'))
  expect(estadoAtual().registro('objeto', id)!.campos.inscricaoHe).toBe('לחגי בן שבניהו')

  await userEvent.click(within(editar).getByRole('button', { name: 'Acrescentar nome' }))
  const linha = within(editar).getAllByRole('group', { name: /^Nome \d/ })[0]!
  const leitura = within(linha).getByLabelText('Leitura (transliteração)')
  await userEvent.type(leitura, 'חגי')
  await act(async () => leitura.blur())
  await waitFor(() => expect(lerNomes(estadoAtual().registro('objeto', id)!.campos)[0]).toMatchObject({ leitura: 'ḥgy' }))
})

it('no campo da transliteração, o hebraico digitado vira transliteração', async () => {
  const id = await objeto({})
  abrir(`/item/${id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Editar a ficha' }))
  const editar = await screen.findByRole('region', { name: 'Editar a ficha' })
  const tr = within(editar).getByLabelText(/^Transliteração/)
  await userEvent.type(tr, 'לשפן')
  await act(async () => tr.blur())
  await waitFor(() => expect(estadoAtual().registro('objeto', id)!.campos.inscricaoTranslit).toBe('lšpn'))
  await waitFor(() => expect(estadoAtual().registro('objeto', id)!.campos.inscricaoHe).toBe('לשפן'))
})

describe('o nome seu, javista, no glossário (04/12, 09:15: «it was not integrated into the "yhwh" glossary»)', () => {
  async function comNomeSeu() {
    const vid = 'GL-testeaaa-77'
    await registrar('verbete', vid, 'criar', { forma: 'Yaʾazanyahu', status: 'proposed' })
    await registrar('verbete', vid, 'alterar', { tipo: 'name' })
    const id = await objeto({
      inscricaoTranslit: 'lyʾznyhw ʿbd hmlk',
      nomes: [{ papel: 'dono', genero: 'm', nome: vid, leitura: '', elemento: YHW, divindade: JHWH, elementoRotulo: '-yhw · JHWH', titulos: [] }],
    })
    return { vid, id }
  }
  it('a página de JHWH e a de -yhw listam o nome seu entre os nomes pessoais, com a marca SKC', async () => {
    const { renderizarRota, usarFoldDoPacoteSintetico } = await import('../test/renderizarRota')
    usarFoldDoPacoteSintetico()
    const { vid } = await comNomeSeu()
    for (const v of [JHWH, YHW]) {
      const r = renderizarRota(`/verbete/${v}`)
      const secao = await screen.findByRole('region', { name: 'Nomes pessoais com este elemento' })
      expect(within(secao).getByRole('link', { name: /Yaʾazanyahu/ })).toHaveAttribute('href', `/verbete/${vid}`)
      expect(within(secao).getByText('SKC')).toBeInTheDocument()
      r.unmount()
    }
  })
  it('a página do nome seu lista o objeto', async () => {
    const { renderizarRota, usarFoldDoPacoteSintetico } = await import('../test/renderizarRota')
    usarFoldDoPacoteSintetico()
    const { vid } = await comNomeSeu()
    renderizarRota(`/verbete/${vid}`)
    const objetos = await screen.findByRole('region', { name: 'Objetos com este nome' })
    expect(within(objetos).getAllByText(/SKC/).length).toBeGreaterThan(0)
  })
  it('sem a leitura do nome, a ficha não mostra pontos soltos', async () => {
    const { id } = await comNomeSeu()
    abrir(`/item/${id}`)
    const dono = await valorDe('Dono')
    expect(dono.textContent).not.toMatch(/·\s*·/)
  })
  it('a contagem do glossário conta o objeto seu no nome, no elemento e no título', async () => {
    const { vid, id } = await comNomeSeu()
    const { objetosPorVerbeteSkc } = await import('../glossario/doUsuario')
    const m = objetosPorVerbeteSkc(estadoAtual())
    expect(m.get(vid)).toBe(1)
    expect(m.get(YHW)).toBeGreaterThanOrEqual(1)
    void id
  })
})
