/**
 * Camada dos nomes: a ficha do objeto com as linhas Inscrição, Dono, Pai… (layout aprovado pelo usuário, 03/12 22:09): o
 * hebraico, a transliteração em itálico, as marcas de fonte como as da Data, e a leitura divergente lado a lado.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { FILHO, GEMARIAS, JHWH, YHW, pacoteComNomes } from '../../tests/suporte/csslComNomes'
import { usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let pacote: { raiz: string; limpar: () => void }
beforeAll(async () => {
  pacote = pacoteComNomes()
  usarMotor(await bancoDeTeste({ raiz: pacote.raiz }))
  Element.prototype.scrollIntoView = vi.fn()
  usarFoldDoPacoteSintetico()
})
afterAll(() => {
  usarMotor(null)
  pacote.limpar()
})
beforeEach(() => instalarMatchMedia(1280))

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

it('a inscrição: o hebraico, a transliteração em itálico, as marcas e a tradução; as leituras anteriores à parte', async () => {
  abrir('/item/PE00005')
  const dd = await valorDe('Inscrição')
  expect(within(dd).getByText('לגמריהו / <ב>ן שפן')).toHaveAttribute('dir', 'rtl')
  const tr = within(dd).getByText('lgmryhw / <b>n špn')
  expect(tr.tagName).toBe('I')
  expect(within(dd).getAllByTestId('marca-da-fonte').map((m) => m.querySelector('.marca-skc')!.textContent)).toEqual(expect.arrayContaining(['CSSL', 'ONOM']))
  expect(dd).toHaveTextContent('«(Pertencente) a Gemarjahu, o fi(lho) de Shafan»')
  expect(dd).toHaveTextContent(/anterior.*Teste, Autor.*lgmryh \/ bn špn/)
})

it('as palavras da tradução ligadas ao glossário: o parentesco e o nome, também com a marca de restauração (23/12/2026)', async () => {
  abrir('/item/PE00005')
  const dd = await valorDe('Inscrição')
  expect(within(dd).getByRole('link', { name: 'fi(lho)' })).toHaveAttribute('href', `/verbete/${FILHO}`)
  expect(within(dd).getByRole('link', { name: 'Gemarjahu' })).toHaveAttribute('href', `/verbete/${GEMARIAS}`)
})

it('o verbete da palavra mostra as peças que a têm na inscrição', async () => {
  renderizarRota(`/verbete/${FILHO}`)
  expect(await screen.findByText('PE00005')).toBeInTheDocument()
})

it('o dono e o pai: o verbete, o hebraico, a transliteração, o elemento teofórico e a identificação', async () => {
  abrir('/item/PE00005')
  const dono = await valorDe('Dono')
  expect(within(dono).getByRole('link', { name: 'Gemarias' })).toHaveAttribute('href', `/verbete/${GEMARIAS}`)
  expect(within(dono).getByText('גמריהו')).toHaveAttribute('lang', 'he')
  expect(within(dono).getByText('gmryhw').tagName).toBe('I')
  expect(within(dono).getByRole('link', { name: '-yhw' })).toHaveAttribute('href', `/verbete/${YHW}`)
  expect(within(dono).getByRole('link', { name: 'JHWH' })).toHaveAttribute('href', `/verbete/${JHWH}`)
  expect(dono).toHaveTextContent('talvez Gemarias, filho de Safã (Jr 36,10.12.25)')
  const pai = await valorDe('Pai')
  expect(within(pai).getByRole('link', { name: 'Safã' })).toBeInTheDocument()
})

it('a leitura divergente do PN em primeiro lugar, e a da CSSL embaixo, cada uma com a marca; o título; o fragmento sem verbete', async () => {
  abrir('/item/F200002')
  const dono = await valorDe('Dono')
  expect(within(dono).getByText('ʿzʾ').tagName).toBe('I')
  // a ordem das leituras de um selo epigráfico (pedido do usuário, 31/12/2026): o PN, com o Onomasticon, antes da CSSL
  expect(within(dono).getAllByTestId('marca-da-fonte').map((m) => m.querySelector('.marca-skc')!.textContent)).toEqual(['PN', 'CSSL'])
  expect(dono.textContent!.indexOf('ʿzʾ')).toBeLessThan(dono.textContent!.indexOf('ʿzʿ'))
  expect(dono).toHaveTextContent('servo do rei')
  const pai = await valorDe('Pai')
  expect(pai).toHaveTextContent('b[')
  expect(pai).toHaveTextContent('fragmento')
  expect(within(pai).queryByRole('link')).toBeNull()
  expect(within(dono).getByRole('link', { name: 'Uza' })).toBeInTheDocument()
  expect(within(dono).getByRole('link', { name: 'servo do rei' })).toBeInTheDocument()
  expect(await valorDe('Inscrição')).toHaveTextContent('Língua: aramaico ou amonita (Avigad e Sass 1997, nº 1110)')
  const avo = await valorDe('Avô')
  expect(within(avo).getByRole('link', { name: '-yhw' })).toBeInTheDocument()
})

it('o verbete do nome: «Nome pessoal», a transliteração em itálico, o elemento teofórico e o fora da CSSL', async () => {
  renderizarRota(`/verbete/${GEMARIAS}`)
  expect(await screen.findByText(/^Nome pessoal ·/)).toBeInTheDocument()
  const dados = screen.getByRole('region', { name: 'Dados do verbete' })
  expect(within(dados).getByText('gmryhw').tagName).toBe('I')
  expect(within(dados).getByRole('link', { name: '-yhw' })).toHaveAttribute('href', `/verbete/${YHW}`)
  // as bases sempre na caixa (usuário, 04/12 09:34): [ONOM] no elemento e no fora da CSSL, com o nome inteiro para o leitor de tela
  expect(dados).toHaveTextContent('5 óstracos (Arad ×3, Jerusalém, Laquis)')
  const marcas = within(dados).getAllByTestId('marca-da-fonte')
  expect(marcas.map((m) => m.querySelector('.marca-skc')!.textContent)).toEqual(['ONOM', 'ONOM'])
  expect(marcas[0]).toHaveTextContent('(Onomasticon.net)')
  expect(dados.textContent).not.toMatch(/·\s*Onomasticon\.net/)
  expect(dados).toHaveTextContent('hebraico')
})

it('o verbete do elemento lista os nomes com ele', async () => {
  renderizarRota(`/verbete/${YHW}`)
  const secao = await screen.findByRole('region', { name: 'Nomes pessoais com este elemento' })
  expect(within(secao).getByRole('link', { name: /Gemarias/ })).toHaveAttribute('href', `/verbete/${GEMARIAS}`)
})

it('a busca pelo nome: o cartão do verbete «nome pessoal» com o hebraico e a transliteração', async () => {
  const { caminhoDaBusca } = await import('../busca/url')
  renderizarRota(caminhoDaBusca('Gemarias'))
  const cartao = await screen.findByRole('region', { name: 'Verbete correspondente' })
  expect(cartao).toHaveTextContent(/Verbete · nome pessoal/)
  expect(within(cartao).getByText('גמריהו')).toHaveAttribute('dir', 'rtl')
  expect(within(cartao).getByText('gmryhw').tagName).toBe('I')
  expect(cartao).toHaveTextContent('-yhw, JHWH')
})
