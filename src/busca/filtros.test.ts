/** As chaves, os anos e o endereço dos filtros da busca avançada (26/12/2026). */
import { alternarFiltro, escreverAnos, grupoValido, lerAnos, nosAnos, quantosFiltros, textoDosAnos, type Filtros } from './filtros'
import { lerParametros, montarParametros } from './url'

describe('alternarFiltro', () => {
  it('liga e desliga; a chave sem valores some', () => {
    const um = alternarFiltro({}, 'periodo', 'F1')
    expect(um).toEqual({ periodo: ['F1'] })
    expect(alternarFiltro(um, 'periodo', 'F2')).toEqual({ periodo: ['F1', 'F2'] })
    expect(alternarFiltro(um, 'periodo', 'F1')).toEqual({})
  })
  it('um motivo pedido deixa de estar excluído, e o contrário', () => {
    const f: Filtros = { motivo: ['A', 'B'], semMotivo: ['C'] }
    expect(alternarFiltro(f, 'semMotivo', 'A')).toEqual({ motivo: ['B'], semMotivo: ['C', 'A'] })
    expect(alternarFiltro(f, 'motivo', 'C')).toEqual({ motivo: ['A', 'B', 'C'] })
  })
  it('conta os valores, não o modo dos motivos', () => {
    expect(quantosFiltros({ motivo: ['A', 'B'], qualquerMotivo: true, anos: ['-1000..'] })).toBe(3)
  })
})

describe('os anos', () => {
  it.each([
    ['-1000..-700', { de: -1000, ate: -700 }, '1000–700 aEC'],
    ['-700..-1000', { de: -1000, ate: -700 }, '1000–700 aEC'],
    ['-1000..', { de: -1000, ate: null }, 'desde 1000 aEC'],
    ['..-700', { de: null, ate: -700 }, 'até 700 aEC'],
    ['-50..100', { de: -50, ate: 100 }, '50 aEC–100 dC'],
  ])('%s', (valor, lido, texto) => {
    expect(lerAnos(valor)).toEqual(lido)
    expect(textoDosAnos(lerAnos(valor)!)).toBe(texto)
  })
  it.each([[undefined], [''], ['..'], ['abc'], ['-1000'], ['1e5..2']])('%s não é um intervalo', (valor) => expect(lerAnos(valor)).toBeNull())
  it('escreve o que lê', () => {
    expect(escreverAnos({ de: -1000, ate: -700 })).toBe('-1000..-700')
    expect(escreverAnos({ de: null, ate: null })).toBeNull()
  })
  it('vale o intervalo do objeto que cruza o pedido, nas pontas também', () => {
    const pedido = { de: -1000, ate: -700 }
    expect(nosAnos([[-1200, -1000]], pedido)).toBe(true)
    expect(nosAnos([[-700, -500]], pedido)).toBe(true)
    expect(nosAnos([[-1500, -100]], pedido)).toBe(true)
    expect(nosAnos([[-1500, -1001]], pedido)).toBe(false)
    expect(nosAnos([[-1500, -1200], [-900, -800]], pedido)).toBe(true)
    expect(nosAnos([], pedido)).toBe(false)
    expect(nosAnos([[-600, -500]], { de: -1000, ate: null })).toBe(true)
  })
})

describe('no endereço', () => {
  it('ida e volta com motivos, exclusões, anos e o modo', () => {
    const original = { q: '', escopo: 'tudo' as const, filtros: { motivo: ['GL-1', 'GL-2'], semMotivo: ['GL-3'], anos: ['-1000..-700'], material: ['argila'], qualquerMotivo: true as const } }
    expect(lerParametros(montarParametros(original))).toEqual(original)
  })
  it('com um motivo só, «Qualquer um» e «Todos juntos» são o mesmo: não vai no endereço', () => {
    expect(montarParametros({ q: '', escopo: 'tudo', filtros: { motivo: ['GL-1'], qualquerMotivo: true } }).toString()).toBe('q=&motivo=GL-1')
  })
  it('o painel do celular só aceita um grupo que existe', () => {
    expect(grupoValido('periodo')).toBe(true)
    expect(grupoValido('nada')).toBe(false)
    expect(grupoValido(null)).toBe(false)
  })
})
