/**
 * Plano 5 (aprovado em 23/12/2026): a citação da hipótese em português. No texto, a palavra marcada e, com a hipótese aberta, a frase
 * inteira acesa; no painel, a citação em português e, embaixo, a da fonte; no verbete, a citação em português.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'
import { Verbete } from '../telas/Verbete'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const TEXTO = [...'No verso está o sinal 𓀀 ao lado de um leão-de-teste de cauda erguida; talvez uma estrela de prova.']
/** Como o pacote grava: a posição em code points. */
const vao = (trecho: string) => {
  const i = TEXTO.join('').indexOf(trecho)
  const ini = [...TEXTO.join('').slice(0, i)].length
  return { $i: ini, $f: ini + [...trecho].length }
}

beforeAll(async () => {
  usarMotor(await bancoDeTeste({ escrita: true }))
  await executar('PRAGMA ignore_check_constraints = 1') // o pacote sintético é de antes do `frase`
  const gravar = (id: string, trecho: string, gl: string | null) =>
    executar("UPDATE pub_TESTE.hypothesis_anchor_pt SET metodo = 'frase', gl_id = $gl, pt_start = $i, pt_end = $f WHERE hypothesis_id = $id", { $id: id, $gl: gl, ...vao(trecho) })
  await gravar('HY-900003', 'leão-de-teste de cauda erguida', 'GL-900001')
  await gravar('HY-900004', 'talvez uma estrela de prova', null)
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => usarMotor(null))
beforeEach(() => instalarMatchMedia(1280))

const abrir = (caminho: string) =>
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
        <Route path="/verbete" element={<Verbete id="GL-900001" pagina voltarPara="/glossario" computador={false} />} />
      </Routes>
    </MemoryRouter>,
  )

it('no texto, a palavra marcada; aberta, a frase inteira acesa; no painel, o português antes do original', async () => {
  abrir('/item/CA00002?hipotese=HY-900003')
  const painel = await screen.findByRole('dialog')
  const pt = await within(painel).findByText((_, el) => el?.className === 'painel-hipotese-citacao-pt')
  expect(pt).toHaveTextContent('“leão-de-teste de cauda erguida”')
  expect(pt).toHaveAttribute('lang', 'pt-BR')
  const original = within(painel).getByText('»Testlöwen mit erhobenem Schwanz«')
  expect(original).toHaveAttribute('lang', 'de')
  expect(pt.compareDocumentPosition(original) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  // a palavra marcada (com o rótulo para o leitor de tela) e o resto da frase
  await waitFor(() => expect([...document.querySelectorAll('.leitura .frase-acesa')].map((e) => e.textContent)).toEqual([expect.stringMatching(/^leão-de-teste, hipótese/), ' de cauda erguida']))
})

it('sem verbete na frase, a frase toda abre a hipótese', async () => {
  abrir('/item/CA00002')
  const marca = await screen.findByText('talvez uma estrela de prova')
  expect(document.querySelector('.frase-acesa')).toBeNull()
  await userEvent.click(marca)
  expect(await screen.findByRole('dialog')).toHaveTextContent('“talvez uma estrela de prova”')
})

it('no verbete, a lista de hipóteses cita em português; a hipótese de um pacote de antes, no original', async () => {
  abrir('/verbete')
  const citacao = await screen.findByText((_, el) => el?.className === 'hipotese-citacao' && el.textContent === '“leão-de-teste de cauda erguida”')
  expect(citacao).toHaveAttribute('lang', 'pt-BR')
  expect(screen.queryByText(/mit erhobenem Schwanz/)).toBeNull()
  expect(screen.getAllByText(/Testlöwen/).length).toBeGreaterThan(0)
})
