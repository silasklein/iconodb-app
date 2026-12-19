import { describe, expect, it } from 'vitest'
import type { Registro } from '../usuario/fusao'
import { lerTesauro, ondeGravarORelacionado } from './tesauroDoUsuario'

const reg = (id: string, campos: Record<string, unknown>, excluido = false): Registro =>
  ({ id, tipo: 'verbete', campos, criadoEm: '1', alteradoEm: '1', excluido }) as unknown as Registro

describe('o que a pessoa decide no tesauro', () => {
  it('o par de relacionados fica no registro do menor id e vale nos dois sentidos', () => {
    expect(ondeGravarORelacionado('GL-000900', 'GL-000100')).toEqual({ reg: 'GL-000100', campo: 'relacionado:GL-000900' })
    expect(ondeGravarORelacionado('GL-000100', 'GL-000900')).toEqual({ reg: 'GL-000100', campo: 'relacionado:GL-000900' })
    const t = lerTesauro([reg('GL-000100', { 'relacionado:GL-000900': 'ligado', 'relacionado:GL-000200': 'recusado', 'relacionado:GL-000300': null })])
    expect(t.relacionados.get('GL-000900')?.get('GL-000100')).toBe('ligado')
    expect(t.relacionados.get('GL-000100')?.get('GL-000900')).toBe('ligado')
    expect(t.relacionados.get('GL-000200')?.get('GL-000100')).toBe('recusado')
    expect(t.relacionados.has('GL-000300')).toBe(false)
  })

  it('faceta, relação e correspondências; nulo e valor fora da lista não valem; o excluído fica de fora', () => {
    const t = lerTesauro([
      reg('GL-000100', { faceta: 'seres.divinos', relacaoComPai: 'interpreta', 'correspondencia:iconclass:12BB13': 'mais_ampla', 'correspondencia:sssl:6.4.1': 'qualquer' }),
      reg('GL-000200', { faceta: null, relacaoComPai: 'outra' }),
      reg('GL-abcdefgh-1', { faceta: 'posturas' }, true),
    ])
    expect(t.facetas.get('GL-000100')).toBe('seres.divinos')
    expect(t.relacoes.get('GL-000100')).toBe('interpreta')
    expect(t.correspondencias.get('GL-000100')?.get('iconclass:12BB13')).toBe('mais_ampla')
    expect(t.correspondencias.get('GL-000100')?.has('sssl:6.4.1')).toBe(false)
    expect(t.facetas.has('GL-000200')).toBe(false)
    expect(t.relacoes.has('GL-000200')).toBe(false)
    expect(t.facetas.has('GL-abcdefgh-1')).toBe(false)
  })

  it('o termo mais amplo escolhido (19/12/2026): vale em qualquer verbete; nulo, vazio e o próprio id não valem', () => {
    const t = lerTesauro([
      reg('GL-001461', { termoMaisAmplo: 'GL-000100' }),
      reg('GL-000200', { termoMaisAmplo: null }),
      reg('GL-000300', { termoMaisAmplo: 'GL-000300' }),
      reg('GL-000400', { termoMaisAmplo: '  ' }),
      reg('GL-000500', { termoMaisAmplo: 'GL-000100' }, true),
    ])
    expect([...t.pais]).toEqual([['GL-001461', 'GL-000100']])
  })
})
