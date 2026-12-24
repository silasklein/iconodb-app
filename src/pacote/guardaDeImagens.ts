/**
 * O que é «guardar imagens»: a interface e as duas formas simples, na memória (testes) e no Cache Storage (as poucas imagens do usuário;
 * src/imagens-usuario/local.ts). As do pacote, dezenas de milhares, ficam em arquivos grandes (pacotesDeImagens.ts).
 */
/** O cache em que as imagens do pacote ficavam até 24/12/2026 (mudarImagens.ts). */
export const NOME_DO_CACHE = 'iconodb-imagens'

/** A chave de uma imagem num cache: um endereço que não existe no site. */
export const PREFIXO_DA_CHAVE = '/__imagens/'
export const chaveNoCache = (caminho: string) => new Request(`${location.origin}${PREFIXO_DA_CHAVE}${encodeURI(caminho)}`)

export interface CacheImagens {
  /** A imagem está guardada? (Mais barato que obter: não lê o conteúdo.) */
  tem(caminho: string): Promise<boolean>
  obter(caminho: string): Promise<Blob | null>
  guardar(caminho: string, bytes: Uint8Array, tipo: string): Promise<void>
  remover(caminho: string): Promise<void>
  /** Grava o que ainda está só na memória. Sem ela, `guardar` já grava. */
  esvaziar?(): Promise<void>
  /** Depois de muitas mudanças: arruma o que ficou guardado. */
  consolidar?(): Promise<void>
}

export function cacheMemoria(): CacheImagens {
  const itens = new Map<string, { bytes: Uint8Array; tipo: string }>()
  return {
    async tem(caminho) {
      return itens.has(caminho)
    },
    async obter(caminho) {
      const i = itens.get(caminho)
      return i ? new Blob([i.bytes.slice()], { type: i.tipo }) : null
    },
    async guardar(caminho, bytes, tipo) {
      itens.set(caminho, { bytes: bytes.slice(), tipo })
    },
    async remover(caminho) {
      itens.delete(caminho)
    },
  }
}

export function cacheStorage(nome: string): CacheImagens {
  const abrir = () => caches.open(nome)
  return {
    async tem(caminho) {
      return (await (await abrir()).match(chaveNoCache(caminho))) !== undefined
    },
    async obter(caminho) {
      const r = await (await abrir()).match(chaveNoCache(caminho))
      return r ? r.blob() : null
    },
    async guardar(caminho, bytes, tipo) {
      const corpo = new Blob([bytes as BlobPart], { type: tipo })
      await (await abrir()).put(chaveNoCache(caminho), new Response(corpo, { headers: { 'Content-Type': tipo } }))
    },
    async remover(caminho) {
      await (await abrir()).delete(chaveNoCache(caminho))
    },
  }
}

export function tipoDaImagem(caminho: string): string {
  const ext = caminho.slice(caminho.lastIndexOf('.') + 1).toLowerCase()
  if (ext === 'png') return 'image/png'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  return 'image/webp'
}
