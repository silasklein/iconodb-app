/**
 * A mudança das imagens do Cache Storage para os arquivos grandes (24/12/2026; o porquê em pacotesDeImagens.ts). Corre sozinha, com o
 * app aberto, aos poucos: cada lote vai para um arquivo e só então sai do cache. Interrompida, continua na abertura seguinte, que já
 * encontra um cache menor. Enquanto não acaba, uma imagem se procura nos arquivos e depois no cache. Nada se baixa de novo.
 */
import { useSyncExternalStore } from 'react'
import { chaveNoCache, NOME_DO_CACHE, PREFIXO_DA_CHAVE, tipoDaImagem, type CacheImagens } from './guardaDeImagens'
import { pacotesPadrao, type PacotesDeImagens } from './pacotesDeImagens'

const MUDOU = 'iconodb:imagens-em-pacotes'
const TRAVA = 'iconodb-mudanca-das-imagens'
const LOTE = 200
const AO_MESMO_TEMPO = 8

interface Antigo {
  ler(caminho: string): Promise<Uint8Array | null>
  /** Os caminhos de todas: uma lista grande, só pedida por quem precisa dela inteira. */
  nomes(): Promise<Set<string>>
  remover(caminho: string): Promise<void>
}

const jaMudou = (): boolean => {
  try {
    return localStorage.getItem(MUDOU) === '1'
  } catch {
    return false
  }
}
const marcarMudado = () => {
  try {
    localStorage.setItem(MUDOU, '1')
  } catch {
    /* sem localStorage: a próxima abertura pergunta de novo se há cache */
  }
}

let antigo: Promise<Antigo | null> | undefined
/** O cache de antes, se este aparelho ainda o tem. Depois da mudança, nem se pergunta: usar o Cache Storage é que custava caro. */
function cacheAntigo(): Promise<Antigo | null> {
  antigo ??= (async (): Promise<Antigo | null> => {
    if (jaMudou() || typeof caches === 'undefined') return null
    if (!(await caches.has(NOME_DO_CACHE))) {
      marcarMudado()
      return null
    }
    const cache = await caches.open(NOME_DO_CACHE)
    let nomes: Promise<Set<string>> | undefined
    return {
      nomes: () =>
        (nomes ??= cache.keys().then((l) => new Set(l.map((r) => decodeURI(new URL(r.url).pathname.slice(PREFIXO_DA_CHAVE.length)))))),
      async ler(caminho) {
        const r = await cache.match(chaveNoCache(caminho))
        return r ? new Uint8Array(await r.arrayBuffer()) : null
      },
      async remover(caminho) {
        await cache.delete(chaveNoCache(caminho))
        ;(await nomes)?.delete(caminho)
      },
    }
  })().catch(() => {
    antigo = undefined
    return null
  })
  return antigo
}

/** As imagens deste aparelho: os arquivos grandes e, enquanto a mudança não acaba, o cache de antes. */
export function imagensDoAparelho(pacotes: PacotesDeImagens = pacotesPadrao()): CacheImagens {
  return {
    async tem(caminho) {
      if (await pacotes.tem(caminho)) return true
      const a = await cacheAntigo()
      return a !== null && (await a.nomes()).has(caminho)
    },
    async obter(caminho) {
      if (!(await pacotes.tem(caminho))) {
        const bytes = await (await cacheAntigo())?.ler(caminho)
        if (bytes) return new Blob([bytes as BlobPart], { type: tipoDaImagem(caminho) })
      }
      return pacotes.obter(caminho)
    },
    guardar: (caminho, bytes, tipo) => pacotes.guardar(caminho, bytes, tipo),
    async remover(caminho) {
      await pacotes.remover(caminho)
      await (await cacheAntigo())?.remover(caminho)
    },
    esvaziar: () => pacotes.esvaziar(),
    consolidar: () => pacotes.consolidar(),
  }
}

export interface Mudanca {
  feitas: number
  total: number
}
let andamento: Mudanca | null = null
const ouvintes = new Set<() => void>()
const anunciar = (m: Mudanca | null) => {
  andamento = m
  for (const o of ouvintes) o()
}
/** Quanto da mudança já foi feito; null quando não há mudança nenhuma. */
export const useMudancaDasImagens = (): Mudanca | null =>
  useSyncExternalStore(
    (o) => {
      ouvintes.add(o)
      return () => ouvintes.delete(o)
    },
    () => andamento,
  )

async function cadaUm(lista: readonly string[], fazer: (caminho: string) => Promise<void>): Promise<void> {
  let i = 0
  await Promise.all(
    Array.from({ length: AO_MESMO_TEMPO }, async () => {
      while (i < lista.length) await fazer(lista[i++]!)
    }),
  )
}

async function mudar(pacotes: PacotesDeImagens): Promise<void> {
  const a = await cacheAntigo()
  if (!a) return
  const todas = [...(await a.nomes())]
  const total = todas.length
  anunciar({ feitas: 0, total })
  try {
    for (let i = 0; i < total; i += LOTE) {
      const lote = todas.slice(i, i + LOTE)
      await cadaUm(lote, async (c) => {
        // a que já está num arquivo é a mesma ou mais nova
        if (await pacotes.tem(c)) return
        const bytes = await a.ler(c)
        if (bytes) await pacotes.guardarSeFalta(c, bytes)
      })
      await pacotes.esvaziar()
      await cadaUm(lote, (c) => a.remover(c))
      anunciar({ feitas: Math.min(i + LOTE, total), total })
      await new Promise((ok) => setTimeout(ok, 0)) // a tela primeiro
    }
    await pacotes.consolidar()
    await caches.delete(NOME_DO_CACHE)
    marcarMudado()
    antigo = Promise.resolve(null)
  } finally {
    anunciar(null)
  }
}

/** Faz a mudança, se há o que mudar. Uma janela por vez; uma falha (sem espaço) fica para a próxima abertura. Nunca lança. */
export async function mudarAsImagens(pacotes: PacotesDeImagens = pacotesPadrao()): Promise<void> {
  try {
    if (jaMudou()) {
      await pacotes.consolidarSePreciso()
      return
    }
    const travas = navigator.locks
    if (typeof travas?.request !== 'function') await mudar(pacotes)
    else
      await travas.request(TRAVA, { ifAvailable: true }, async (trava) => {
        if (trava) await mudar(pacotes)
      })
  } catch (erro) {
    console.warn('IconoDB: a mudança das imagens parou; continua na próxima abertura.', erro)
  }
}

/** Testes: esquece o que se sabe do cache de antes. */
export function esquecerOAntigo(): void {
  antigo = undefined
}
