// @vitest-environment node
/**
 * A busca avançada (26/12/2026): os filtros sobre todos os objetos, sem palavra. No pacote sintético, «leão-de-teste» (GL-900001) está em
 * CA00001 e CA00002, e o termo mais específico dele (GL-900007) em BA00001; «figura denteada» (GL-900002), em CA00001, e em CA00003 só questionada: não conta. Tudo TESTE.
 */
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { A, ev, T0 } from '../../tests/suporte/eventosDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import type { Json, Op, Tipo } from '../usuario/eventos'
import type { Filtros } from './filtros'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
const COMUM = `
  CREATE TABLE objeto_filtro (chave TEXT, valor TEXT, objeto TEXT, PRIMARY KEY (chave, valor, objeto));
  CREATE TABLE filtro_valor (chave TEXT, valor TEXT, rotulo TEXT, ordem INTEGER);
  CREATE TABLE objeto_anos (objeto TEXT, de INTEGER, ate INTEGER);
  INSERT INTO filtro_valor VALUES ('material', 'argila', 'Argila de teste', 0), ('material', 'osso', 'Osso de teste', 1), ('lingua', 'hebraico', 'hebraico de teste', 0), ('lingua', 'aramaico', 'aramaico de teste', 1), ('escrita', 'grega', 'grega de teste', 0), ('escrita', 'aramaica', 'aramaica de teste', 1);
  INSERT INTO objeto_filtro VALUES ('material', 'argila', 'CA00001'), ('material', 'osso', 'CA00001'), ('material', 'argila', 'F200001'),
    ('biblia', 'Sl', 'CA00001'), ('biblia', 'Gn', 'CA00001'), ('biblia', 'Sl', 'BA00001'), ('inscricao', 'lida', 'F200001'), ('lingua', 'hebraico', 'F200001'), ('lingua', 'aramaico', 'F200001'), ('lingua', 'hebraico', 'BA00001'), ('escrita', 'aramaica', 'F200001'), ('escrita', 'grega', 'BA00001'), ('escrita', 'aramaica', 'BA00001'), ('imagem', 'desenho', 'CA00001'), ('imagem', 'foto', 'CA00002');
  INSERT INTO objeto_anos VALUES ('CA00001', -900, -800), ('F200001', -720, -600), ('PE00001', -500, -400);
  UPDATE glossary_entry SET facet = 'seres.animais' WHERE id IN ('GL-900001', 'GL-900007');
  UPDATE glossary_entry SET facet = 'cenas' WHERE id = 'GL-900002';
  UPDATE glossary_entry SET facet = NULL WHERE id = 'GL-900008';`

type M = {
  estado: typeof import('../usuario/estado')
  consulta: typeof import('./consulta')
  cliente: typeof import('../banco/cliente')
  motivos: typeof import('./motivos')
}
let raiz: string
let m: M
let seq = 0
const evento = (tipo: Tipo, reg: string, op: Op, campos: Record<string, Json> = {}) => ev({ ap: A, seq: ++seq, ms: T0 + seq * 10, tipo, reg, op, campos })
const buscar = (filtros: Filtros = {}, q = '') => m.consulta.buscar(q, { escopo: 'tudo', filtros, tabela, semPalavra: true })
const numeros = async (filtros: Filtros) => (await buscar(filtros)).numeros
const opcoes = async (chave: string, filtros: Filtros = {}) => (await buscar(filtros)).facetas.find((f) => f.chave === chave)?.opcoes.map((o) => [o.rotulo, o.n])

beforeAll(async () => void (raiz = await pacoteComSql({ comum: COMUM })))
afterAll(() => rmSync(raiz, { recursive: true, force: true }))
beforeEach(async () => {
  await new Promise<void>((ok, falha) => {
    const r = indexedDB.deleteDatabase('iconodb-usuario')
    r.onsuccess = () => ok()
    r.onerror = () => falha(r.error)
  })
  vi.resetModules()
  m = { estado: await import('../usuario/estado'), consulta: await import('./consulta'), cliente: await import('../banco/cliente'), motivos: await import('./motivos') }
  m.cliente.usarMotor(await bancoDeTeste({ raiz }))
})
afterEach(() => m.cliente.usarMotor(null))

describe('sem palavra', () => {
  it('sem filtro, todos os objetos do pacote; sem o pedido, o resultado vazio de sempre', async () => {
    const r = await buscar()
    expect([r.semPalavra, r.total, r.totalSemFiltros, r.numeros.length]).toEqual([true, r.numeros.length, r.numeros.length, r.contagens.tudo])
    expect(r.numeros).toEqual(expect.arrayContaining(['BA00001', 'CA00001', 'F200001', 'PE00006']))
    expect((await m.consulta.buscar('', { escopo: 'tudo', filtros: {}, tabela })).vazia).toBe(true)
  })

  it('as listas trazem o que há, com os nomes, e contam os objetos que cumprem os outros filtros', async () => {
    expect(await opcoes('material')).toEqual([['Argila de teste', 2], ['Osso de teste', 1], ['Osso, marfim e madeira', 1]])
    expect(await opcoes('biblia')).toEqual([['Gênesis', 1], ['Salmos', 2], ['Pentateuco', 1], ['Livros poéticos', 2]])
    expect(await opcoes('lingua')).toEqual([['aramaico de teste', 1], ['hebraico de teste', 2]])
    expect(await opcoes('imagem')).toEqual([['com desenho', 1], ['só fotografia', 1]])
    // dentro da própria chave, a contagem não muda; nas outras, sim
    expect(await opcoes('material', { material: ['osso'] })).toEqual([['Argila de teste', 2], ['Osso de teste', 1], ['Osso, marfim e madeira', 1]])
    expect(await opcoes('material', { periodo: ['F2'] })).toEqual([['Argila de teste', 1]])
    expect(await opcoes('material', { periodo: ['F2'], biblia: ['Sl'] })).toBeUndefined()
  })

  it('dentro de uma chave, um ou outro; entre chaves, todas', async () => {
    expect(await numeros({ material: ['argila', 'osso'] })).toEqual(['CA00001', 'F200001'])
    expect(await numeros({ material: ['argila'], biblia: ['Sl'] })).toEqual(['CA00001'])
    expect(await numeros({ inscricao: ['lida'] })).toEqual(['F200001'])
    // a escrita (pedido de 27/12/2026): a aramaica conta também no grupo dela
    expect(await opcoes('escrita')).toEqual([['alfabética semítica', 2], ['aramaica de teste', 2], ['grega de teste', 1]])
    expect((await numeros({ escrita: ['alfabetica'] })).sort()).toEqual(['BA00001', 'F200001'])
    expect(await numeros({ escrita: ['grega'] })).toEqual(['BA00001'])
    expect((await numeros({ lingua: ['hebraico'] })).sort()).toEqual(['BA00001', 'F200001'])
    expect(await numeros({ lingua: ['aramaico', 'hebraico'], inscricao: ['lida'] })).toEqual(['F200001'])
  })

  it('o de cima vale pelos de dentro: a família do material, a parte da Bíblia, a região', async () => {
    expect(await numeros({ material: ['fam-organico'] })).toEqual(['CA00001'])
    expect(await numeros({ biblia: ['parte-1'] })).toEqual(['CA00001'])
    const r = await buscar({ sitio: ['levante-sul'] })
    expect(r.total).toBeGreaterThan(1)
    expect(new Set(r.lugares!.map((l) => l.regiao))).toEqual(new Set(['levante-sul']))
    // os objetos do mapa são os da lista, cada um uma vez
    expect(r.lugares!.flatMap((l) => l.numeros).sort()).toEqual([...r.numeros].sort())
    // «Sem sítio» e as regiões repartem todos os objetos
    const todos = await buscar()
    const topo = todos.facetas.find((f) => f.chave === 'sitio')!.opcoes.filter((o) => !o.pai)
    expect(topo.reduce((n, o) => n + o.n, 0)).toBe(todos.total)
  })

  it('os anos: o objeto cujo intervalo cruza o pedido; o que não tem anos fica de fora', async () => {
    expect(await numeros({ anos: ['-1000..-700'] })).toEqual(['CA00001', 'F200001'])
    expect(await numeros({ anos: ['-1000..-750'] })).toEqual(['CA00001'])
    expect(await numeros({ anos: ['-650..'] })).toEqual(['F200001', 'PE00001'])
    expect((await buscar({ anos: ['isto não é um ano'] })).total).toBe((await buscar()).total)
  })

  it('o que a tela já filtrou não fica guardado: a mesma busca dá o mesmo outra vez', async () => {
    const primeira = await buscar({ motivo: ['GL-900001'] })
    await buscar({ semMotivo: ['GL-900001'] })
    expect((await buscar({ motivo: ['GL-900001'] })).numeros).toEqual(primeira.numeros)
  })

  it('num pacote sem as tabelas, essas listas não aparecem e o resto funciona', async () => {
    m.cliente.usarMotor(await bancoDeTeste())
    const r = await buscar({ periodo: ['F2'] })
    expect(r.numeros).toEqual(['F200001', 'F200002'])
    expect(r.facetas.map((f) => f.chave)).not.toEqual(expect.arrayContaining(['material']))
  })
})

describe('os motivos', () => {
  it('leva os termos mais específicos; todos juntos, qualquer um e sem', async () => {
    expect(await numeros({ motivo: ['GL-900001'] })).toEqual(['BA00001', 'CA00001', 'CA00002'])
    expect(await numeros({ motivo: ['GL-900007'] })).toEqual(['BA00001'])
    expect(await numeros({ motivo: ['GL-900001', 'GL-900002'] })).toEqual(['CA00001'])
    expect(await numeros({ motivo: ['GL-900007', 'GL-900002'], qualquerMotivo: true })).toEqual(['BA00001', 'CA00001'])
    expect(await numeros({ motivo: ['GL-900001'], semMotivo: ['GL-900002'] })).toEqual(['BA00001', 'CA00002'])
  })

  it('junta-se a uma palavra escrita', async () => {
    const semFiltro = (await buscar({}, 'mahtes')).numeros
    expect(semFiltro).toContain('CA00002')
    expect((await buscar({ motivo: ['GL-900002'] }, 'mahtes')).numeros).toEqual(['CA00001'])
    expect((await buscar({ material: ['osso'] }, 'mahtes')).numeros).toEqual(['CA00001'])
  })

  it('a lista para escolher conta sobre o resultado; com «Qualquer um», sobre os outros filtros', async () => {
    const lista = async (filtros: Filtros) => {
      const r = await buscar(filtros)
      return m.motivos.motivosPorFaceta(await m.motivos.motivosDeAgora(m.estado.estadoAtual()), r.paraMotivos!).map((f) => [f.codigo, f.motivos.map((x) => [x.rotulo, x.n])])
    }
    // o mais específico não se repete na lista: está abaixo do dele
    expect(await lista({})).toEqual([['seres.animais', [['leão-de-teste', 3]]], ['cenas', [['figura denteada', 1]]]])
    expect(await lista({ motivo: ['GL-900002'] })).toEqual([['seres.animais', [['leão-de-teste', 1]]], ['cenas', [['figura denteada', 1]]]])
    expect(await lista({ motivo: ['GL-900002'], qualquerMotivo: true })).toEqual([['seres.animais', [['leão-de-teste', 3]]], ['cenas', [['figura denteada', 1]]]])
  })

  it('acha um motivo pelo começo de cada palavra, sem acentos, e os mais específicos também', async () => {
    const r = await buscar()
    const mm = await m.motivos.motivosDeAgora(m.estado.estadoAtual())
    expect(m.motivos.procurarMotivos(mm, r.paraMotivos!, 'LEAO', tabela).map((x) => x.rotulo)).toEqual(['leão-de-teste', 'filhote de leão-de-teste'])
    expect(m.motivos.procurarMotivos(mm, r.paraMotivos!, 'nada disso', tabela)).toEqual([])
    expect(m.motivos.procurarMotivos(mm, r.paraMotivos!, '  ', tabela)).toEqual([])
  })

  it('uma hipótese sua, um verbete mesclado e a forma em uso valem na hora', async () => {
    await m.estado.receberEventos([evento('hipotese', `HY-${A}-1`, 'criar', { objeto: 'PE00001', sobre: 'objeto', termos: ['GL-900002'], termosRotulos: ['x'], nivel: 'iconographic', modalidade: 'asserted' })])
    expect(await numeros({ motivo: ['GL-900002'] })).toEqual(['CA00001', 'PE00001'])
    expect(await numeros({ motivo: ['GL-900002'], nivel: ['iconographic'], periodo: ['PE'] })).toEqual(['PE00001'])
    await m.estado.receberEventos([evento('verbete', 'GL-900002', 'alterar', { mescladoEm: 'GL-900001' }), evento('verbete', 'GL-900001', 'alterar', { formaEmUso: 'leão de prova' })])
    const r = await buscar({ motivo: ['GL-900002'] })
    expect(r.numeros).toEqual(['BA00001', 'CA00001', 'CA00002', 'PE00001'])
    expect(r.motivos).toEqual({ 'GL-900002': 'leão de prova' })
  })
})
