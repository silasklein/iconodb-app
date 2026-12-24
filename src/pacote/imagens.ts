/**
 * Imagens do pacote. As miniaturas vêm na primeira sincronização; as imagens de
 * tela, ao abrir (urlImagem). Tudo fica no OPFS, em poucos arquivos grandes (pacotesDeImagens.ts). Até 24/12/2026 ficava no
 * Cache Storage (cache "iconodb-imagens"), e o que um aparelho ainda tem lá se lê de lá até a mudança acabar (mudarImagens.ts).
 */
import { fonteDropbox } from '../dropbox/fonte'
import { armazemPadrao, type Armazem } from './armazem'
import { lerEstado } from './local'
import { cacheMemoria, tipoDaImagem, type CacheImagens } from './guardaDeImagens'
import { imagensDoAparelho } from './mudarImagens'
import { sha256, type Fonte } from './manifesto'

export { cacheMemoria, tipoDaImagem, type CacheImagens }

let cachePadrao: CacheImagens | null = null

export function cacheImagensPadrao(): CacheImagens {
  if (typeof navigator === 'undefined' || typeof navigator.storage?.getDirectory !== 'function') throw new Error('Este navegador não permite guardar imagens no aparelho.')
  cachePadrao ??= imagensDoAparelho()
  return cachePadrao
}

/** Um endereço (blob:) por imagem: reaproveitado, para não vazar um novo a cada tela. */
const urls = new Map<string, string>()
const emAndamento = new Map<string, Promise<string | null>>()

/** Esquece (e libera) o endereço da imagem, por exemplo quando ela mudou no pacote. */
export function esquecerUrl(caminho: string): void {
  const u = urls.get(caminho)
  if (u) URL.revokeObjectURL(u)
  urls.delete(caminho)
}

export function liberarUrls(): void {
  for (const c of [...urls.keys()]) esquecerUrl(c)
}

export interface OpcoesDeImagem {
  cache?: CacheImagens
  armazem?: Armazem
  /** Como obter a Fonte quando a imagem não está no aparelho; null = sem login. Pode lançar sem rede. */
  fonte?: () => Promise<Fonte | null>
}

async function buscar(caminho: string, opcoes: OpcoesDeImagem): Promise<string | null> {
  const cache = opcoes.cache ?? cacheImagensPadrao()
  const guardada = await cache.obter(caminho)
  if (guardada) return novoUrl(caminho, guardada)

  // Não há cópia: busca na fonte (só imagens que o pacote declara, conferidas pelo sha256).
  try {
    const entrada = (await lerEstado(opcoes.armazem ?? armazemPadrao()))?.arquivos[caminho]
    if (!entrada) return null
    const fonte = await (opcoes.fonte ?? fonteDropbox)()
    if (!fonte) return null
    const bytes = new Uint8Array(await fonte.baixar(caminho))
    if ((await sha256(bytes)) !== entrada.sha256) return null
    const tipo = tipoDaImagem(caminho)
    await cache.guardar(caminho, bytes, tipo).catch(() => undefined) // sem espaço no aparelho, a imagem aparece assim mesmo
    void cache.esvaziar?.().catch(() => undefined) // já para o aparelho: quem abriu a imagem pode fechar o app a seguir
    return novoUrl(caminho, new Blob([bytes as BlobPart], { type: tipo }))
  } catch {
    // Sem internet, sem login ou fonte com defeito: a tela mostra o marcador.
    return null
  }
}

function novoUrl(caminho: string, blob: Blob): string {
  const existente = urls.get(caminho)
  if (existente) return existente
  const url = URL.createObjectURL(blob)
  urls.set(caminho, url)
  return url
}

/**
 * Endereço da imagem para usar em <img src>. Usa a cópia do aparelho; sem ela,
 * busca no Dropbox e guarda. null quando não há cópia e nem rede.
 */
export function urlImagem(caminho: string, opcoes: OpcoesDeImagem = {}): Promise<string | null> {
  const pronta = urls.get(caminho)
  if (pronta) return Promise.resolve(pronta)
  let fazendo = emAndamento.get(caminho)
  if (!fazendo) {
    fazendo = buscar(caminho, opcoes).finally(() => emAndamento.delete(caminho))
    emAndamento.set(caminho, fazendo)
  }
  return fazendo
}
