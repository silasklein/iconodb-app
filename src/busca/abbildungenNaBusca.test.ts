// @vitest-environment node
/**
 * Revisão do branch da Nunn (I1, I2): as Abbildungen do livro em capítulos não são peças (decisão 106) também na Busca: nem
 * cartão (o cartão mostrava o id cru, «TESTEN-A001»), nem total, nem as abas, nem a faceta Publicação. E a referência digitada
 * ao livro em capítulos acha só a peça que ela diz: «TESTEN 12» é a entrada Gl. 12 do catálogo (nunca a figura T 12 ou K 12, cujo
 * número é o da série), «TESTEN Abb. 1» não acha objeto, e as formas impressas «TESTEN Gl. 12», «TESTEN Tf. 9,1» e
 * «TESTEN AI/Nr. 907» acham a peça delas. O `TESTEN` faz as vezes da Nunn. Tudo inventado (repositório público).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from '../banco/cliente'
import { buscar } from './consulta'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
const opcoes = { escopo: 'tudo', filtros: {}, tabela } as const
const publicacao = (r: Awaited<ReturnType<typeof buscar>>) =>
  Object.fromEntries((r.facetas.find((f) => f.chave === 'publicacao')?.opcoes ?? []).map((o) => [o.valor, o.n]))

describe('as Abbildungen fora da Busca (I1)', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('o título da seção só com a Abb.: nenhum objeto, nenhum cartão com o id cru, nenhuma contagem', async () => {
    const r = await buscar('fabricação-modelo', opcoes)
    expect(r.numeros).not.toContain('TESTEN-A001')
    expect(r.objetos.map((o) => o.numero)).not.toContain('TESTEN-A001')
    expect(r.total).toBe(0)
    expect(Object.values(r.contagens).every((n) => n === 0)).toBe(true)
    expect(publicacao(r).TESTEN ?? 0).toBe(0)
  })

  it('o texto da legenda da Abb.: nenhum objeto', async () => {
    const r = await buscar('Molde-modelo', opcoes)
    expect(r.numeros).toEqual([])
    expect(publicacao(r).TESTEN ?? 0).toBe(0)
  })

  it('o título do capítulo: só as peças dele', async () => {
    const r = await buscar('terracotas-modelo', opcoes)
    expect([...r.numeros].sort()).toEqual(['PE00001', 'PE00002'])
    expect(r.total).toBe(2)
    expect(publicacao(r).TESTEN).toBe(2)
  })
})

describe('a referência ao livro em capítulos (I2)', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it.each([
    ['TESTEN 12', ['PE00004']],
    ['TESTEN 13a', ['PE00006']],
    // o número sem série é o do catálogo: nada de figura de outra série
    ['TESTEN 1', []],
    ['TESTEN 7', []],
    ['TESTEN Abb. 1', []],
    // as formas impressas, pelos apelidos
    ['TESTEN Gl. 12', ['PE00004']],
    ['TESTEN Gl. 13a', ['PE00006']],
    ['TESTEN Tf. 9,1', ['PE00001']],
    ['TESTEN Tf. 44,12', ['PE00004']],
    ['testen tf 9, 2', ['PE00002']],
    ['TESTEN AI/Nr. 907', ['PE00003']],
  ])('«%s»', async (digitado, esperado) => {
    const r = await buscar(digitado, opcoes)
    expect([...r.numeros].sort()).toEqual(esperado)
  })

  it('o livro em parágrafos não muda: «TESTEG 1» acha as duas partes da figura 1', async () => {
    const r = await buscar('TESTEG 1', opcoes)
    expect(r.numeros.length).toBe(2)
  })
})
