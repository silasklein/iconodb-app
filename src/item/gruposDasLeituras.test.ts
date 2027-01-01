import { describe, expect, it } from 'vitest'
import { daEntrada, gruposDasLeituras } from './gruposDasLeituras'

const l = (passagemId: string, fonte = 'TESTE 1', itemId = 'TESTE-1') => ({ passagemId, fonte, itemId })

describe('gruposDasLeituras', () => {
  it('junta os parágrafos seguidos do mesmo texto sobre a mesma peça', () => {
    expect(gruposDasLeituras([l('PA-TESTE-1-txt-1'), l('PA-TESTE-1-txt-2'), l('PA-TESTE-1-txt-3')])).toEqual([[0, 1, 2]])
  })
  it('a entrada do catálogo de moedas (anverso e reverso) fica à parte do que o livro diz da peça', () => {
    expect(gruposDasLeituras([l('PA-TESTE-1999-CAT.040-txt-1'), l('PA-TESTE-1999-CAT.040-txt-2'), l('PA-TESTE-1999-S6.1-txt-1'), l('PA-TESTE-1999-S6.2-txt-1')])).toEqual([[0, 1], [2, 3]])
  })
  it('não junta descrições do catálogo, outra fonte nem outra peça', () => {
    expect(gruposDasLeituras([l('PA-TESTE-1-cat-1'), l('PA-TESTE-1-cat-2'), l('PA-TESTE-1-txt-1'), l('PA-TESTE-1-txt-2', 'TESTE 2'), l('PA-TESTE-1-txt-3', 'TESTE 2', 'TESTE-2')])).toEqual([[0], [1], [2], [3], [4]])
  })
})

it('a entrada do catálogo de Kletter (apêndices 2 a 5) é a entrada da peça; os capítulos e a introdução aos apêndices, não', () => {
  expect(['PA-KLETTER-1996-AP2.1-txt-8', 'PA-KLETTER-1996-AP5.V.1-txt-4', 'PA-KLETTER-1996-KAT.04.01-txt-2'].map(daEntrada)).toEqual([true, true, true])
  expect(['PA-KLETTER-1996-II.1-txt-5', 'PA-KLETTER-1996-AP.0-txt-2', 'PA-BRIFFA-2017-AP.8.1-txt-4'].map(daEntrada)).toEqual([false, false, false])
})
