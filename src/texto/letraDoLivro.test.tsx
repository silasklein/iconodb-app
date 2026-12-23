/** O negrito e o itálico do livro nos números de um quadro (passo 3b, 23/12/2026). Tabela inventada. */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { Leitura } from '../item/Leitura'

const PT = 'Tabela de teste\nFaces\t1, 2\nMedidas\tA. 28; L. 11'
const FR = 'Tableau de test\nFaces\t1, 2\nMesures\tH. 28 ; l. 11'
const lugar = (t: string, x: string) => [t.indexOf(x), t.indexOf(x) + x.length]

describe('a letra do livro', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar('CREATE TABLE main.letra_do_livro (passage TEXT, lingua TEXT, inicio INTEGER, fim INTEGER, letra TEXT)')
    for (const [lingua, t, x, letra] of [['pt', PT, 'A. 28', 'b'], ['pt', PT, 'L. 11', 'i'], ['fr', FR, 'H. 28', 'b'], ['fr', FR, 'l. 11', 'i']] as const) {
      const [i, f] = lugar(t, x)
      await executar('INSERT INTO main.letra_do_livro VALUES ($p, $l, $i, $f, $x)', { $p: 'PA-TESTE-cat-3', $l: lingua, $i: i!, $f: f!, $x: letra })
    }
  })
  afterAll(() => usarMotor(null))
  const ver = (props: Partial<Parameters<typeof Leitura>[0]> = {}) =>
    render(
      <MemoryRouter>
        <Leitura fonte="TESTE: 1" publicacao="TESTE" texto={PT} original={FR} lingua="fr" termos={[]} ancoras={[]} trechoId="PA-TESTE-cat-3" {...props} />
      </MemoryRouter>,
    )

  it('no português: o negrito, o itálico e a legenda; o texto não muda', async () => {
    ver()
    expect(await screen.findByText('A. 28')).toHaveProperty('tagName', 'B')
    expect(screen.getByText('L. 11')).toHaveProperty('tagName', 'I')
    expect(screen.getByText(/restituído/)).toBeInTheDocument()
    expect(screen.getAllByRole('row').map((l) => l.textContent)).toEqual(['Faces1, 2', 'MedidasA. 28; L. 11'])
  })
  it('no original também', async () => {
    ver({ idioma: 'de' })
    expect(await screen.findByText('H. 28')).toHaveProperty('tagName', 'B')
    expect(screen.getByText('l. 11')).toHaveProperty('tagName', 'I')
  })
  it('outro trecho, ou um texto sem quadro, fica sem a letra e sem a legenda', async () => {
    ver({ trechoId: 'PA-OUTRO-cat-3' })
    await new Promise((r) => setTimeout(r, 50))
    expect(document.querySelector('b, i')).toBeNull()
    expect(screen.queryByText(/restituído/)).toBeNull()
  })
})
