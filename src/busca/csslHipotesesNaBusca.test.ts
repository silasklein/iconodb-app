// @vitest-environment node
/** Segunda passada da CSSL (Tarefa 6): a busca acha a peça pela hipótese da CSSL, como acha pelas dos livros. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComHipotesesDaCssl } from '../../tests/suporte/csslComHipoteses'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from '../banco/cliente'
import { verbete } from '../banco/consultas'
import { buscar } from './consulta'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
let pacote: { raiz: string; limpar: () => void }
beforeAll(async () => {
  pacote = pacoteComHipotesesDaCssl()
  usarMotor(await bancoDeTeste({ raiz: pacote.raiz }))
})
afterAll(() => {
  usarMotor(null)
  pacote.limpar()
})

it('a busca pelo verbete acha a peça só da CSSL e a ligada, no «Termo» e no «Tudo»', async () => {
  const v = (await verbete('GL-900001'))!
  for (const escopo of ['termo', 'tudo'] as const) {
    const r = await buscar(v.pt!, { escopo, filtros: {}, tabela })
    expect(r.numeros).toEqual(expect.arrayContaining(['SD00001', 'PE00005', 'F200002']))
  }
})

it('o filtro de nível conta a hipótese da CSSL (a peça só da CSSL tem hipótese pré-iconográfica)', async () => {
  const v = (await verbete('GL-900001'))!
  const r = await buscar(v.pt!, { escopo: 'termo', filtros: { nivel: ['pre_iconographic'] }, tabela })
  expect(r.numeros).toContain('SD00001')
})
