/**
 * Os bancos viajam comprimidos (plano 7, 24/12/2026): a cópia `.gz` do pacote desce, desfaz-se no caminho e o sha256 conferido é o do
 * banco inteiro. Se ela falta ou está estragada, desce o inteiro, que continua no pacote.
 */
import { gzipSync } from 'node:zlib'
import { fonteDeTeste } from '../../tests/suporte/fonteDeTeste'
import { ErroDePacoteAusente } from '../dropbox/tentativas'
import { armazemMemoria, type Armazem } from './armazem'
import { lerArquivoDoPacote, sincronizarPacote } from './baixar'
import { cacheMemoria } from './imagens'
import { ErroDeIntegridade, ErroDeRede, validarPacote, type Fonte, type Manifesto } from './manifesto'

const MANIFESTO = 'nucleo/manifest.json'
const COMUM = 'nucleo/comum.sqlite'

async function comprimida(quebra: { semCopia?: string; estragada?: string; cortada?: string; cairUmaVez?: string; semRede?: string; outroBanco?: string } = {}) {
  const base = fonteDeTeste()
  const m = JSON.parse(new TextDecoder().decode(await base.baixar(MANIFESTO))) as Manifesto
  const copias = new Map<string, Uint8Array>()
  for (const [c, a] of Object.entries(m.arquivos)) {
    if (!c.endsWith('.sqlite')) continue
    const gz = new Uint8Array(gzipSync(Buffer.from(await base.baixar(c)), { level: 9 }))
    a.gz = { bytes: gz.length }
    copias.set(`${c}.gz`, gz)
  }
  const pedidos: string[] = []
  let caiu = false
  const fonte: Fonte = {
    ...base,
    baixar: async (c) => (c === MANIFESTO ? (new TextEncoder().encode(JSON.stringify(m)).buffer as ArrayBuffer) : base.baixar(c)),
    async baixarEmPedacos(c, destino) {
      pedidos.push(c)
      if (quebra.semCopia === c) throw new ErroDePacoteAusente(c)
      if (quebra.semRede === c) throw new ErroDeRede()
      let b = (copias.get(c) ?? new Uint8Array(await base.baixar(c))).slice()
      if (quebra.outroBanco === c) b = new Uint8Array(gzipSync(Buffer.from('outro banco')))
      if (quebra.estragada === c) b.fill(0xff, 200, 400)
      if (quebra.cortada === c) b = b.slice(0, b.length >> 1)
      for (;;) {
        await destino.recomecar()
        let i = 0
        for (; i < b.length; i += 3_000) {
          if (quebra.cairUmaVez === c && !caiu && i > 0) break
          await destino.receber(b.slice(i, i + 3_000))
        }
        if (i >= b.length) return
        caiu = true
      }
    },
  }
  return { fonte, pedidos, m }
}
const opcoes = (armazem: Armazem) => ({ armazem, cache: cacheMemoria(), aosPedacosDesde: 5_000 })
const igualAoDoPacote = async (armazem: Armazem, c: string) =>
  Buffer.compare(Buffer.from((await lerArquivoDoPacote(c, armazem))!), Buffer.from(await fonteDeTeste().baixar(c))) === 0

describe('os bancos comprimidos', () => {
  it('só as cópias comprimidas descem, os bancos ficam iguais, e a barra conta o que passa pela rede', async () => {
    const armazem = armazemMemoria()
    const { fonte, pedidos, m } = await comprimida()
    const passos: [number, number][] = []
    await sincronizarPacote(fonte, (e, f, t) => e === 'Banco de dados' && passos.push([f, t]), opcoes(armazem))
    const bancos = Object.keys(m.arquivos).filter((c) => c.endsWith('.sqlite'))
    expect([...pedidos].sort()).toEqual(bancos.map((c) => `${c}.gz`).sort())
    for (const c of bancos) expect(await igualAoDoPacote(armazem, c), c).toBe(true)
    const esperado = Object.entries(m.arquivos)
      .filter(([c]) => c.startsWith('nucleo/'))
      .reduce((s, [, a]) => s + (a.gz?.bytes ?? a.bytes), 0)
    expect(passos.at(-1)).toEqual([esperado, esperado])
  })

  it('a cópia é de outro banco (uma entrega no meio do caminho): com `semReserva` para ali, sem baixar o inteiro; sem ela, o inteiro', async () => {
    const { fonte, pedidos } = await comprimida({ outroBanco: `${COMUM}.gz` })
    await expect(sincronizarPacote(fonte, () => undefined, { ...opcoes(armazemMemoria()), semReserva: true })).rejects.toMatchObject({ name: new ErroDeIntegridade(COMUM).name, caminho: COMUM })
    expect(pedidos).not.toContain(COMUM)
    const armazem = armazemMemoria()
    await sincronizarPacote(fonte, () => undefined, opcoes(armazem))
    expect(pedidos).toContain(COMUM)
    expect(await igualAoDoPacote(armazem, COMUM)).toBe(true)
  })

  it('a rede cai no meio: recomeça e confere', async () => {
    const armazem = armazemMemoria()
    const { fonte } = await comprimida({ cairUmaVez: `${COMUM}.gz` })
    await sincronizarPacote(fonte, () => undefined, opcoes(armazem))
    expect(await igualAoDoPacote(armazem, COMUM)).toBe(true)
  })

  it.each([['falta no Dropbox', 'semCopia'], ['está estragada', 'estragada'], ['veio cortada', 'cortada']] as const)('se a cópia %s, desce o banco inteiro', async (_nome, quebra) => {
    const armazem = armazemMemoria()
    const { fonte, pedidos } = await comprimida({ [quebra]: `${COMUM}.gz` })
    const passos: [number, number][] = []
    expect(await sincronizarPacote(fonte, (e, f, t) => e === 'Banco de dados' && passos.push([f, t]), opcoes(armazem))).toBe('atualizado')
    expect(pedidos).toContain(COMUM)
    expect(await igualAoDoPacote(armazem, COMUM)).toBe(true)
    expect(passos.at(-1)![0]).toBe(passos.at(-1)![1])
    expect(Math.max(...passos.map(([f]) => f))).toBeLessThanOrEqual(passos[0]![1])
  })

  it('sem rede não tenta o inteiro: o erro sobe', async () => {
    const { fonte, pedidos } = await comprimida({ semRede: `${COMUM}.gz` })
    await expect(sincronizarPacote(fonte, () => undefined, opcoes(armazemMemoria()))).rejects.toBeInstanceOf(ErroDeRede)
    expect(pedidos).not.toContain(COMUM)
  })

  it('um navegador que não sabe descomprimir baixa os inteiros', async () => {
    vi.stubGlobal('DecompressionStream', undefined)
    try {
      const armazem = armazemMemoria()
      const { fonte, pedidos } = await comprimida()
      await sincronizarPacote(fonte, () => undefined, opcoes(armazem))
      expect(pedidos.filter((c) => c.endsWith('.gz'))).toEqual([])
      expect(await igualAoDoPacote(armazem, COMUM)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('o tamanho da cópia no manifesto tem de ser um número', async () => {
    const { m } = await comprimida()
    m.arquivos[COMUM]!.gz = { bytes: -1 }
    expect(() => validarPacote(m)).toThrow(/comum\.sqlite\.gz/)
  })
})
