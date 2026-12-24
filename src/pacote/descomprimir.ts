/**
 * O gzip desfeito à medida que chega (plano 7, 24/12/2026): os bancos viajam comprimidos (301 → 77 MB) e no aparelho ficam como
 * sempre. O sha256 conferido é o do banco inteiro, já descomprimido.
 */
import type { Destino } from './manifesto'

/** Este navegador sabe desfazer o gzip? (Safari 16.4 em diante.) Sem isso, vem o arquivo inteiro, como antes. */
export const sabeDescomprimir = (): boolean => typeof DecompressionStream === 'function'

/** O que sai do gzip vem em pedaços pequenos: juntam-se até aqui antes de ir para o destino. */
const TAMANHO_DO_PEDACO = 1024 * 1024

interface Tentativa {
  entrada: WritableStreamDefaultWriter<BufferSource>
  /** Termina quando o último pedaço descomprimido foi entregue; rejeita com um gzip estragado ou se o destino falha. */
  saida: Promise<void>
}

function comecar(destino: Destino): Tentativa {
  const gzip = new DecompressionStream('gzip')
  const leitor = gzip.readable.getReader()
  const levar = async () => {
    let junto = new Uint8Array(TAMANHO_DO_PEDACO)
    let n = 0
    const mandar = async () => {
      if (n === 0) return
      const pedaco = n === junto.length ? junto : junto.slice(0, n)
      junto = new Uint8Array(TAMANHO_DO_PEDACO)
      n = 0
      await destino.receber(pedaco)
    }
    try {
      for (;;) {
        const { done, value } = await leitor.read()
        if (done) break
        for (let i = 0; i < value.length; ) {
          const quantos = Math.min(value.length - i, junto.length - n)
          junto.set(value.subarray(i, i + quantos), n)
          n += quantos
          i += quantos
          if (n === junto.length) await mandar()
        }
      }
      await mandar()
    } catch (erro) {
      await leitor.cancel(erro).catch(() => undefined)
      throw erro
    }
  }
  const saida = levar()
  saida.catch(() => undefined) // quem espera é `receber` ou `terminar`; até lá, não é uma rejeição solta
  return { entrada: gzip.writable.getWriter(), saida }
}

/**
 * Um destino que recebe o gzip e entrega a `destino` o conteúdo. Depois do último pedaço, `terminar()` espera o resto sair. Quem
 * desiste no meio chama `largar()`.
 */
export function descomprimindo(destino: Destino): Destino & { terminar(): Promise<void>; largar(): Promise<void> } {
  let atual: Tentativa | null = null
  const largar = async () => {
    const t = atual
    atual = null
    if (!t) return
    await t.entrada.abort().catch(() => undefined)
    await t.saida.catch(() => undefined)
  }
  return {
    async recomecar() {
      await largar()
      await destino.recomecar()
      atual = comecar(destino)
    },
    async receber(pedaco) {
      const t = atual!
      // se a saída falhou (o aparelho sem espaço), a entrada ficaria à espera: o erro que vale é o dela
      await Promise.race([t.entrada.write(pedaco as BufferSource), t.saida.then(() => undefined)])
    },
    async terminar() {
      const t = atual!
      atual = null
      await Promise.all([t.entrada.close(), t.saida]).catch(async (erro: unknown) => {
        await t.saida // o erro do destino, se foi ele, vale mais que o do gzip
        throw erro
      })
    },
    largar,
  }
}
