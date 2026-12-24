/**
 * A Fonte do pacote no Dropbox: SÓ LEITURA (listar e baixar). A escrita, restrita a /usuario/, é outro
 * módulo (escrita.ts). Os arquivos ficam na raiz da pasta do app
 * (/nucleo/…, /imagens/…); o escopo "app folder" já resolve a raiz.
 *
 * O cliente é pedido a cada download (cliente() renova o token quando precisa),
 * porque a primeira sincronização pode durar mais que a vida de um access token.
 * Cada chamada tem prazo (prazo.ts): uma conexão pendurada vira "sem conexão", não uma tela parada.
 */
import type { Destino, Fonte } from '../pacote/manifesto'
import { cliente } from './auth'
import { PRAZO_ARQUIVO_MS, PRAZO_CURTO_MS } from './prazo'
import { eErroDeRede } from './rede'
import { clienteOuLogin, comTentativas, dormir } from './tentativas'

// A leitura e a escrita partilham erros e repetições (tentativas.ts); quem já importava daqui continua importando.
export { ErroDePacoteAusente, ErroDePermissao, resumoDoErro } from './tentativas'
export { eErroDeRede }

export interface OpcoesDaFonte {
  /** Espera entre tentativas (para os testes). */
  esperar?: (ms: number) => Promise<void>
}

/** Os pedaços da rede (de alguns KB) juntam-se até este tamanho antes de ir para o destino. */
const TAMANHO_DO_PEDACO = 1024 * 1024

async function entregar(corpo: ReadableStream<Uint8Array>, destino: Destino): Promise<void> {
  await destino.recomecar()
  const leitor = corpo.getReader()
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
    await leitor.cancel().catch(() => undefined)
    throw erro
  }
}

/**
 * O SDK junta o corpo do download num Blob. No iPhone, o de um banco de 140 MB não se deixa ler («NotReadableError», 24/12/2026).
 * Este cliente (um por chamada) entrega o corpo ao `destino` à medida que chega; ao SDK fica um Blob vazio, e com ele a leitura
 * dos cabeçalhos e dos erros.
 */
function entregarOCorpo(c: object, destino: Destino): void {
  const comFetch = c as { fetch: typeof fetch }
  const buscar = comFetch.fetch
  comFetch.fetch = async (...args) => {
    const r = await buscar(...args)
    if (!r.ok || !r.body) return r
    const corpo = r.body
    const vazio = async () => {
      await entregar(corpo, destino)
      return new Blob([])
    }
    return { ok: true, status: r.status, headers: r.headers, blob: vazio, arrayBuffer: async () => (await vazio()).arrayBuffer() } as unknown as Response
  }
}

/**
 * A Fonte do Dropbox; null se não há login (ou ele expirou). Se a renovação do token
 * falhar por falta de internet, o erro sobe (é "sem conexão", não "sem login").
 */
export async function fonteDropbox(opcoes: OpcoesDaFonte = {}): Promise<Fonte | null> {
  if (!(await cliente())) return null
  const esperar = opcoes.esperar ?? dormir
  return {
    async listar(prefixo = '') {
      const pasta = prefixo === '' ? '' : `/${prefixo.replace(/^\/+|\/+$/g, '')}`
      const caminhos: string[] = []
      await comTentativas(async () => {
        caminhos.length = 0
        const c = await clienteOuLogin(PRAZO_CURTO_MS)
        let r = await c.filesListFolder({ path: pasta, recursive: true })
        for (;;) {
          for (const e of r.result.entries) if (e['.tag'] === 'file' && e.path_display) caminhos.push(e.path_display.slice(1))
          if (!r.result.has_more) break
          r = await c.filesListFolderContinue({ cursor: r.result.cursor })
        }
      }, esperar)
      return caminhos.sort()
    },
    async identidade(caminho) {
      // Um pedido pequeno (os metadados), no lugar de baixar o arquivo. Sem o arquivo: ErroDePacoteAusente, como no baixar.
      return comTentativas(async () => {
        const c = await clienteOuLogin(PRAZO_CURTO_MS)
        const r = await c.filesGetMetadata({ path: `/${caminho}` })
        const m = r.result as { '.tag'?: string; content_hash?: string; rev?: string }
        return m['.tag'] === 'file' ? (m.content_hash ?? m.rev ?? null) : null
      }, esperar, { caminho })
    },
    async baixar(caminho) {
      return comTentativas(async () => {
        // O manifesto e o fold.json são pequenos: prazo curto. Os demais: o de arquivo.
        const c = await clienteOuLogin(caminho.endsWith('.json') ? PRAZO_CURTO_MS : PRAZO_ARQUIVO_MS)
        const r = await c.filesDownload({ path: `/${caminho}` })
        const blob = (r.result as unknown as { fileBlob: Blob }).fileBlob
        return blob.arrayBuffer()
      }, esperar, { caminho })
    },
    async baixarEmPedacos(caminho, destino) {
      await comTentativas(async () => {
        const c = await clienteOuLogin(PRAZO_ARQUIVO_MS)
        entregarOCorpo(c, destino)
        await c.filesDownload({ path: `/${caminho}` })
      }, esperar, { caminho })
    },
  }
}
