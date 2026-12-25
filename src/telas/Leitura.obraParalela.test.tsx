/**
 * Duas obras do usuário que dizem quase o mesmo e se leem sozinhas (a tese e o livro; 24/12/2026, 21:28), sobre o pacote sintético:
 * o sinal «≠» está nas duas, cada uma com o que a outra diz, e o começo de cada capítulo leva ao da outra. Tudo inventado
 * (repositório público).
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { rmSync } from 'node:fs'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Grupo } from './Grupo'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const DA_TESE = 'PA-TESTEN-K2.B.III.2-txt-1' // em outra língua, com a tradução
const DO_LIVRO = 'PA-TESTEN-K3.A-txt-1'
let raiz: string

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTEN': `
      UPDATE unit_pt_render SET texto = 'O leão de teste ruge forte.', termos = '[]' WHERE unit_id = '${DA_TESE}';
      UPDATE unit_pt_render SET texto = 'A leoa de teste ruge pouco.', termos = '[]' WHERE unit_id = '${DO_LIVRO}';
      CREATE TABLE obra_paralela (grupo TEXT NOT NULL, ordinal INTEGER NOT NULL, nivel TEXT NOT NULL, obra TEXT NOT NULL, nome TEXT NOT NULL, outra TEXT NOT NULL, nome_da_outra TEXT NOT NULL, grupo_da_outra TEXT NOT NULL,
        geral TEXT NOT NULL, PRIMARY KEY (grupo, ordinal)) WITHOUT ROWID;
      CREATE TABLE diferenca (em TEXT NOT NULL, ordinal INTEGER NOT NULL, artigo TEXT NOT NULL, inicio INTEGER NOT NULL, fim INTEGER NOT NULL,
        livro TEXT NOT NULL, texto TEXT NOT NULL, de TEXT NOT NULL, nota INTEGER, PRIMARY KEY (em, ordinal)) WITHOUT ROWID;
      INSERT INTO obra_paralela VALUES ('GR-TESTEN-01', 1, 'capitulo', 'K2.B.III.2', 'tese', 'K3.A', 'livro', 'GR-TESTEN-02', '["O livro de teste é mais curto."]'),
        ('GR-TESTEN-02-01', 1, 'secao', 'K3.A', 'livro', 'K2.B.III.2', 'tese', 'GR-TESTEN-01', '[]'),
        ('GR-TESTEN-03', 1, 'obra', 'K2.B.III.2', 'tese', 'K3.A', 'livro', 'GR-TESTEN-02', '[]');
      INSERT INTO diferenca VALUES ('${DA_TESE}', 1, 'K3.A', 0, 6, 'O leão', 'A leoa', '${DO_LIVRO}', 0), ('${DO_LIVRO}', 1, 'K2.B.III.2', 0, 6, 'A leoa', 'O leão', '${DA_TESE}', 0),
        ('${DO_LIVRO}', 2, '2099a', 21, 26, 'pouco', '', '${DA_TESE}', 0), ('${DO_LIVRO}', 3, 'K2.B.III.2', 21, 26, 'pouco', 'forte', '${DA_TESE}', 0);`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
  instalarMatchMedia(375)
})
beforeEach(() => instalarMatchMedia(375))
afterEach(() => esquecerAbaDaLeitura())

const abrir = (rota: string) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
        <Route path="/grupo/:id" element={<Grupo />} />
      </Routes>
    </MemoryRouter>,
  )

it('na tese, o sinal está no português e abre o que o livro diz; o original fica sem sinal', async () => {
  instalarMatchMedia(1280)
  const { container } = abrir(rotaDoTrecho('TESTEN', DA_TESE))
  await screen.findByText(/de teste ruge forte/)
  const sinais = screen.getAllByRole('button', { name: 'O que o livro (K3.A) diz aqui' })
  expect(sinais).toHaveLength(1)
  expect(sinais[0]!.previousSibling?.textContent).toMatch(/O leão$/)
  fireEvent.click(sinais[0]!)
  const cartao = screen.getByRole('dialog', { name: 'No livro (K3.A)' })
  expect(cartao).toHaveTextContent('No livro K3.A«A leoa»Na tese«O leão»')
  expect(within(cartao).getByRole('link', { name: 'Ler no livro' })).toHaveAttribute('href', rotaDoTrecho('TESTEN', DO_LIVRO))
  expect(container.querySelector('.ler-versao')).toBeNull() // só no começo do capítulo
})

it('no livro, o sinal abre o que a tese diz; no mesmo lugar, o artigo e a tese vêm num cartão só', async () => {
  abrir(rotaDoTrecho('TESTEN', DO_LIVRO))
  await screen.findByText(/de teste ruge/)
  fireEvent.click(screen.getByRole('button', { name: 'O que a tese (K2.B.III.2) diz aqui' }))
  expect(screen.getByRole('dialog', { name: 'Na tese (K2.B.III.2)' })).toHaveTextContent('Na tese K2.B.III.2«O leão»No livro«A leoa»Ler na tese')
  fireEvent.click(screen.getByRole('button', { name: 'O que o artigo (2099a) e a tese (K2.B.III.2) dizem aqui' }))
  const cartao = screen.getByRole('dialog', { name: 'No artigo (2099a); Na tese (K2.B.III.2)' })
  expect(cartao).toHaveTextContent('Estas palavras não estão no artigo.')
  expect(within(cartao).getAllByRole('link').map((a) => a.textContent)).toEqual(['Ler no artigo', 'Ler na tese'])
})

it('o começo do capítulo leva ao da outra obra, com o que muda no geral; a seção e a obra inteira também', async () => {
  const { unmount } = abrir(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-txt-1'))
  const nota = await screen.findByText(/Este capítulo está também no livro/)
  expect(nota).toHaveTextContent('Este capítulo está também no livro K3.A')
  expect(nota).toHaveTextContent('abre o que o livro diz de outro modo')
  expect(within(nota).getByRole('link')).toHaveAttribute('href', '/grupo/GR-TESTEN-02')
  expect(screen.getByText('O livro de teste é mais curto.')).toBeInTheDocument()
  expect(screen.queryByText(/versão nova/i)).toBeNull()
  unmount()
  const secao = abrir('/grupo/GR-TESTEN-02-01')
  expect(await screen.findByText(/Esta seção está também na tese/)).toHaveTextContent('K2.B.III.2')
  expect(screen.queryByText('O que muda no geral')).toBeNull()
  secao.unmount()
  abrir('/grupo/GR-TESTEN-03')
  expect(await screen.findByText(/dizem quase o mesmo/)).toHaveTextContent(/^Esta obra e o livro K3\.A/)
})
