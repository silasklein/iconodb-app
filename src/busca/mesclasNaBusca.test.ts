/**
 * Mesclar verbetes na Busca (04/12/2026): o verbete mesclado em outro é achado como o que ficou (o destaque, o «ver também» e
 * os objetos), e o que ficou leva também os objetos do que saiu.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from '../banco/cliente'
import { registrar } from '../usuario/estado'
import { buscar } from './consulta'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
const opcoes = { escopo: 'termo', filtros: {}, tabela } as const
const numeros = (r: { objetos: { numero: string }[] }) => r.objetos.map((o) => o.numero)

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  await registrar('verbete', 'GL-900008', 'alterar', { mescladoEm: 'GL-900002' })
})
afterAll(async () => {
  await registrar('verbete', 'GL-900008', 'alterar', { mescladoEm: null })
  usarMotor(null)
})

it('o nome do que saiu acha o que ficou, em destaque, com os objetos dos dois', async () => {
  const r = await buscar('estrela de prova', opcoes)
  expect(r.verbeteDestaque?.id).toBe('GL-900002')
  expect(r.verbetesRelacionados.map((v) => v.id)).not.toContain('GL-900008')
  expect(numeros(r)).toEqual(['CA00001', 'CA00002', 'CA00003'])
})

it('o nome do que ficou também traz os objetos do que saiu', async () => {
  const r = await buscar('figura denteada', opcoes)
  expect(r.verbeteDestaque?.id).toBe('GL-900002')
  expect(numeros(r)).toEqual(['CA00001', 'CA00002', 'CA00003'])
})
