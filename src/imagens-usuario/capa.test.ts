// @vitest-environment node
/** A capa é a primeira imagem do carrossel (31/12/2026): sobre o estado do usuário e o pacote sintético. Só ids TESTE. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { imagensDosObjetos, item, resumosDosObjetos } from '../banco/consultas'
import type { Imagem } from '../banco/tipos'
import { csslDosItens } from '../cssl/consultas'
import { imagensComCssl } from '../cssl/ordem'
import { estadoAtual, registrar } from '../usuario/estado'
import { ligadosA, primeiraDaPagina, temImagensMexidas } from './capa'
import { separarAsDeFora } from './deFora'

beforeAll(async () => usarMotor(await bancoDeTeste()))
afterAll(() => usarMotor(null))

const img = (id: string, display_mode: Imagem['display_mode'] = 'traco', fora?: Imagem['fora']): Imagem => ({
  id, itemId: id.replace(/-\d+$/, ''), ordinal: 1, display_mode, tela: null, miniatura: `imagens/${id}.webp`, largura: null, altura: null, credito: null, rotacao: null, ...(fora ? { fora } : {}),
})
const minhaImagem = (id: string, alvo: string, tipo: 'traco' | 'tons', principal = false) => registrar('imagem', id, 'criar', { alvo, alvoTipo: 'objeto', formato: 'jpeg', extensao: 'jpg', tipo, principal })
const primeira = (ref: string, doPacote: readonly Imagem[]) => primeiraDaPagina(estadoAtual(), ref, doPacote)?.id ?? null

describe('primeiraDaPagina', () => {
  it('nada do usuário: a primeira à vista (a composta e a repetida ficam de fora)', () => {
    const l = [img('IMG-TESTE-1-1', 'tons', { motivo: 'composta', fica: null }), img('IMG-TESTE-1-2'), img('IMG-TESTE-1-3')]
    expect(temImagensMexidas(estadoAtual(), 'F290001')).toBe(false)
    expect(primeira('F290001', l)).toBe('IMG-TESTE-1-2')
    expect(primeira('F290001', [])).toBeNull()
  })

  it('a ordem escolhida e as removidas', async () => {
    const l = [img('IMG-TESTE-2-1'), img('IMG-TESTE-2-2'), img('IMG-TESTE-2-3')]
    await registrar('ordem', 'F290002', 'criar', { imagens: ['IMG-TESTE-2-3', 'IMG-TESTE-2-1'] })
    expect(temImagensMexidas(estadoAtual(), 'F290002')).toBe(true)
    expect(primeira('F290002', l)).toBe('IMG-TESTE-2-3')
    await registrar('ordem', 'F290002', 'alterar', { ocultas: ['IMG-TESTE-2-3', 'IMG-TESTE-2-1'] })
    expect(primeira('F290002', l)).toBe('IMG-TESTE-2-2')
    await registrar('ordem', 'F290002', 'alterar', { ocultas: l.map((i) => i.id) })
    expect(primeira('F290002', l)).toBeNull()
  })

  it('a peça que só as publicações do usuário trazem, com as cópias removidas: o desenho do objeto SKC ligado (o selo de Yaʾazanyahu)', async () => {
    const l = [img('IMG-KLEIN-2099a-f1-1'), img('IMG-KLEIN-2099b-f1-1', 'traco', { motivo: 'repetida', fica: 'IMG-KLEIN-2099a-f1-1' }), img('IMG-KLEIN-2099b-f1-2', 'tons')]
    await registrar('objeto', 'OB-testeaaa-1', 'criar', { periodo: 'F2' })
    await minhaImagem('IM-testeaaa-1', 'OB-testeaaa-1', 'tons')
    await minhaImagem('IM-testeaaa-2', 'OB-testeaaa-1', 'traco')
    await registrar('ligacao', 'F290003|OB-testeaaa-1', 'criar', { a: 'F290003', b: 'OB-testeaaa-1', ativa: true })
    await registrar('ordem', 'F290003', 'criar', { ocultas: ['IMG-KLEIN-2099a-f1-1'] })
    expect(ligadosA(estadoAtual(), 'F290003')).toEqual(['OB-testeaaa-1'])
    expect(primeira('F290003', l)).toBe('IM-testeaaa-2')
    // desfeita a ligação, a cópia que ficou no artigo
    await registrar('ligacao', 'F290003|OB-testeaaa-1', 'alterar', { ativa: false })
    expect(primeira('F290003', l)).toBe('IMG-KLEIN-2099b-f1-1')
  })

  it('a imagem do usuário marcada como principal, enquanto não há ordem escolhida', async () => {
    const l = [img('IMG-TESTE-4-1')]
    await minhaImagem('IM-testeaaa-3', 'F290004', 'tons', true)
    expect(primeira('F290004', l)).toBe('IM-testeaaa-3')
    await registrar('ordem', 'F290004', 'criar', { imagens: ['IMG-TESTE-4-1', 'IM-testeaaa-3'] })
    expect(primeira('F290004', l)).toBe('IMG-TESTE-4-1')
  })
})

it('a miniatura do resumo é a primeira imagem do carrossel da página, em todo objeto do pacote de teste', async () => {
  const numeros = (await executar<{ object_id: string }>('SELECT DISTINCT object_id FROM main.object_member')).map((l) => l.object_id)
  const resumos = await resumosDosObjetos(numeros)
  const imagens = await imagensDosObjetos(numeros)
  expect(resumos.length).toBe(numeros.length)
  let comImagem = 0
  for (const r of resumos) {
    const d = (await item(r.itemId))!
    const daPagina = separarAsDeFora(imagensComCssl(d.imagens, await csslDosItens(d.itens.map((i) => i.id))), []).imagens
    expect([r.numero, ...separarAsDeFora(imagens.get(r.numero) ?? [], []).imagens.map((i) => i.id)]).toEqual([r.numero, ...daPagina.map((i) => i.id)])
    const p = daPagina[0]
    if (!p) continue
    comImagem += 1
    expect([r.numero, r.miniatura, r.display_mode]).toEqual([r.numero, p.miniatura, p.display_mode])
  }
  expect(comImagem).toBeGreaterThan(5)
})
