// @vitest-environment node
/** Os subtipos no filtro «Objeto» (28/12/2026), sobre o pacote sintético com as tabelas `forma` e `forma_do_objeto`. Tudo TESTE. */
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { classesDosObjetos } from '../banco/consultas'
import { buscar } from './consulta'
import type { Filtros } from './filtros'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
const resultado = (filtros: Filtros = {}) => buscar('', { escopo: 'tudo', filtros, tabela, semPalavra: true })
let raiz: string
let selos: string[]
beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  selos = [...(await classesDosObjetos())].filter(([, c]) => c === 'selo-estampar').map(([n]) => n).sort()
  raiz = await pacoteComSql({
    comum: `CREATE TABLE forma (codigo TEXT, pai TEXT, rotulo TEXT, completo TEXT, resto INTEGER); CREATE TABLE forma_do_objeto (objeto TEXT, forma TEXT, publicacao TEXT);
      INSERT INTO forma VALUES ('escaraboide', 'selo-estampar', 'Escaraboide', 'Escaraboide', 0), ('escaraboide.II', 'escaraboide', 'Tipo II', 'Escaraboide, tipo II', 0), ('escaraboide.I', 'escaraboide', 'Tipo I', 'Escaraboide, tipo I', 0),
        ('conoide', 'selo-estampar', 'Conoide', 'Conoide', 0), ('selo-estampar.sem', 'selo-estampar', 'Forma não indicada', 'Selo de estampar sem forma indicada', 2);
      INSERT INTO forma_do_objeto VALUES ('${selos[0]}', 'escaraboide.II', 'TESTE'), ('${selos[1]}', 'escaraboide', 'TESTE');`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})

describe('os subtipos no filtro «Objeto»', () => {
  it('cada um debaixo do seu, com o nome curto na lista e o inteiro sozinho; o que ninguém descreve, no fim', async () => {
    expect(selos.length).toBeGreaterThan(2)
    const opcoes = (await resultado()).facetas.find((f) => f.chave === 'classe')!.opcoes
    const i = opcoes.findIndex((o) => o.valor === 'selo-estampar')
    expect(opcoes.slice(i, i + 4).map((o) => [o.rotulo, o.curto, o.pai, o.n])).toEqual([
      ['Selo de estampar', undefined, 'selo', selos.length],
      ['Escaraboide', 'Escaraboide', 'selo-estampar', 2],
      ['Escaraboide, tipo II', 'Tipo II', 'escaraboide', 1],
      ['Selo de estampar sem forma indicada', 'Forma não indicada', 'selo-estampar', selos.length - 2],
    ])
  })

  it('marcar uma forma acha as dela e as dos tipos dela', async () => {
    expect((await resultado({ classe: ['escaraboide'] })).numeros.sort()).toEqual(selos.slice(0, 2))
    expect((await resultado({ classe: ['escaraboide.II'] })).numeros).toEqual([selos[0]])
    expect((await resultado({ classe: ['selo-estampar.sem'] })).numeros.sort()).toEqual(selos.slice(2))
  })
})
