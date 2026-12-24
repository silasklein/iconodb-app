/**
 * Os bancos grandes vão da rede para o aparelho aos pedaços (24/12/2026): o iPhone recusava o da CSSL (140 MB) inteiro na memória.
 */
import { fonteDeTeste } from '../../tests/suporte/fonteDeTeste'
import { armazemMemoria, type Armazem } from './armazem'
import { arquivoDoErro, lerArquivoDoPacote, lerEstado, sincronizarPacote } from './baixar'
import { cacheMemoria } from './imagens'
import { ErroDeIntegridade, type Fonte, type Manifesto } from './manifesto'

const MANIFESTO = 'nucleo/manifest.json'
const COMUM = 'nucleo/comum.sqlite'

/** A fonte de teste que entrega os bancos em pedaços de 10 000 bytes; `quebra` mexe no que passa. */
function emPedacos(quebra: { corromper?: string; cairUmaVez?: string } = {}) {
  const base = fonteDeTeste()
  const inteiros: string[] = []
  const aosPedacos: string[] = []
  let caiu = false
  const fonte: Fonte = {
    ...base,
    async baixar(c) {
      if (c !== MANIFESTO) inteiros.push(c)
      return base.baixar(c)
    },
    async baixarEmPedacos(c, destino) {
      aosPedacos.push(c)
      const b = new Uint8Array(await base.baixar(c)).slice()
      if (quebra.corromper === c) b[b.length - 1]! ^= 1
      for (let tentativa = 0; ; tentativa++) {
        await destino.recomecar()
        let i = 0
        for (; i < b.length; i += 10_000) {
          if (quebra.cairUmaVez === c && !caiu && i > 0) break
          await destino.receber(b.slice(i, i + 10_000))
        }
        if (i >= b.length) return
        caiu = true // a rede caiu no meio: a fonte tenta de novo, do começo
      }
    },
  }
  return { fonte, inteiros, aosPedacos }
}

const opcoes = (armazem: Armazem) => ({ armazem, cache: cacheMemoria(), aosPedacosDesde: 5_000 })
const manifesto = async (): Promise<Manifesto> => JSON.parse(new TextDecoder().decode(await fonteDeTeste().baixar(MANIFESTO))) as Manifesto

describe('os bancos aos pedaços', () => {
  it('os grandes vão aos pedaços e ficam iguais aos do pacote; os pequenos, de uma vez', async () => {
    const armazem = armazemMemoria()
    const { fonte, inteiros, aosPedacos } = emPedacos()
    const o = opcoes(armazem)
    expect(await sincronizarPacote(fonte, () => undefined, o)).toBe('atualizado')
    const m = await manifesto()
    const nucleo = Object.entries(m.arquivos).filter(([c]) => c.startsWith('nucleo/'))
    expect([...aosPedacos].sort()).toEqual(nucleo.filter(([, a]) => a.bytes >= 5_000).map(([c]) => c).sort())
    expect(aosPedacos).toContain(COMUM)
    expect(inteiros.filter((c) => c.startsWith('nucleo/')).sort()).toEqual(nucleo.filter(([, a]) => a.bytes < 5_000).map(([c]) => c).sort())
    const guardado = await lerArquivoDoPacote(COMUM, armazem)
    expect(Buffer.compare(Buffer.from(guardado!), Buffer.from(await fonteDeTeste().baixar(COMUM)))).toBe(0)
    // e da segunda vez não baixa nada
    aosPedacos.length = 0
    expect(await sincronizarPacote(fonte, () => undefined, o)).toBe('igual')
    expect(aosPedacos).toEqual([])
  })

  it('a barra anda com os pedaços, volta quando a rede cai no meio, e termina no total', async () => {
    const armazem = armazemMemoria()
    const { fonte } = emPedacos({ cairUmaVez: COMUM })
    const passos: number[] = []
    let total = 0
    await sincronizarPacote(fonte, (etapa, feito, t) => etapa === 'Banco de dados' && (passos.push(feito), (total = t)), opcoes(armazem))
    expect(passos.at(-1)).toBe(total)
    expect(Math.max(...passos)).toBe(total)
    expect(Math.min(...passos)).toBe(0)
    expect(passos.length).toBeGreaterThan(Object.keys((await manifesto()).arquivos).filter((c) => c.startsWith('nucleo/')).length)
    expect(await lerEstado(armazem)).not.toBeNull()
  })

  it('o que não confere é apagado, o pacote não troca, e o erro diz em que arquivo foi', async () => {
    const armazem = armazemMemoria()
    const { fonte } = emPedacos({ corromper: COMUM })
    const erro = await sincronizarPacote(fonte, () => undefined, opcoes(armazem)).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroDeIntegridade)
    expect(arquivoDoErro(erro)).toBe(COMUM)
    expect(await lerEstado(armazem)).toBeNull()
    const sha = (await manifesto()).arquivos[COMUM]!.sha256
    expect(await armazem.existe(`blobs/${sha}`)).toBe(false)
    // o que já tinha vindo fica: a vez seguinte só baixa o que falta
    const outra = emPedacos()
    await sincronizarPacote(outra.fonte, () => undefined, opcoes(armazem))
    expect(outra.aosPedacos).toContain(COMUM)
    expect(outra.aosPedacos.length).toBeLessThan(Object.keys((await manifesto()).arquivos).filter((c) => c.startsWith('nucleo/')).length)
  })

  it('sem escritor no armazém, ou sem pedaços na fonte, tudo como antes', async () => {
    const semEscritor = armazemMemoria()
    delete semEscritor.escritor
    const a = emPedacos()
    await sincronizarPacote(a.fonte, () => undefined, opcoes(semEscritor))
    expect(a.aosPedacos).toEqual([])
    expect(await lerEstado(semEscritor)).not.toBeNull()
  })
})
