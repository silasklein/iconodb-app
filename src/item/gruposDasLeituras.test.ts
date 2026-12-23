import { describe, expect, it } from 'vitest'
import { gruposDasLeituras } from './gruposDasLeituras'

const l = (passagemId: string, fonte = 'TESTE 1', itemId = 'TESTE-1') => ({ passagemId, fonte, itemId })

describe('gruposDasLeituras', () => {
  it('junta os parágrafos seguidos do mesmo texto sobre a mesma peça', () => {
    expect(gruposDasLeituras([l('PA-TESTE-1-txt-1'), l('PA-TESTE-1-txt-2'), l('PA-TESTE-1-txt-3')])).toEqual([[0, 1, 2]])
  })
  it('não junta descrições do catálogo, outra fonte nem outra peça', () => {
    expect(gruposDasLeituras([l('PA-TESTE-1-cat-1'), l('PA-TESTE-1-cat-2'), l('PA-TESTE-1-txt-1'), l('PA-TESTE-1-txt-2', 'TESTE 2'), l('PA-TESTE-1-txt-3', 'TESTE 2', 'TESTE-2')])).toEqual([[0], [1], [2], [3], [4]])
  })
})
