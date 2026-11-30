// @vitest-environment node
/** A ordem das imagens de um objeto com a CSSL (regra do usuário): a primeira é sempre um desenho de traço quando houver. */
import { describe, expect, it } from 'vitest'
import type { Imagem } from '../banco/consultas'
import type { ImagemCssl, RegistroCssl } from './consultas'
import { eImagemDaCssl, eImagemDoGgg, imagensComCssl } from './ordem'

const livro = (id: string, modo: 'traco' | 'tons', ordinal: number): Imagem => ({
  id, itemId: 'TESTE-0001', ordinal, display_mode: modo, tela: `${id}.webp`, miniatura: null, largura: 10, altura: 10, credito: null, rotacao: null,
})
const cssl = (n: number, tipo: 'desenho' | 'foto'): ImagemCssl => ({
  id: `CSSL-U-${n}`, itemId: 'TESTE-0001', ordinal: n, display_mode: tipo === 'desenho' ? 'traco' : 'tons', tela: null, miniatura: null,
  largura: 10, altura: 10, credito: '© Teste/OBO · CSSL, Teste-CSSL 1 · CC BY-NC-ND 4.0', rotacao: null, uuid: 'U', vista: tipo === 'desenho' ? 'drawingBase' : 'photoBase',
  tipo, mmPorPx: 0.01, licenca: 'CC BY-NC-ND 4.0', licencaUrl: 'u',
})
const registro = (imagens: ImagemCssl[]): RegistroCssl => ({
  uuid: 'U', identificador: 'Teste-CSSL 1', doi: null, sitio: 'Tell Teste', objeto: null, contexto: null, datacao: null, acervo: null, bibliografia: null,
  iconografia: null, lingua: 'de', pt: {}, links: {}, ligacoes: [], imagens,
})

describe('imagensComCssl', () => {
  it('sem CSSL, as do livro como estão', () => {
    const l = [livro('IMG-1', 'traco', 1)]
    expect(imagensComCssl(l, [])).toEqual(l)
  })
  it('o livro tem desenho: ele continua o primeiro; depois os desenhos e as fotos da CSSL, renumerados', () => {
    const r = imagensComCssl([livro('IMG-1', 'traco', 1), livro('IMG-2', 'tons', 2)], [registro([cssl(1, 'desenho'), cssl(2, 'foto')])])
    expect(r.map((i) => [i.id, i.ordinal])).toEqual([['IMG-1', 1], ['IMG-2', 2], ['CSSL-U-1', 3], ['CSSL-U-2', 4]])
  })
  it('o livro só tem foto: o desenho da CSSL vem primeiro, depois o livro, depois as fotos da CSSL', () => {
    const r = imagensComCssl([livro('IMG-1', 'tons', 1)], [registro([cssl(1, 'desenho'), cssl(2, 'desenho'), cssl(3, 'foto')])])
    expect(r.map((i) => i.id)).toEqual(['CSSL-U-1', 'CSSL-U-2', 'IMG-1', 'CSSL-U-3'])
    expect(r[0]!.display_mode).toBe('traco')
  })
  it('sem imagem do livro: os desenhos da CSSL primeiro', () => {
    expect(imagensComCssl([], [registro([cssl(2, 'foto'), cssl(1, 'desenho')])]).map((i) => i.id)).toEqual(['CSSL-U-1', 'CSSL-U-2'])
  })
  it('a CSSL sem desenho: o livro primeiro', () => {
    expect(imagensComCssl([livro('IMG-1', 'tons', 1)], [registro([cssl(1, 'foto')])]).map((i) => i.id)).toEqual(['IMG-1', 'CSSL-U-1'])
  })
  it('as do GGG e do GGIG cedem às da CSSL; as do IPIAO ficam (30/11/2026)', () => {
    const r = imagensComCssl(
      [livro('IMG-GGG-0163a-1', 'traco', 1), livro('IMG-GGIG-0163a-1', 'traco', 2), livro('IMG-IPIAO-1104-1', 'tons', 3)],
      [registro([cssl(1, 'desenho'), cssl(2, 'foto')])],
    )
    expect(r.map((i) => [i.id, i.ordinal])).toEqual([['CSSL-U-1', 1], ['IMG-IPIAO-1104-1', 2], ['CSSL-U-2', 3]])
  })
  it('sem imagem da CSSL, as do GGG ficam', () => {
    const l = [livro('IMG-GGG-0163a-1', 'traco', 1)]
    expect(imagensComCssl(l, [registro([])])).toEqual(l)
  })
  it('eImagemDoGgg', () => {
    expect(eImagemDoGgg({ id: 'IMG-GGG-0163a-1' })).toBe(true)
    expect(eImagemDoGgg({ id: 'IMG-GGIG-0163a-1' })).toBe(true)
    expect(eImagemDoGgg({ id: 'IMG-IPIAO-1104-1' })).toBe(false)
    expect(eImagemDoGgg({ id: 'CSSL-U-1' })).toBe(false)
  })
  it('eImagemDaCssl', () => {
    expect(eImagemDaCssl({ id: 'CSSL-U-1' })).toBe(true)
    expect(eImagemDaCssl({ id: 'IMG-TESTE-0001-1' })).toBe(false)
  })
})
