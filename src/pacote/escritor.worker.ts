/**
 * Grava no OPFS com createSyncAccessHandle, que só existe num worker (ver armazem.ts):
 * - um arquivo inteiro de uma vez (`destino` e `bytes`), quando o navegador não oferece createWritable no thread principal;
 * - um arquivo grande aos pedaços (`tipo`), com o sha256 feito enquanto se grava: nada inteiro na memória.
 */
import { abrirAcessoSincrono, type AcessoSincrono } from './acessoSincrono'
import { Sha256Corrido } from './sha256Corrido'

interface Pedido {
  destino: string[]
  bytes: Uint8Array
}
export type PedidoDoEscritor = { tipo: 'comecar'; destino: string[] } | { tipo: 'pedaco'; bytes: Uint8Array } | { tipo: 'fechar' } | { tipo: 'soltar' }
export interface RespostaDoEscritor {
  sha256?: string
  erro?: string
  nome?: string
}

async function abrir(destino: string[]): Promise<AcessoSincrono> {
  let dir = await navigator.storage.getDirectory()
  for (const d of destino.slice(0, -1)) dir = await dir.getDirectoryHandle(d, { create: true })
  return abrirAcessoSincrono(await dir.getFileHandle(destino[destino.length - 1]!, { create: true }))
}

/** Grava tudo ou lança: o aparelho cheio pode gravar só uma parte, sem erro. */
function gravarTudo(acesso: AcessoSincrono, bytes: Uint8Array, em: number): void {
  const gravados = acesso.write(bytes, { at: em })
  if (gravados !== bytes.byteLength) throw new DOMException('O aparelho gravou só uma parte.', 'QuotaExceededError')
}

let acesso: AcessoSincrono | null = null
let soma = new Sha256Corrido()
let gravados = 0

const soltar = () => {
  acesso?.close()
  acesso = null
}

async function atender(p: PedidoDoEscritor): Promise<RespostaDoEscritor> {
  if (p.tipo === 'comecar') {
    acesso ??= await abrir(p.destino)
    acesso.truncate(0)
    soma = new Sha256Corrido()
    gravados = 0
  } else if (p.tipo === 'pedaco') {
    if (!acesso) throw new Error('O arquivo não está aberto.')
    gravarTudo(acesso, p.bytes, gravados)
    gravados += p.bytes.byteLength
    soma.juntar(p.bytes)
  } else if (p.tipo === 'fechar') {
    acesso?.flush()
    soltar()
    return { sha256: soma.fim() }
  } else soltar()
  return {}
}

async function gravarDeUmaVez({ destino, bytes }: Pedido): Promise<RespostaDoEscritor> {
  const a = await abrir(destino)
  try {
    a.truncate(0)
    gravarTudo(a, bytes, 0)
    a.flush()
  } finally {
    a.close()
  }
  return {}
}

self.onmessage = async (e: MessageEvent<Pedido | PedidoDoEscritor>) => {
  try {
    self.postMessage(await ('tipo' in e.data ? atender(e.data) : gravarDeUmaVez(e.data)))
  } catch (erro) {
    if ('tipo' in e.data) soltar()
    const comNome = erro as { message?: string; name?: string } | null
    self.postMessage({ erro: comNome?.message || String(erro), nome: comNome?.name })
  }
}
