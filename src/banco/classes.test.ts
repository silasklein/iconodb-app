/** A classe do artefato (pedido do usuário de 04/12/2026). */
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from './cliente'
import { CLASSES, classeDaCssl, classeDaSerie, classeDoCodigo, classeDoTipoEmPortugues, cumpre, rotuloDaClasse } from './classes'
import { classeDoObjetoNoPacote, classesDosObjetos, objetosDoPacotePorSitio } from './consultas'

describe('as regras', () => {
  it('o código MEDIATION pelo primeiro segmento; o cilíndrico pelo SEAL.CYL', () => {
    expect(classeDoCodigo('SSA.F1.SC')).toBe('selo-estampar')
    expect(classeDoCodigo('SEAL.CYL')).toBe('selo-cilindrico')
    expect(classeDoCodigo('TOOL.COIN')).toBe('moeda')
    expect(classeDoCodigo('TOOL.AWL')).toBe('outros')
    expect(classeDoCodigo('SEAL')).toBe('selo')
    expect(classeDoCodigo('IMP.BUL')).toBe('impressao')
    expect(classeDoCodigo('STAND.TRI')).toBe('suporte')
    expect(classeDoCodigo('MSH')).toBe('suporte')
    expect(classeDoCodigo('ALT.4H')).toBe('altar')
    expect(classeDoCodigo('INC')).toBe('altar')
    expect(classeDoCodigo('VES.BOWL')).toBe('recipiente')
    expect(classeDoCodigo('SKL')).toBe('outros')
    expect(classeDoCodigo('MURAL')).toBe('pintura-mural')
    expect(classeDoCodigo('MOSAIC')).toBe('mosaico')
  })

  it('as séries da Nunn (K é a cerâmica) e a CSSL pela primeira expressão do objeto', () => {
    expect(classeDaSerie('G', '["NUNN","5. Kapitel Die Glyptik","C. Katalog","A. Die Stempelglyptik"]')).toBe('selo-estampar')
    expect(classeDaSerie('G', '["NUNN","5. Kapitel Die Glyptik","C. Katalog","B. Die Rollsiegel"]')).toBe('selo-cilindrico')
    expect(classeDaSerie('K', null)).toBe('recipiente')
    expect(classeDaSerie('X', null)).toBeNull()
    expect(classeDaCssl('Scarab, type A1')).toBe('selo-estampar')
    expect(classeDaCssl('Seal impression on handle')).toBe('impressao')
    expect(classeDaCssl('Cylinder seal impression')).toBe('impressao')
    expect(classeDaCssl('Cylinder seal. Material: hematite')).toBe('selo-cilindrico')
    expect(classeDaCssl('Unknown seal type')).toBe('selo')
    expect(classeDaCssl(null)).toBe('selo')
  })

  it('«Selo» marcado vale para os de estampar e os cilíndricos; o subtipo marcado, só para ele; rótulos curtos', () => {
    expect(cumpre('selo-estampar', new Set(['selo']))).toBe(true)
    expect(cumpre('selo-cilindrico', new Set(['selo-estampar']))).toBe(false)
    expect(cumpre('estatueta', new Set())).toBe(true)
    expect(cumpre('estatueta', new Set(['selo']))).toBe(false)
    expect(rotuloDaClasse('selo-estampar')).toBe('estampar')
    expect(rotuloDaClasse('selo-estampar', true)).toBe('Selo de estampar')
    expect(rotuloDaClasse('impressao')).toBe('Impressão')
  })
})

describe('no pacote sintético', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('a classe de cada objeto: o tipo de artefato do livro, a série do livro em capítulos', async () => {
    const m = await classesDosObjetos()
    expect(m.size).toBeGreaterThan(0)
    // o TESTE tem códigos inventados (TST.*): «Outros»; a TESTEN tem as séries G, T e K
    expect([...m.values()]).toContain('outros')
    expect([...m.values()]).toEqual(expect.arrayContaining(['selo-estampar', 'estatueta', 'recipiente']))
  })

  it('os pares sítio → objeto, cada objeto uma vez por sítio', async () => {
    const pares = await objetosDoPacotePorSitio()
    expect(pares.length).toBeGreaterThan(0)
    expect(new Set(pares.map((p) => `${p.sitio}|${p.numero}`)).size).toBe(pares.length)
  })
})

describe('pintura mural e mosaico (27/12/2026)', () => {
  it('estão na lista, e o tipo escrito numa ficha SKC também as dá', () => {
    expect(rotuloDaClasse('pintura-mural')).toBe('Pintura mural')
    expect(rotuloDaClasse('mosaico')).toBe('Mosaico')
    expect(classeDoTipoEmPortugues('Pintura mural sobre estuque')).toBe('pintura-mural')
    expect(classeDoTipoEmPortugues('Piso de mosaico')).toBe('mosaico')
    expect(classeDoTipoEmPortugues('Relevo com pintura')).toBe('relevo')
  })
})

describe('amuleto (27/12/2026)', () => {
  it('os três grupos de Herrmann dentro de «Amuleto»; marcado o de cima, valem os de dentro', () => {
    expect(['AMU', 'AMU.FIG', 'AMU.ANI', 'AMU.OBJ'].map(classeDoCodigo)).toEqual(['amuleto', 'amuleto-figura', 'amuleto-animal', 'amuleto-objeto'])
    expect(cumpre('amuleto-animal', new Set(['amuleto']))).toBe(true)
    expect(rotuloDaClasse('amuleto-animal')).toBe('animal')
    expect(rotuloDaClasse('amuleto-animal', true)).toBe('Amuleto: animal')
    expect(classeDoTipoEmPortugues('Amuleto; compósito; Bes')).toBe('amuleto')
    expect(classeDoTipoEmPortugues('Pingente de ouro')).toBe('pingente')
  })
})

describe('marfim (05/12/2026)', () => {
  it('está na lista do filtro, antes de «Outros»', () => {
    const codigos = CLASSES.map((c) => c.codigo)
    expect(codigos).toContain('marfim')
    expect(codigos.indexOf('marfim')).toBeLessThan(codigos.indexOf('outros'))
    expect(rotuloDaClasse('marfim')).toBe('Marfim')
  })
  it('o tipo SKC «Placa de marfim» é marfim; o escaravelho de marfim continua selo', () => {
    expect(classeDoTipoEmPortugues('Plaqueta entalhada de marfim')).toBe('estatueta')
    expect(classeDoTipoEmPortugues('Incrustação de marfim')).toBe('marfim')
    expect(classeDoTipoEmPortugues('Moeda de prata, dracma')).toBe('moeda')
    expect(classeDoTipoEmPortugues('Escaravelho de marfim')).toBe('selo-estampar')
  })
})

it('uma leitura das classes que falhou não fica guardada nem sobra como erro sem dono: a vez seguinte lê de novo', async () => {
  const bom = await bancoDeTeste()
  let falhar = true
  // o banco cai na primeira abertura, e volta
  usarMotor(Object.assign(Object.create(bom) as typeof bom, { abrir: () => (falhar ? Promise.reject(new Error('o banco caiu')) : bom.abrir()) }))
  await expect(classeDoObjetoNoPacote('CA00001')).rejects.toThrow('o banco caiu')
  falhar = false
  await new Promise((ok) => setTimeout(ok))
  await expect(classesDosObjetos()).resolves.toBeInstanceOf(Map)
  usarMotor(null)
})
