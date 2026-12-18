// @vitest-environment node
/**
 * A busca hierárquica (18/12/2026): a aba «Termo» traz também os termos abaixo dos achados na hierarquia do glossário que não
 * casam com a consulta («Mais específicos»), e o filtro «Termo» separa o verbete, os termos ligados e os mais específicos.
 * No pacote sintético, «amuleto de prova» passa a ser filho de «leão-de-teste» e ganha uma hipótese no TESTE-0006 (BA00002).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { abaixoNaHierarquia, termosMaisEspecificos } from '../banco/consultas'
import { buscar } from './consulta'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))

describe('busca hierárquica', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("UPDATE main.glossary_entry SET parent_id = 'GL-900001' WHERE id = 'GL-900010'")
    await executar(
      "INSERT INTO pub_TESTE.hypothesis (id, target_type, target_id, level, modality, publication) VALUES ('HY-999001', 'item', 'TESTE-0006', 'iconographic', 'asserted', 'TESTE')",
    )
    await executar("INSERT INTO pub_TESTE.hypothesis_term (hypothesis_id, glossary_id) VALUES ('HY-999001', 'GL-900010')")
  })
  afterAll(() => usarMotor(null))

  it('a hierarquia desce em qualquer profundidade, com a raiz de cada termo', async () => {
    const abaixo = await abaixoNaHierarquia(['GL-900001'])
    expect(abaixo.map((x) => x.id).sort()).toEqual(['GL-900007', 'GL-900010'])
    expect(new Set(abaixo.map((x) => x.raiz))).toEqual(new Set(['GL-900001']))
  })

  it('a aba «Termo» traz os objetos do termo mais específico que não tem a palavra, e o cartão os conta à parte', async () => {
    const r = await buscar('leão-de-teste', { escopo: 'termo', filtros: {}, tabela })
    expect(r.numeros).toEqual(['BA00001', 'BA00002', 'CA00001', 'CA00002'])
    expect(r.termosMaisEspecificos).toEqual([{ id: 'GL-900010', rotulo: 'amuleto de prova', objetos: 1 }])
    expect(r.termoPeloDestaque).toBe(2)
    expect(r.termoPelosEspecificos).toBe(1)
    // «filhote de leão-de-teste» casa com a palavra: fica em «Ver também», não nos mais específicos
    expect(r.verbetesRelacionados.map((v) => v.id)).toContain('GL-900007')
    const termo = r.facetas.find((f) => f.chave === 'termo')!
    expect(termo.opcoes.map((o) => [o.valor, o.rotulo, o.n])).toEqual([
      ['verbete', 'o próprio verbete', 2],
      ['ligados', 'termos ligados', 1],
      ['especificos', 'termos mais específicos', 1],
    ])
    expect(r.facetas[0]!.chave).toBe('termo')
  })

  it('o filtro «Termo» deixa só os objetos da origem marcada', async () => {
    const r = await buscar('leão-de-teste', { escopo: 'termo', filtros: { termo: ['especificos'] }, tabela })
    expect(r.numeros).toEqual(['BA00002'])
    const r2 = await buscar('leão-de-teste', { escopo: 'termo', filtros: { termo: ['verbete', 'ligados'] }, tabela })
    expect(r2.numeros).toEqual(['BA00001', 'CA00001', 'CA00002'])
  })

  it('o filtro «Termo» só aparece nas abas «Termo» e «Tudo»', async () => {
    const tudo = await buscar('leão-de-teste', { escopo: 'tudo', filtros: {}, tabela })
    expect(tudo.facetas.some((f) => f.chave === 'termo')).toBe(true)
    expect(tudo.numeros).toContain('BA00002')
    const local = await buscar('leão-de-teste', { escopo: 'local', filtros: {}, tabela })
    expect(local.facetas.some((f) => f.chave === 'termo')).toBe(false)
  })

  it('a página do verbete lista os termos logo abaixo, com os objetos de cada um', async () => {
    expect(await termosMaisEspecificos('GL-900001')).toEqual([
      { id: 'GL-900010', rotulo: 'amuleto de prova', objetos: 1, abaixo: 0 },
      { id: 'GL-900007', rotulo: 'filhote de leão-de-teste', objetos: 1, abaixo: 0 },
    ])
    expect(await termosMaisEspecificos('GL-900003')).toEqual([])
  })
})
