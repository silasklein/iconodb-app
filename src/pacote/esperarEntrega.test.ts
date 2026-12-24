import { CADA_ESPERA_MS, ESPERAS, esperarEntrega } from './esperarEntrega'
import type { Fonte } from './manifesto'

/** Uma Fonte em que cada arquivo tem a identidade da vez: `muda(caminho, n)` diz em que pedido ela passa a ser outra. */
function fonte(muda: Record<string, number> = {}) {
  const pedidos: Record<string, number> = {}
  const f: Fonte = {
    listar: async () => [],
    baixar: async () => new ArrayBuffer(0),
    identidade: async (c) => {
      pedidos[c] = (pedidos[c] ?? 0) + 1
      if (c.endsWith('.gz') && muda.semGz) throw new Error('não está lá')
      return muda[c] !== undefined && pedidos[c]! > muda[c]! ? 'nova' : 'velha'
    },
  }
  return { f, pedidos }
}
const semDormir = () => {
  const dormidas: number[] = []
  return { dormidas, dormir: async (ms: number) => void dormidas.push(ms) }
}
const ARQ = 'nucleo/comum.sqlite'

it('da primeira vez, basta esperar um pouco: a entrega pode ter acabado entre o manifesto e o arquivo', async () => {
  const { f, pedidos } = fonte()
  const { dormidas, dormir } = semDormir()
  expect(await esperarEntrega(f, ARQ, { primeira: true, parou: () => false, dormir })).toBe('mudou')
  expect(dormidas).toEqual([CADA_ESPERA_MS])
  expect(pedidos).toEqual({})
})

it.each(['nucleo/manifest.json', ARQ, `${ARQ}.gz`])('depois, espera que o manifesto ou o arquivo mude no Dropbox (%s)', async (c) => {
  const { f } = fonte({ [c]: 3 })
  const { dormidas, dormir } = semDormir()
  expect(await esperarEntrega(f, ARQ, { primeira: false, parou: () => false, dormir })).toBe('mudou')
  expect(dormidas).toHaveLength(3)
})

it('nada muda: desiste ao fim de alguns minutos; um arquivo que não está lá não conta como mudança', async () => {
  const { f } = fonte({ semGz: 1 })
  const { dormidas, dormir } = semDormir()
  expect(await esperarEntrega(f, ARQ, { primeira: false, parou: () => false, dormir })).toBe('cansou')
  expect(dormidas).toHaveLength(ESPERAS)
})

it('a tela que se fechou para a espera, e a Fonte sem identidade só tem a primeira espera', async () => {
  const { dormidas, dormir } = semDormir()
  expect(await esperarEntrega(fonte().f, ARQ, { primeira: false, parou: () => dormidas.length === 2, dormir })).toBe('cansou')
  expect(dormidas).toHaveLength(2)
  const sem: Fonte = { listar: async () => [], baixar: async () => new ArrayBuffer(0) }
  expect(await esperarEntrega(sem, ARQ, { primeira: false, parou: () => false, dormir })).toBe('cansou')
  expect(dormidas).toHaveLength(2)
})
