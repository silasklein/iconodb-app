import { curtaDaObra } from './obras'

const csl = (nomes: string[], anos: number[], etal = false) => ({ author: [...nomes.map((family) => ({ family })), ...(etal ? [{ literal: 'et al.' }] : [])], issued: { 'date-parts': anos.map((a) => [a]) } })

describe('o nome curto da obra', () => {
  it('é o da primeira citação, quando ela traz o ano, é uma sigla, ou não há outra', () => {
    expect(curtaDaObra({ TESTE: ['Autora 1999'] }, csl(['Autora'], [1999]))).toBe('Autora 1999')
    expect(curtaDaObra({ TESTE: ['TESTB'] }, csl(['Autora'], [1999]))).toBe('TESTB')
    expect(curtaDaObra({ TESTE: ['Autora, Selos sonhados'] }, null)).toBe('Autora, Selos sonhados')
    expect(curtaDaObra({}, csl(['Autora'], [1999]))).toBeNull()
  })
  it('a que o livro cita pelas primeiras palavras do título fica com os autores e o ano, como as outras', () => {
    const citada = { TESTEK: ['Autora, Selos sonhados'] }
    expect(curtaDaObra(citada, csl(['Autora'], [1958]))).toBe('Autora 1958')
    expect(curtaDaObra(citada, csl(['Autora', 'Autor'], [1914, 1953]))).toBe('Autora e Autor 1914–1953')
    expect(curtaDaObra(citada, csl(['Autora', 'Autor', 'Outra'], [1960]))).toBe('Autora, Autor e Outra 1960')
    expect(curtaDaObra(citada, csl(['Autora'], [1930], true))).toBe('Autora et al. 1930')
    expect(curtaDaObra(citada, { editor: [{ family: 'Editora' }], issued: { 'date-parts': [[1927]] } })).toBe('Editora 1927')
  })
})
