/**
 * Onde o pacote fica guardado no aparelho. Uma interface mínima, com duas
 * implementações: o OPFS (o app) e a memória (os testes).
 *
 * Os caminhos são relativos à pasta `pacote/` do OPFS e usam "/".
 * Nada aqui depende de FileSystemHandle.move() (não é confiável no Safari):
 * quem precisa de troca atômica grava o arquivo novo ao lado e muda um ponteiro.
 */
import type { PedidoDoEscritor, RespostaDoEscritor } from './escritor.worker'
import { Sha256Corrido } from './sha256Corrido'

export interface Armazem {
  /** Os bytes do arquivo, ou null se não existe. */
  ler(caminho: string): Promise<Uint8Array | null>
  /** Grava (substituindo o que houver). Só devolve depois de gravar por inteiro. */
  gravar(caminho: string, bytes: Uint8Array): Promise<void>
  existe(caminho: string): Promise<boolean>
  /** Remove o arquivo; remover o que não existe não é erro. */
  remover(caminho: string): Promise<void>
  /** Caminhos dos arquivos sob o prefixo (recursivo); prefixo "" lista tudo. */
  listar(prefixo: string): Promise<string[]>
  /**
   * O arquivo como Blob, sem ler o conteúdo (no OPFS, o File de `getFile()`): para enviar em fatias um arquivo grande
   * sem copiá-lo inteiro para a memória. Opcional.
   */
  arquivo?(caminho: string): Promise<Blob | null>
  /**
   * Grava um arquivo grande aos pedaços, sem tê-lo inteiro na memória (24/12/2026: o iPhone não aguentou um de 140 MB). O que
   * houver no caminho é substituído já no começo. Opcional.
   */
  escritor?(caminho: string): Promise<Escritor>
}

export interface Escritor {
  /** Volta ao começo, sem nada gravado. */
  recomecar(): Promise<void>
  /** Os bytes são entregues: quem chama não os usa mais. */
  escrever(bytes: Uint8Array): Promise<void>
  /** Fecha o arquivo e devolve o sha256 do que foi gravado. */
  fechar(): Promise<string>
  /** Desiste: fecha e apaga o arquivo. Nunca lança. */
  descartar(): Promise<void>
}

export function armazemMemoria(): Armazem {
  const arquivos = new Map<string, Uint8Array>()
  return {
    async ler(caminho) {
      const b = arquivos.get(caminho)
      return b ? b.slice() : null
    },
    async gravar(caminho, bytes) {
      arquivos.set(caminho, bytes.slice())
    },
    async existe(caminho) {
      return arquivos.has(caminho)
    },
    async remover(caminho) {
      arquivos.delete(caminho)
    },
    async listar(prefixo) {
      const base = prefixo === '' ? '' : `${prefixo.replace(/\/+$/, '')}/`
      return [...arquivos.keys()].filter((c) => c.startsWith(base))
    },
    async arquivo(caminho) {
      const b = arquivos.get(caminho)
      return b ? new Blob([b.slice() as BlobPart]) : null
    },
    async escritor(caminho) {
      let pedacos: Uint8Array[] = []
      return {
        async recomecar() {
          pedacos = []
        },
        async escrever(bytes) {
          pedacos.push(bytes.slice())
        },
        async fechar() {
          const inteiro = new Uint8Array(pedacos.reduce((n, p) => n + p.length, 0))
          const soma = new Sha256Corrido()
          let em = 0
          for (const p of pedacos) {
            inteiro.set(p, em)
            soma.juntar(p)
            em += p.length
          }
          arquivos.set(caminho, inteiro)
          return soma.fim()
        },
        async descartar() {
          pedacos = []
          arquivos.delete(caminho)
        },
      }
    },
  }
}

const PASTA_RAIZ = 'pacote'

function partes(caminho: string): string[] {
  return caminho.split('/').filter((p) => p !== '')
}

function naoEncontrado(erro: unknown): boolean {
  const nome = (erro as { name?: unknown } | null)?.name
  return nome === 'NotFoundError' || nome === 'TypeMismatchError'
}

/** Um erro com o nome do original (o worker só manda texto; QuotaExceededError precisa chegar como tal). */
function erroComNome(mensagem: string, nome?: string): Error {
  const e = new Error(mensagem)
  if (nome) e.name = nome
  return e
}

/** Escreve num worker (createSyncAccessHandle), para navegadores sem createWritable no thread principal. */
function escreverNoWorker(raiz: string, destino: string[], bytes: Uint8Array): Promise<void> {
  return new Promise((ok, falha) => {
    const worker = new Worker(new URL('./escritor.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ erro?: string; nome?: string }>) => {
      worker.terminate()
      if (e.data.erro) falha(erroComNome(e.data.erro, e.data.nome))
      else ok()
    }
    worker.onerror = (e) => {
      worker.terminate()
      falha(new Error(e.message))
    }
    const copia = bytes.slice()
    worker.postMessage({ destino: [raiz, ...destino], bytes: copia }, [copia.buffer])
  })
}

/**
 * O escritor aos pedaços: um worker com o arquivo aberto (createSyncAccessHandle, que grava no lugar, sem a cópia do
 * createWritable), que também faz a conta do sha256. Um pedido por vez, cada um com a sua resposta.
 */
function escritorNoWorker(destino: string[], apagar: () => Promise<void>): Escritor {
  const worker = new Worker(new URL('./escritor.worker.ts', import.meta.url), { type: 'module' })
  let espera: { ok: (r: RespostaDoEscritor) => void; falha: (e: Error) => void } | null = null
  let quebrou: Error | null = null
  const falhar = (e: Error) => {
    quebrou = e
    espera?.falha(e)
    espera = null
  }
  worker.onmessage = (e: MessageEvent<RespostaDoEscritor>) => {
    if (e.data.erro) return falhar(erroComNome(e.data.erro, e.data.nome))
    espera?.ok(e.data)
    espera = null
  }
  worker.onerror = (e) => falhar(new Error(e.message || 'O gravador do aparelho parou.'))
  const pedir = (pedido: PedidoDoEscritor, transferir: Transferable[] = []) =>
    new Promise<RespostaDoEscritor>((ok, falha) => {
      if (quebrou) return falha(quebrou)
      espera = { ok, falha }
      worker.postMessage(pedido, transferir)
    })
  /** Sem o worker, ninguém responderia: um pedido depois disto falha na hora. */
  const acabar = () => {
    worker.terminate()
    quebrou ??= new Error('O arquivo já foi fechado.')
  }
  return {
    async recomecar() {
      await pedir({ tipo: 'comecar', destino })
    },
    async escrever(bytes) {
      // só o pedaço, nunca um buffer maior de que ele é uma vista
      const b = bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice()
      await pedir({ tipo: 'pedaco', bytes: b }, [b.buffer])
    },
    async fechar() {
      const { sha256 } = await pedir({ tipo: 'fechar' })
      acabar()
      return sha256!
    },
    async descartar() {
      if (!quebrou) await pedir({ tipo: 'soltar' }).catch(() => undefined)
      acabar()
      await apagar().catch(() => undefined)
    },
  }
}

export interface OpcoesOpfs {
  /** Força o caminho do worker (para testar). */
  semCreateWritable?: boolean
  /** A pasta do OPFS (padrão: `pacote`). As imagens do usuário usam outra (src/imagens-usuario/local.ts). */
  pasta?: string
}

export function armazemOpfs(opcoes: OpcoesOpfs = {}): Armazem {
  const nomeDaPasta = opcoes.pasta ?? PASTA_RAIZ
  let raiz: Promise<FileSystemDirectoryHandle> | null = null
  const pasta = () => {
    raiz ??= navigator.storage.getDirectory().then((r) => r.getDirectoryHandle(nomeDaPasta, { create: true }))
    return raiz
  }

  async function diretorio(dirs: string[], criar: boolean): Promise<FileSystemDirectoryHandle | null> {
    let atual = await pasta()
    for (const nome of dirs) {
      try {
        atual = await atual.getDirectoryHandle(nome, { create: criar })
      } catch (erro) {
        if (naoEncontrado(erro)) return null
        throw erro
      }
    }
    return atual
  }

  async function arquivo(caminho: string): Promise<FileSystemFileHandle | null> {
    const p = partes(caminho)
    const nome = p.pop()
    if (nome === undefined) return null
    const dir = await diretorio(p, false)
    if (!dir) return null
    try {
      return await dir.getFileHandle(nome)
    } catch (erro) {
      if (naoEncontrado(erro)) return null
      throw erro
    }
  }

  async function listarDir(dir: FileSystemDirectoryHandle, prefixo: string, saida: string[]): Promise<void> {
    for await (const [nome, handle] of dir.entries()) {
      const caminho = prefixo === '' ? nome : `${prefixo}/${nome}`
      if (handle.kind === 'directory') await listarDir(handle as FileSystemDirectoryHandle, caminho, saida)
      else saida.push(caminho)
    }
  }

  async function remover(caminho: string): Promise<void> {
    const p = partes(caminho)
    const nome = p.pop()
    if (nome === undefined) return
    const dir = await diretorio(p, false)
    if (!dir) return
    try {
      await dir.removeEntry(nome)
    } catch (erro) {
      if (!naoEncontrado(erro)) throw erro
    }
  }

  return {
    async ler(caminho) {
      const h = await arquivo(caminho)
      if (!h) return null
      return new Uint8Array(await (await h.getFile()).arrayBuffer())
    },
    async gravar(caminho, bytes) {
      const p = partes(caminho)
      const nome = p.pop()
      if (nome === undefined) throw new Error('Caminho vazio')
      const dir = (await diretorio(p, true))!
      const h = await dir.getFileHandle(nome, { create: true })
      if (!opcoes.semCreateWritable && typeof h.createWritable === 'function') {
        const w = await h.createWritable()
        await w.write(bytes as BufferSource)
        await w.close()
      } else {
        await escreverNoWorker(nomeDaPasta, partes(caminho), bytes)
      }
    },
    async existe(caminho) {
      return (await arquivo(caminho)) !== null
    },
    async arquivo(caminho) {
      const h = await arquivo(caminho)
      return h ? h.getFile() : null
    },
    remover,
    async escritor(caminho) {
      return escritorNoWorker([nomeDaPasta, ...partes(caminho)], () => remover(caminho))
    },
    async listar(prefixo) {
      const dir = await diretorio(partes(prefixo), false)
      if (!dir) return []
      const saida: string[] = []
      await listarDir(dir, partes(prefixo).join('/'), saida)
      return saida
    },
  }
}

let padrao: Armazem | null = null

/** O armazém do app: o OPFS. Lança se o navegador não tem OPFS. */
export function armazemPadrao(): Armazem {
  if (typeof navigator === 'undefined' || typeof navigator.storage?.getDirectory !== 'function') {
    throw new Error('Este navegador não permite guardar o banco no aparelho.')
  }
  padrao ??= armazemOpfs()
  return padrao
}
