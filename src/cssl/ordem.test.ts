// @vitest-environment node
/** A ordem das imagens de um objeto com a CSSL (regra do usuário): a primeira é sempre um desenho de traço quando houver. */
import { describe, expect, it } from 'vitest'
import type { Imagem } from '../banco/consultas'
import type { ImagemCssl, RegistroCssl } from './consultas'
import { eImagemDaCssl, eImagemDoGgg, imagensComCssl } from './ordem'

const livro = (id: string, modo: 'traco' | 'tons', ordinal: number): Imagem => ({
  id, itemId: 'TESTE-0001', ordinal, display_mode: modo, tela: `${id}.webp`, miniatura: null, largura: 10, altura: 10, credito: null, rotacao: null,
})
const cssl = (n: number, tipo: 'desenho' | 'foto', credito = '© Teste/OBO · CSSL, Teste-CSSL 1 · CC BY-NC-ND 4.0'): ImagemCssl => ({
  id: `CSSL-U-${n}`, itemId: 'TESTE-0001', ordinal: n, display_mode: tipo === 'desenho' ? 'traco' : 'tons', tela: null, miniatura: null,
  largura: 10, altura: 10, credito, rotacao: null, uuid: 'U', vista: tipo === 'desenho' ? 'drawingBase' : 'photoBase',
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
  it('o desenho pequeno de um livro digitalizado vem depois dos da CSSL; sem desenho dela, continua o primeiro', () => {
    const u = livro('IMG-UEHLINGER-2099-001-1', 'traco', 1)
    expect(imagensComCssl([u], [registro([cssl(1, 'desenho'), cssl(2, 'foto')])]).map((i) => [i.id, i.ordinal])).toEqual([['CSSL-U-1', 1], ['CSSL-U-2', 2], [u.id, 3]])
    expect(imagensComCssl([livro('IMG-1', 'traco', 1), { ...u, ordinal: 2 }], [registro([cssl(1, 'desenho')])]).map((i) => i.id)).toEqual(['IMG-1', 'CSSL-U-1', u.id])
    expect(imagensComCssl([u], [registro([cssl(1, 'foto')])]).map((i) => i.id)).toEqual([u.id, 'CSSL-U-1'])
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
  it('volumes VI e VII (pelo crédito; 05/12/2026): as imagens deles vêm primeiro, antes do desenho do IPIAO e da outra CSSL', () => {
    const vii = { ...registro([cssl(5, 'foto', '© CSSL VII · CSSL, Megiddo 508 · CC BY-NC-ND 4.0'), cssl(4, 'desenho', '© CSSL VII · CSSL, Megiddo 508 · CC BY-NC-ND 4.0')]), uuid: 'V' }
    const r = imagensComCssl([livro('IMG-IPIAO-0315-1', 'traco', 1), livro('IMG-GGG-0034c-1', 'traco', 2)], [registro([cssl(1, 'desenho')]), vii])
    expect(r.map((i) => [i.id, i.ordinal])).toEqual([['CSSL-U-4', 1], ['IMG-IPIAO-0315-1', 2], ['CSSL-U-5', 3], ['CSSL-U-1', 4]])
  })
  it('o crédito do VI também vale; uma imagem de outro volume não', () => {
    const vi = cssl(2, 'desenho', '© CSSL VI (Uehlinger et al. 2025) · CSSL, Lachish 1 · CC BY-NC-ND 4.0')
    const r = imagensComCssl([livro('IMG-IPIAO-0001-1', 'traco', 1)], [registro([cssl(1, 'desenho'), vi])])
    expect(r.map((i) => i.id)).toEqual(['CSSL-U-2', 'IMG-IPIAO-0001-1', 'CSSL-U-1'])
  })
  it('VII só com a prancha (PNG, sem desenho): o desenho do livro continua o primeiro', () => {
    const p = cssl(7, 'foto', '© CSSL VII · CSSL, Megiddo 238 · CC BY-NC-ND 4.0')
    const r = imagensComCssl([livro('IMG-IPIAO-0001-1', 'traco', 1)], [registro([p])])
    expect(r.map((i) => i.id)).toEqual(['IMG-IPIAO-0001-1', 'CSSL-U-7'])
  })
  it('volume VII sem imagem: vale a regra de antes', () => {
    const r = imagensComCssl([livro('IMG-IPIAO-0315-1', 'traco', 1)], [registro([cssl(1, 'desenho')]), registro([])])
    expect(r.map((i) => i.id)).toEqual(['IMG-IPIAO-0315-1', 'CSSL-U-1'])
  })
  it('a publicação do usuário (23/12/2026): o desenho do artigo primeiro, a figura composta depois, e só então os outros livros e a CSSL', () => {
    const revisado = cssl(1, 'desenho', '© CSSL VII · CSSL, Megiddo 207 · CC BY-NC-ND 4.0')
    const r = imagensComCssl(
      [livro('IMG-GGG-0294-1', 'traco', 1), livro('IMG-IPIAO-0315-1', 'traco', 2), livro('IMG-KLEIN-2026a-f11.3-1', 'traco', 3), livro('IMG-KLEIN-2026a-f11.3-2', 'tons', 4)],
      [registro([revisado, cssl(2, 'foto')])],
    )
    expect(r.map((i) => [i.id, i.ordinal])).toEqual([['IMG-KLEIN-2026a-f11.3-1', 1], ['IMG-KLEIN-2026a-f11.3-2', 2], ['CSSL-U-1', 3], ['IMG-IPIAO-0315-1', 4], ['CSSL-U-2', 5]])
  })
  it('a publicação do usuário sem CSSL e com outro livro: a dela também vem antes', () => {
    const r = imagensComCssl([livro('IMG-GGG-0294-1', 'traco', 1), livro('IMG-KLEIN-2026a-f11.5-1', 'traco', 2)], [])
    expect(r.map((i) => i.id)).toEqual(['IMG-KLEIN-2026a-f11.5-1', 'IMG-GGG-0294-1'])
  })
  it('a publicação do usuário sem desenho da peça: vale a ordem de sempre', () => {
    const r = imagensComCssl([livro('IMG-IPIAO-0315-1', 'traco', 1), livro('IMG-KLEIN-2026a-f11.5-1', 'tons', 2)], [registro([cssl(1, 'desenho')])])
    expect(r.map((i) => i.id)).toEqual(['IMG-IPIAO-0315-1', 'IMG-KLEIN-2026a-f11.5-1', 'CSSL-U-1'])
  })
  it('a entrada da CSSL escrita pelo usuário (Tell en-Naṣbeh, 2/1/2027): o desenho dela abre, a prancha composta é a segunda, antes até das publicações dele', () => {
    const credito = '© CSSL, Tell en-Naṣbeh (provisório) · CSSL, Tell en-Naṣbeh 999 · CC BY-NC-ND 4.0'
    const r = imagensComCssl(
      [livro('IMG-GGG-0294-1', 'traco', 1), livro('IMG-IPIAO-0315-1', 'traco', 2), livro('IMG-KLEIN-2026a-f11.3-1', 'traco', 3), livro('IMG-UEHLINGER-2099-001-1', 'traco', 4)],
      [registro([cssl(1, 'desenho', credito), cssl(2, 'foto', credito)])],
    )
    expect(r.map((i) => [i.id, i.ordinal])).toEqual([['CSSL-U-1', 1], ['CSSL-U-2', 2], ['IMG-KLEIN-2026a-f11.3-1', 3], ['IMG-IPIAO-0315-1', 4], ['IMG-UEHLINGER-2099-001-1', 5]])
  })
  it('a entrada dele só com a prancha: a prancha não passa à frente de um desenho', () => {
    const credito = '© CSSL, Tell en-Naṣbeh (provisório) · CSSL, Tell en-Naṣbeh 999 · CC BY-NC-ND 4.0'
    expect(imagensComCssl([livro('IMG-IPIAO-0315-1', 'traco', 1)], [registro([cssl(1, 'foto', credito)])]).map((i) => i.id)).toEqual(['IMG-IPIAO-0315-1', 'CSSL-U-1'])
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
