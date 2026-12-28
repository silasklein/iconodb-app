import { render, screen } from '@testing-library/react'
import { ValorComFontes, type ValorDoLivro } from './NaPagina'

const v = (chave: string, texto: string | null, marca: string): ValorDoLivro => ({ chave, texto, marca, conteudo: texto ?? 'medidas' })
const marcas = () => screen.getAllByTestId('marca-da-fonte').map((m) => m.textContent)

describe('o mesmo dado em mais de um livro (28/12/2026)', () => {
  it('aparece uma vez, com as marcas de todos; o diferente fica à parte, na ordem dos livros', () => {
    const { container } = render(<ValorComFontes doLivro={[v('a', '10 x 5 mm', 'TESTE II'), v('b', '1 cm', 'OUTRO'), v('c', '10 x 5 mm.', 'TESTE I')]} registros={[]} campo={null} idioma="pt" />)
    expect(container.querySelectorAll('.ficha-valor')).toHaveLength(2)
    expect(container.textContent!.match(/10 x 5 mm/g)).toHaveLength(1)
    expect(marcas()).toEqual(['TESTE II', 'TESTE I', 'OUTRO'])
  })

  it('o que não se compara (sem texto) não se junta', () => {
    const { container } = render(<ValorComFontes doLivro={[v('a', null, 'TESTE'), v('b', null, 'OUTRO')]} registros={[]} campo={null} idioma="pt" />)
    expect(container.querySelectorAll('.ficha-valor')).toHaveLength(2)
  })
})
