// @vitest-environment node
/**
 * As consultas da CSSL sobre o pacote sintético (`nucleo/cssl.sqlite` inventado: quatro registros «Teste-CSSL»; o 1 ligado
 * ao TESTEN-G0013, o 2 ao TESTEG-0002, o 3 ao TESTEN-G0013a «a confirmar», o 4 só citado no § 2 do TESTEG).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_10 } from '../../tests/suporte/fonteDeTeste'
import { reabrirBanco, usarMotor } from '../banco/cliente'
import { buscarNaCssl, csslDosItens, imagemDaCssl, metaDaCssl, objetosComCssl, temCssl } from './consultas'

const U1 = '0000C551-0000-4000-8000-000000000001'
const U2 = '0000C551-0000-4000-8000-000000000002'

describe('a CSSL no pacote sintético', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('o pacote tem a CSSL; o crédito e as licenças', async () => {
    expect(await temCssl()).toBe(true)
    expect(await metaDaCssl()).toMatchObject({ licencaDados: 'CC BY-NC 4.0', licencaMidia: 'CC BY-NC-ND 4.0' })
  })

  it('os registros ligados aos itens de um objeto, com as imagens na ordem (desenhos primeiro) e o português', async () => {
    const [r] = await csslDosItens(['TESTEG-0002'])
    expect(r!.identificador).toBe('Teste-CSSL 2')
    expect(r!.imagens.map((i) => [i.vista, i.tipo, i.display_mode])).toEqual([
      ['drawingBase', 'desenho', 'traco'],
      ['drawingSide', 'desenho', 'traco'],
      ['photoBase', 'foto', 'tons'],
    ])
    expect(r!.imagens[0]!.tela).toBe(`imagens/CSSL/${U2}/screen-1.webp`)
    expect(r!.imagens[0]!.credito).toBe('© Teste/OBO · CSSL, Teste-CSSL 2 · CC BY-NC-ND 4.0')
    expect(r!.ligacoes).toEqual([{ itemId: 'TESTEG-0002', objeto: 'F200002', obras: ['TESTE'], notas: ['Teste 2005: 1, No. 2'], estado: 'confirmada', motivo: null }])
    const [u1] = await csslDosItens(['TESTEN-G0013'])
    expect(u1!.pt.iconografia).toEqual({ texto: 'Um leão-de-teste com prova e a deusa (Teste 1).', termos: [{ glId: 'GL-900001', inicio: 3, fim: 16 }], desatualizada: false })
    expect(u1!.lingua).toBe('de')
  })

  it('as remissões de cada texto, no original e no português', async () => {
    const [u1] = await csslDosItens(['TESTEN-G0013'])
    expect(u1!.links.iconografia).toEqual({
      original: [{ inicio: 45, fim: 46, destino: '/item/F200002', rotulo: 'CSSL Teste-CSSL 2' }],
      pt: [{ inicio: 44, fim: 45, destino: '/item/F200002', rotulo: 'CSSL Teste-CSSL 2' }],
    })
    expect(u1!.links.bibliografia?.original).toEqual([
      { inicio: 0, fim: 10, destino: '/obra/BIB-990001', rotulo: 'Obra Teste 2030' },
      { inicio: 16, fim: 17, destino: 'https://doi.org/10.0000/teste-9', rotulo: 'CSSL Teste-CSSL 9' },
    ])
  })

  it('a ligação a confirmar vem com o motivo; item sem CSSL dá lista vazia', async () => {
    const [r] = await csslDosItens(['TESTEN-G0013a'])
    expect(r!.ligacoes[0]).toMatchObject({ estado: 'a_confirmar', motivo: 'inventado' })
    expect(r!.imagens).toEqual([])
    expect(await csslDosItens(['TESTE-0001'])).toEqual([])
    expect(await csslDosItens([])).toEqual([])
  })

  it('a imagem pelo id, com o objeto e o total', async () => {
    const img = await imagemDaCssl(`CSSL-${U1}-2`)
    expect(img).toMatchObject({ numero: 'PE00005', total: 2, identificador: 'Teste-CSSL 1', vista: 'photoBase', ordinal: 2 })
    expect(await imagemDaCssl('CSSL-nada-1')).toBeNull()
    expect(await imagemDaCssl('IMG-TESTE-0001-1')).toBeNull()
  })

  it('a busca pelo identificador (exato antes, depois o prefixo) e pelo fim do DOI', async () => {
    expect((await buscarNaCssl('teste-cssl 2')).map((a) => a.identificador)[0]).toBe('Teste-CSSL 2')
    expect((await buscarNaCssl('Teste-CSSL')).map((a) => a.identificador)).toEqual(['Teste-CSSL 1', 'Teste-CSSL 2', 'Teste-CSSL 3', 'Teste-CSSL 4'])
    expect(await buscarNaCssl('teste-4')).toMatchObject([{ identificador: 'Teste-CSSL 4', objeto: null, miniatura: null }])
    const [a] = await buscarNaCssl('Teste-CSSL 1')
    expect(a).toMatchObject({ objeto: 'PE00005', miniatura: `imagens/CSSL/${U1}/thumb-1.webp`, modo: 'traco' })
    expect(await buscarNaCssl('%')).toEqual([])
    expect(await buscarNaCssl('x')).toEqual([])
  })

  it('os objetos com registro na CSSL (o filtro)', async () => {
    expect([...(await objetosComCssl())].sort()).toEqual(['F200002', 'PE00005', 'PE00006'])
  })
})

describe('um pacote sem a CSSL (o do schema 10)', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste({ raiz: RAIZ_DO_PACOTE_10 })))
  afterAll(() => usarMotor(null))

  it('nada da CSSL, sem erro', async () => {
    await reabrirBanco()
    expect(await temCssl()).toBe(false)
    expect(await csslDosItens(['TESTE-0001'])).toEqual([])
    expect(await buscarNaCssl('Inexistente')).toEqual([])
    expect(await metaDaCssl()).toBeNull()
    expect((await objetosComCssl()).size).toBe(0)
  })
})
