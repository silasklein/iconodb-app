/**
 * Segunda passada da CSSL (Tarefa 6): as hipóteses da CSSL na página do objeto, em «Hipóteses por nível», com a fonte
 * «CSSL <identificador>», como as dos livros; a acessibilidade é a da seção (os grupos por nível e os botões nomeados).
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComHipotesesDaCssl } from '../../tests/suporte/csslComHipoteses'
import { usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let pacote: { raiz: string; limpar: () => void }
beforeAll(async () => {
  pacote = pacoteComHipotesesDaCssl()
  usarMotor(await bancoDeTeste({ raiz: pacote.raiz }))
  Element.prototype.scrollIntoView = vi.fn()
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

async function secaoDeHipoteses() {
  const botao = await screen.findByRole('button', { name: /^Hipóteses por nível/ })
  if (botao.getAttribute('aria-expanded') !== 'true') await userEvent.click(botao)
  return screen.getByRole('region', { name: 'Hipóteses por nível' })
}

it('a peça só da CSSL lista as hipóteses dela por nível; o painel mostra a citação no original, com a língua dele, e a origem CSSL', async () => {
  abrir('/item/SD00001')
  const secao = await secaoDeHipoteses()
  const linhas = within(secao).getAllByRole('link').filter((l) => l.hasAttribute('data-hipotese-linha'))
  expect(linhas.map((l) => l.getAttribute('data-hipotese-linha')).sort()).toEqual(['HY-990002', 'HY-990003'])
  expect(linhas.find((l) => l.getAttribute('data-hipotese-linha') === 'HY-990002')).toHaveTextContent('deus')
  await userEvent.click(linhas.find((l) => l.getAttribute('data-hipotese-linha') === 'HY-990002')!)
  const painel = await screen.findByRole('dialog')
  const citacao = within(painel).getByText('»probably Horus«')
  expect(citacao).toHaveAttribute('lang', 'en')
  expect(within(painel).getByText(/CSSL Tell Novo 7/)).toBeInTheDocument()
})

it('com dúvida (22/12/2026): o sinal no subtítulo e no cabeçalho do painel, e a frase inteira da fonte; afirmada, nem um nem outro', async () => {
  abrir('/item/SD00001')
  const subtitulo = await screen.findByTestId('item-motivo')
  expect(subtitulo).toHaveTextContent(/^provável leão-de-teste$/)
  expect(subtitulo.querySelector('[data-certeza="probable"]')).not.toBeNull()
  const secao = await secaoDeHipoteses()
  await userEvent.click(secao.querySelector<HTMLElement>('[data-hipotese-linha="HY-990002"]')!)
  const painel = await screen.findByRole('dialog')
  expect(painel.querySelector('.painel-hipotese-etiqueta')).toHaveTextContent('Iconográfico provável')
  expect(painel.querySelector('.painel-hipotese-etiqueta [data-certeza="probable"]')).not.toBeNull()
  // sem tradução, a frase é a do original, com a língua dita
  const frase = await within(painel).findByRole('region', { name: 'O que a fonte diz' })
  expect(within(frase).getByRole('heading')).toHaveTextContent('O que a fonte diz · em inglês')
  expect(within(frase).getByText('Standing god, probably Horus, before him a lion.')).toHaveAttribute('lang', 'en')
  await userEvent.click(secao.querySelector<HTMLElement>('[data-hipotese-linha="HY-990003"]')!)
  await waitFor(() => expect(screen.getByRole('dialog').querySelector('.painel-hipotese-etiqueta')).toHaveTextContent('Pré-iconográfico afirmada'))
  expect(screen.queryByRole('region', { name: 'O que a fonte diz' })).toBeNull()
})

it('o objeto ligado mostra a hipótese da CSSL junto às do livro, com a origem CSSL', async () => {
  abrir('/item/PE00005')
  const secao = await secaoDeHipoteses()
  const linha = within(secao).getAllByRole('link').find((l) => l.getAttribute('data-hipotese-linha') === 'HY-990001')
  expect(linha).toBeDefined()
  await userEvent.click(linha!)
  const painel = await screen.findByRole('dialog')
  expect(within(painel).getByText('»leão-de-teste«')).toHaveAttribute('lang', 'de')
  expect(within(painel).getByText(/CSSL Teste-CSSL 1/)).toBeInTheDocument()
})

it('o verbete lista as hipóteses da CSSL com a citação na língua da descrição', async () => {
  const { Verbete } = await import('../telas/Verbete')
  render(
    <MemoryRouter initialEntries={['/glossario/GL-900001']}>
      <Verbete id="GL-900001" pagina voltarPara="/glossario" computador />
    </MemoryRouter>,
  )
  expect(await screen.findByText('»probably Horus«')).toHaveAttribute('lang', 'en')
  expect(screen.getByText('»leão-de-teste«')).toHaveAttribute('lang', 'de')
})
