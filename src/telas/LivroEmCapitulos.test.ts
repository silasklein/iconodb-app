/**
 * Tarefa 24a da Nunn (tela 5): os textos do livro em capítulos nas Coleções.
 */
import type { ResumoNoCapitulo } from '../banco/leitura'
import type { SubcolecaoResumo } from '../banco/tipos'
import {
  detalheDaSubcolecao,
  numeroNaLista,
  partesDaLista,
  rotuloDaSubcolecaoNoLivro,
  rotuloDoCapituloNoLivro,
  textoDaSubcolecaoAberta,
  textoDasPaginas,
  textoDoCapitulo,
} from './LivroEmCapitulos'

const r = (x: Partial<ResumoNoCapitulo>): ResumoNoCapitulo => ({
  paginas: null,
  catalogo: 0,
  figuras: 0,
  semFigura: 0,
  faixa: null,
  secoes: 0,
  sitios: 0,
  leitura: null,
  cabecalho: null,
  ...x,
})
const sub = (id: string, numero: string, titulo: string): SubcolecaoResumo => ({ id, numero, titulo, tituloDe: titulo, objetos: 1, paragrafos: null })

describe('os textos do livro em capítulos nas Coleções (tela 5)', () => {
  it('a linha do capítulo: com catálogo, o Apêndice, com figuras, sem peças', () => {
    expect(textoDoCapitulo(r({ catalogo: 40, figuras: 1, secoes: 3, faixa: 'Gl. 1–40' }))).toBe('41 peças · 3 seções · catálogo Gl. 1–40')
    expect(textoDoCapitulo(r({ sitios: 2, paginas: { de: 197, ate: 251 } }))).toBe('2 sítios · pp. 197–251')
    expect(textoDoCapitulo(r({ figuras: 24, secoes: 3, paginas: { de: 35, ate: 81 } }))).toBe('24 figuras · 3 seções · pp. 35–81')
    expect(textoDoCapitulo(r({ secoes: 3, paginas: { de: 7, ate: 12 } }))).toBe('pp. 7–12 · 3 seções')
    expect(textoDoCapitulo(r({ figuras: 1, paginas: { de: 7, ate: 7 } }))).toBe('1 figura · p. 7')
  })
  it('as páginas, o número como impresso, os rótulos de cima', () => {
    expect(textoDasPaginas({ de: 82, ate: 95 })).toBe('pp. 82–95')
    expect(numeroNaLista('A.I.1')).toBe('A. I. 1.')
    expect(numeroNaLista('B')).toBe('B.')
    expect(rotuloDoCapituloNoLivro('TESTEN', '3')).toBe('TESTEN · Capítulo 3')
    expect(rotuloDoCapituloNoLivro('NUNN', '5')).toBe('Nunn · Capítulo 5')
    expect(rotuloDoCapituloNoLivro('NUNN', null)).toBe('Nunn')
    expect(rotuloDaSubcolecaoNoLivro('TESTEN', '3', r({ cabecalho: { texto: 'C. Catálogo' } }))).toBe('TESTEN · Kap. 3 · C. Catálogo')
    expect(rotuloDaSubcolecaoNoLivro('TESTEN', '3', r({}))).toBe('TESTEN · Kap. 3')
  })
  it('o bloco e a seção: o detalhe na lista e a linha aberta', () => {
    const bloco = r({ cabecalho: { texto: 'C. Catálogo' }, faixa: 'Gl. 1–20', semFigura: 2 })
    expect(detalheDaSubcolecao(bloco)).toBe('Gl. 1–20 · 2 sem figura')
    expect(textoDaSubcolecaoAberta(bloco, 21)).toBe('21 peças · Gl. 1–20 · 2 sem figura no livro')
    const secao = r({ paginas: { de: 82, ate: 95 } })
    expect(detalheDaSubcolecao(secao)).toBe('pp. 82–95')
    expect(textoDaSubcolecaoAberta(secao, 12)).toBe('12 peças · pp. 82–95')
    expect(detalheDaSubcolecao(undefined)).toBeUndefined()
  })
  it('a lista: as seções, e cada cabeçalho do catálogo com os blocos dele', () => {
    const resumo = new Map([
      ['a', r({})],
      ['b1', r({ cabecalho: { texto: 'C. Catálogo' } })],
      ['b2', r({ cabecalho: { texto: 'C. Catálogo' } })],
      ['d', r({ cabecalho: { texto: 'D. Keramik', lang: 'de' } })],
    ])
    const { secoes, blocos } = partesDaLista([sub('a', 'A', 'Selos'), sub('b1', 'A.I.1', 'Um'), sub('b2', 'A.I.2', 'Dois'), sub('d', 'AI', 'Tigelas')], resumo)
    expect(secoes.map((s) => s.id)).toEqual(['a'])
    expect(blocos.map((b) => [b.cabecalho.texto, b.subcolecoes.map((s) => s.id)])).toEqual([
      ['C. Catálogo', ['b1', 'b2']],
      ['D. Keramik', ['d']],
    ])
  })
})
