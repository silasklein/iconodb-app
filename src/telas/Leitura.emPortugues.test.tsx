/**
 * O texto que já é português no original (os artigos do usuário; SKC 3, 24/12/2026), sobre o pacote sintético com a seção
 * `K2.B.III.2` do `TESTEN` em português: uma coluna só, sem abas nem trilho; o negrito, o itálico e a citação recuada do artigo
 * (`letra_do_livro`); a obra citada no texto é um link. Tudo inventado.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { rmSync } from 'node:fs'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { comObrasCitadas, obrasDasLeituras, rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { letrasDosTrechos } from '../texto/letraDoLivro'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const UM = 'PA-TESTEN-K2.B.III.2-txt-1'
const DOIS = 'PA-TESTEN-K2.B.III.2-txt-2'
const TEXTO = 'O leão de teste (heb. teste) é forte (AUTOR, 1999, p. 3).'
let raiz: string

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTEN': `
      UPDATE passage SET language = 'pt', text = '${TEXTO}', translation_pt = '${TEXTO}', translation_state = 'reviewed' WHERE id = '${UM}';
      UPDATE unit_pt_render SET texto = '${TEXTO}' WHERE unit_id = '${UM}';
      UPDATE passage SET language = 'pt', text = 'Uma citação recuada.', translation_pt = 'Uma citação recuada.', translation_state = 'reviewed' WHERE id = '${DOIS}';
      UPDATE unit_pt_render SET texto = 'Uma citação recuada.' WHERE unit_id = '${DOIS}';
      INSERT INTO bib_ref (id, publication, passage_id, raw, bib_entry_id, status) VALUES (99001, 'TESTEN', '${UM}', 'AUTOR, 1999, p. 3', 'BIB-900001', 'resolved');`,
    comum: `
      CREATE TABLE letra_do_livro (passage TEXT NOT NULL, lingua TEXT NOT NULL, inicio INTEGER NOT NULL, fim INTEGER NOT NULL, letra TEXT NOT NULL);
      INSERT INTO letra_do_livro VALUES ('${UM}', 'pt', 2, 6, 'b'), ('${UM}', 'pt', 22, 27, 'i'), ('${DOIS}', 'pt', 0, 20, 'c');`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
  instalarMatchMedia(375)
})
afterEach(() => esquecerAbaDaLeitura())

function abrir() {
  return render(
    <MemoryRouter initialEntries={[rotaDoTrecho('TESTEN', UM)]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe.each([
  ['celular', 375],
  ['computador', 1280],
] as const)('%s', (_, largura) => {
  beforeEach(() => instalarMatchMedia(largura))

  it('uma coluna: nem abas de língua nem o original ao lado', async () => {
    const { container } = abrir()
    await screen.findByText(/O segundo|é forte/)
    expect(screen.queryByRole('tab')).toBeNull()
    expect(container.querySelector('.ler-so-pt')).not.toBeNull()
    expect(container.querySelectorAll(`[data-trecho="${UM}"]`)).toHaveLength(1)
    expect(screen.queryByText(/tradução automática/)).toBeNull()
  })

  it('o negrito e o itálico do artigo, a citação recuada e a obra citada como link', async () => {
    const { container } = abrir()
    await screen.findByText(/é forte/)
    const linha = container.querySelector<HTMLElement>(`[data-trecho="${UM}"]`)!
    expect(linha).toHaveTextContent(TEXTO)
    expect([...linha.querySelectorAll('b, strong')].map((x) => x.textContent)).toEqual(['leão'])
    expect([...linha.querySelectorAll('i, em')].map((x) => x.textContent)).toEqual(['teste'])
    expect(within(linha).getByRole('link', { name: /AUTOR, 1999, p\. 3/ })).toHaveAttribute('href', expect.stringContaining('BIB-900001'))
    expect(container.querySelector(`[data-trecho="${DOIS}"] .ler-citacao`)).toHaveTextContent('Uma citação recuada.')
    expect(linha.querySelector('.ler-citacao')).toBeNull()
  })
})

it('as letras de vários trechos de uma vez; o trecho sem letra fica de fora', async () => {
  const letras = await letrasDosTrechos([UM, DOIS, 'PA-TESTEN-K2.B.III.1-txt-1'])
  expect([...letras.keys()]).toEqual([UM, DOIS])
  expect(letras.get(UM)).toEqual({ pt: [{ inicio: 2, fim: 6, negrito: true }, { inicio: 22, fim: 27 }], original: [] })
  expect(letras.get(DOIS)).toEqual({ pt: [], original: [], recuada: true })
  expect(await letrasDosTrechos([])).toEqual(new Map())
})

it('as obras que as leituras em português citam, para a página da peça; as dos livros em outra língua não', async () => {
  const pt = { publicacao: 'TESTEN', passagemId: UM, lingua: 'pt' }
  expect(await obrasDasLeituras([pt])).toEqual(new Map([[UM, [{ bruto: 'AUTOR, 1999, p. 3', bibId: 'BIB-900001' }]]]))
  expect(await obrasDasLeituras([{ ...pt, lingua: 'de' }])).toEqual(new Map())
  // o artigo que o usuário publicou em inglês entra também
  expect(comObrasCitadas({ publicacao: 'KLEIN', lingua: 'en' })).toBe(true)
})
