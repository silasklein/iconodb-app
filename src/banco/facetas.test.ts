// @vitest-environment node
/**
 * As facetas do glossário (18/12/2026) nas consultas: a lista dos verbetes traz a faceta, o pai e o tipo da relação; o lugar
 * no tesauro traz a faceta (e a de cima), a origem, os termos acima, as interpretações e os relacionados sugeridos; os mais
 * específicos deixam as interpretações de fora. Um pacote de antes, sem facetas, continua a abrir sem nada disso.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_9 } from '../../tests/suporte/fonteDeTeste'
import { executar, usarMotor } from './cliente'
import { abaixoNaHierarquia, facetasDoGlossario, lugarNoTesauro, temFacetas, termosMaisEspecificos, verbetes } from './consultas'

describe('facetas no pacote sintético', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    // «estrela de prova» (interpretação) passa a interpretar «leão-de-teste»; um relacionado sugerido com «amuleto de prova»
    await executar("UPDATE main.glossary_entry SET parent_id = 'GL-900001', broader_type = 'interpreta' WHERE id = 'GL-900008'")
    await executar("INSERT INTO main.glossary_related (a, b, objetos, origem) VALUES ('GL-900001', 'GL-900010', 7, 'coocorrencia')")
  })
  afterAll(() => usarMotor(null))

  it('as facetas na ordem do pacote, com a de cima nas subfacetas', async () => {
    expect(await temFacetas()).toBe(true)
    const f = await facetasDoGlossario()
    expect(f[0]).toEqual({ codigo: 'seres', rotulo: 'Seres', pai: null, ordem: 0 })
    expect(f.find((x) => x.codigo === 'seres.divinos')).toMatchObject({ rotulo: 'divinos e demoníacos', pai: 'seres' })
    expect(f.at(-1)).toMatchObject({ codigo: 'interpretacoes', pai: null })
  })

  it('a lista traz a faceta, o pai e a relação', async () => {
    const v = new Map((await verbetes()).map((x) => [x.id, x] as const))
    expect(v.get('GL-900001')).toMatchObject({ faceta: 'posturas', pai: null, relacao: null })
    expect(v.get('GL-900007')).toMatchObject({ faceta: 'posturas', pai: 'GL-900001', relacao: 'generica' })
    expect(v.get('GL-900008')).toMatchObject({ faceta: 'interpretacoes', pai: 'GL-900001', relacao: 'interpreta' })
    expect(v.get('GL-900002')).toMatchObject({ faceta: null })
  })

  it('o lugar no tesauro e os mais específicos sem as interpretações', async () => {
    const filhote = await lugarNoTesauro('GL-900007')
    expect(filhote.faceta).toEqual({ codigo: 'posturas', rotulo: 'Posturas, gestos e ações', acima: null })
    expect(filhote.origem).toBe('herdada')
    expect(filhote.relacao).toBe('generica')
    expect(filhote.ancestrais).toEqual([{ id: 'GL-900001', rotulo: 'leão-de-teste' }])
    const leao = await lugarNoTesauro('GL-900001')
    expect(leao.interpretacoes.map((t) => t.id)).toEqual(['GL-900008'])
    expect(leao.sugeridos).toEqual([{ id: 'GL-900010', rotulo: 'amuleto de prova', objetos: 7 }])
    expect((await lugarNoTesauro('GL-900010')).sugeridos.map((t) => t.id)).toEqual(['GL-900001'])
    expect((await termosMaisEspecificos('GL-900001')).map((t) => t.id)).toEqual(['GL-900007'])
  })

  it('o termo mais amplo escolhido no app vale sobre o do pacote (19/12/2026)', async () => {
    // «amuleto de prova» posto sob «leão-de-teste»; o filhote tirado de lá e posto sob o amuleto
    const pais = new Map([
      ['GL-900010', 'GL-900001'],
      ['GL-900007', 'GL-900010'],
    ])
    expect((await termosMaisEspecificos('GL-900001', pais)).map((t) => t.id)).toEqual(['GL-900010'])
    expect((await termosMaisEspecificos('GL-900010', pais)).map((t) => t.id)).toEqual(['GL-900007'])
    expect((await abaixoNaHierarquia(['GL-900001'], pais)).map((x) => x.id).sort()).toEqual(['GL-900007', 'GL-900008', 'GL-900010'])
    // um ciclo escolhido não trava a consulta
    expect((await abaixoNaHierarquia(['GL-900001'], new Map([['GL-900001', 'GL-900007']]))).map((x) => x.id).sort()).toContain('GL-900007')
  })

  it('um relacionado que o user-import levou ao pacote vem como ligado, não como sugestão', async () => {
    await executar("INSERT INTO main.glossary_related (a, b, objetos, origem) VALUES ('GL-900002', 'GL-900010', 0, 'usuario')")
    const l = await lugarNoTesauro('GL-900010')
    expect(l.ligadosNoPacote).toEqual([{ id: 'GL-900002', rotulo: expect.any(String), objetos: 0 }])
    expect(l.sugeridos.map((t) => t.id)).toEqual(['GL-900001'])
    await executar("DELETE FROM main.glossary_related WHERE origem = 'usuario'")
  })
})

describe('um pacote de antes, sem facetas (tests/fixtures/pacote-9)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ raiz: RAIZ_DO_PACOTE_9 }))
  })
  afterAll(() => usarMotor(null))

  it('abre sem facetas: nenhuma faceta, a lista sem faceta e o lugar só com os termos acima', async () => {
    expect(await temFacetas()).toBe(false)
    expect(await facetasDoGlossario()).toEqual([])
    const lista = await verbetes()
    expect(lista.length).toBeGreaterThan(0)
    expect(lista.every((v) => v.faceta === null && v.relacao === null)).toBe(true)
    const lugar = await lugarNoTesauro('GL-900007')
    expect(lugar).toMatchObject({ faceta: null, origem: null, relacao: null, interpretacoes: [], sugeridos: [], ligadosNoPacote: [] })
    expect(lugar.ancestrais.map((a) => a.id)).toEqual(['GL-900001'])
  })
})
