// @vitest-environment node
/**
 * Nunn, Tarefa 23: o que a página de leitura mostra a mais no livro em capítulos e nos títulos das partes do IPIAO, sobre o
 * pacote sintético (tests/fixtures/pacote): a trilha em português (os grupos e os títulos `TI-<sigla>-<título>` de
 * `unit_pt_render`), o título da seção abaixo do título do passo, a meta, os vizinhos curtos, a entrada G (bloco, prancha,
 * sem figura, medidas com a escala) e os títulos que começam no meio do passo do IPIAO. Tudo inventado (repositório público).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { abrirBanco, usarMotor } from './cliente'
import { passoDaLeitura, rotaDoTrecho, secaoDaObra, semChamadasDeNota } from './leitura'

describe('semChamadasDeNota (revisão da Tarefa 23, Important 1)', () => {
  it('tira a chamada no fim da palavra e deixa a marca de edição antes do ano', () => {
    expect(semChamadasDeNota('Vgl. Musterautor ²1999, 12.')).toBe('Vgl. Musterautor ²1999, 12.')
    expect(semChamadasDeNota('fim da época-modelo.³')).toBe('fim da época-modelo.')
    expect(semChamadasDeNota('a costa¹² e Musterautor ²1999.²⁷⁰')).toBe('a costa e Musterautor ²1999.')
  })
})

describe('a leitura do livro em capítulos e os títulos das partes (Tarefa 23 da Nunn)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))

  it('a seção (tela 1): a trilha até o título acima dela, com os grupos e o título traduzido; o título da seção; o conjunto', async () => {
    const p = (await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-K2.B.III.2-txt-1' }))!
    expect(p.trilha).toEqual([
      { rotulo: '2. As terracotas-modelo', grupo: 'GR-TESTEN-01' },
      { rotulo: 'B. Os tipos-modelo', grupo: 'GR-TESTEN-01-02' },
      { rotulo: 'III. Figuras-modelo sentadas', rota: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.1-txt-1') },
    ])
    expect(p.subtitulo).toEqual({ texto: '2. Figuras-modelo com criança' })
    expect(p.conjunto).toEqual({ texto: 'III. Figuras-modelo sentadas' })
    // os vizinhos no mesmo capítulo, sem o «Kap. 2 ·» (a tela: «‹ B. III. 1», «B. III. 3 ›»)
    expect(p.anterior).toMatchObject({ rotulo: 'B. III. 1', tipo: 'secao' })
    expect(p.seguinte).toMatchObject({ rotulo: 'B. III. 3', tipo: 'secao' })
    // a frase do vizinho no pé, sem a chamada de nota («…época-modelo.³»)
    expect(p.seguinte!.frase).toBe('As figuras-modelo no trono com braços só aparecem no fim da época-modelo.')
    expect(p.secao!.anterior).toMatchObject({ rotulo: 'B. III. 1' })
  })

  it('o título sem tradução fica no alemão; a seção que é subcoleção leva o título do grupo; o Anhang, sem título abaixo', async () => {
    const tres = (await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-K2.B.III.3-txt-1' }))!
    expect(tres.subtitulo).toEqual({ texto: '3. Musterfiguren auf dem Thron', lang: 'de' })
    const a = (await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-K2.A-txt-1' }))!
    expect(a.trilha).toEqual([{ rotulo: '2. As terracotas-modelo', grupo: 'GR-TESTEN-01' }])
    expect(a.subtitulo).toEqual({ texto: 'A. A fabricação-modelo' })
    expect(a.conjunto).toEqual({ texto: '2. As terracotas-modelo' })
    const k2 = (await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-K2-txt-1' }))!
    expect(k2.trilha).toEqual([{ rotulo: '2. As terracotas-modelo', grupo: 'GR-TESTEN-01' }])
    expect(k2.subtitulo).toBeNull()
    expect(k2.seguinte).toMatchObject({ rotulo: 'A' })
    const anh = (await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-ANH.musterhugel-txt-1' }))!
    expect(anh.trilha).toEqual([{ rotulo: 'Apêndice: sítios-modelo', grupo: 'GR-TESTEN-03' }])
    expect(anh.subtitulo).toBeNull()
    expect(anh.seguinte).toMatchObject({ rotulo: 'Ḫirbet Musterquelle' })
    expect((await secaoDaObra('TESTEN', 'K3'))!.seguinte).toMatchObject({ rotulo: 'A' })
  })

  it('a entrada G (telas 1b e 1c): a trilha com o «C. Catálogo» e o bloco, o bloco e a faixa, a prancha, a peça sem figura', async () => {
    const e = (await passoDaLeitura('TESTEN', { entrada: 'G12' }))!
    expect(e.titulo).toBe('TESTEN Gl. 12')
    expect(e.trilha!.map((t) => t.rotulo)).toEqual(['3. A glíptica-modelo', 'C. Catálogo-modelo', 'A. I. 1. O primeiro grupo-modelo'])
    expect(e.trilha![2]).toMatchObject({ grupo: 'GR-TESTEN-02-03' })
    expect(e.bloco).toEqual({ rotulo: 'A. I. 1', faixa: 'Gl. 12–13a' })
    expect(e.prancha).toBe('TESTEN Tf. 44,12')
    expect(e.semFigura).toBe(false)
    const medidas = e.linhas.find((l) => l.rotulo === 'Medidas')!
    // o catálogo G dá as medidas em centímetros (a nota 270 da Nunn): o português leva «cm», como na tela 1b
    expect(medidas).toMatchObject({ texto: '1,9 x 1,4 x 0,6', portugues: '1,9 × 1,4 × 0,6 cm', escala: '(prancha 2:1)' })
    const sem = (await passoDaLeitura('TESTEN', { entrada: 'G13a' }))!
    expect(sem).toMatchObject({ semFigura: true, prancha: null, bloco: { rotulo: 'A. I. 1', faixa: 'Gl. 12–13a' } })
    // «Maße?» não é número: sem português, como um campo sem tradução
    expect(sem.linhas.find((l) => l.rotulo === 'Medidas')).toMatchObject({ texto: 'Maße?', portugues: null, escala: null })
  })

  it('o IPIAO sem grupo (tela 6): a trilha com os títulos da parte; o título que começa no meio da página, nas duas línguas', async () => {
    const p = (await passoDaLeitura('TESTE', { trecho: 'PA-TESTE-I.S.3-txt-1' }))!
    expect(p.trilha).toEqual([{ rotulo: 'Introdução geral de teste' }, { rotulo: 'II. Sobre a história de teste' }])
    expect(p.linhas.map((l) => l.id)).toEqual(['PA-TESTE-I.S.3-txt-1', 'PA-TESTE-I.S.3-txt-2'])
    expect(p.linhas[0]!.cabecalhos).toBeUndefined()
    expect(p.linhas[1]!.cabecalhos).toEqual([{ de: '2. Die Gruppenordnung', pt: { texto: '2. A ordem dos grupos' } }])
    expect(p.subtitulo).toBeNull()
  })

  it('o IPIAO com grupo: a trilha são os grupos, como antes', async () => {
    const p = (await passoDaLeitura('TESTE', { trecho: 'PA-TESTE-I.S.10-ovw-1' }))!
    expect(p.trilha).toEqual(p.grupos.map((g) => ({ rotulo: g.rotulo, grupo: g.id })))
    expect(p.trilha!.length).toBeGreaterThan(0)
    const e = (await passoDaLeitura('TESTE', { entrada: '1' }))!
    expect(e.trilha).toEqual(e.grupos.map((g) => ({ rotulo: g.rotulo, grupo: g.id })))
    expect(e).toMatchObject({ bloco: null, prancha: null, semFigura: false })
  })
})
