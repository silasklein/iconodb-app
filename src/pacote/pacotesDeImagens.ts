/**
 * As imagens do pacote em poucos arquivos grandes (24/12/2026). Antes, cada miniatura era uma entrada do Cache Storage: 37.914, em dois
 * arquivos cada uma. No iPhone (WebKit), usar QUALQUER cache do site, também o pequeno com os arquivos do próprio app, começa por ler
 * todas as entradas de todos: 36 segundos de tela branca a cada abertura. Medido no WebKit do Linux, com as mesmas quantidades: 2.788 ms
 * com as imagens no cache; 27 ms sem elas; 30 ms com elas nestes arquivos.
 *
 * Um arquivo (`<nome>.img`) nunca muda depois de gravado: «IMG1», o tamanho do índice, o índice em JSON ([caminho, tamanho]…, na ordem) e
 * os bytes, um atrás do outro. O nome começa pela hora: do mesmo caminho em dois arquivos, vale o do nome maior. `indice.json` junta os
 * índices de todos, para a abertura ler um só; se falta ou está velho, os índices dos arquivos o refazem.
 */
import { armazemOpfs, type Armazem } from './armazem'
import { tipoDaImagem, type CacheImagens } from './guardaDeImagens'

export const PASTA_DOS_PACOTES = 'imagens'
/** Um arquivo se fecha quando chega a isto. */
export const TAMANHO_DO_PACOTE = 4 * 1024 * 1024
/** O que não encheu um arquivo (uma imagem de tela que se abriu) é gravado depois deste tempo parado: curto, porque o app pode fechar. */
const ESPERA_PARA_GRAVAR_MS = 400
/** Os pequenos (uma imagem de tela aberta por vez) juntam-se quando passam deste número. */
const PEQUENOS_DEMAIS = 24
const MUITOS_SOLTOS = 12
const MARCA = 0x31474d49 // «IMG1», do menor para o maior
const INDICE = 'indice.json'
const TRAVA = 'iconodb-imagens-em-pacotes'

type Lugar = { pacote: string; em: number; bytes: number }
interface IndiceGuardado {
  v: 1
  pacotes: string[]
  /** caminho → [número do pacote, onde começa, tamanho] */
  itens: Record<string, [number, number, number]>
}

export interface PacotesDeImagens extends CacheImagens {
  /** Grava o que ainda está na memória. */
  esvaziar(): Promise<void>
  /** Guarda só se ainda não há nenhuma: a que veio do cache de antes nunca passa por cima de uma mais nova. */
  guardarSeFalta(caminho: string, bytes: Uint8Array): Promise<void>
  /** Junta os arquivos pequenos, larga os que são quase só imagens que já não valem, e grava o índice. */
  consolidar(): Promise<void>
  /** O mesmo, só se já houver muitos arquivos soltos (as imagens de tela abertas uma a uma). Para quando o app está parado. */
  consolidarSePreciso(): Promise<void>
}

function montar(imagens: readonly (readonly [string, Uint8Array])[]): { bytes: Uint8Array; inicio: number } {
  const indice = new TextEncoder().encode(JSON.stringify(imagens.map(([c, b]) => [c, b.length])))
  const inicio = 8 + indice.length
  const bytes = new Uint8Array(inicio + imagens.reduce((s, [, b]) => s + b.length, 0))
  const cabeca = new DataView(bytes.buffer)
  cabeca.setUint32(0, MARCA, true)
  cabeca.setUint32(4, indice.length, true)
  bytes.set(indice, 8)
  let em = inicio
  for (const [, b] of imagens) {
    bytes.set(b, em)
    em += b.length
  }
  return { bytes, inicio }
}

/** O índice de dentro de um arquivo; null se ele ficou pela metade (o app fechado no meio da gravação). */
async function lerIndiceDoPacote(arquivo: Blob): Promise<[string, number, number][] | null> {
  if (arquivo.size < 8) return null
  const cabeca = new DataView(await arquivo.slice(0, 8).arrayBuffer())
  if (cabeca.getUint32(0, true) !== MARCA) return null
  const fim = 8 + cabeca.getUint32(4, true)
  if (fim > arquivo.size) return null
  let lista: [string, number][]
  try {
    lista = JSON.parse(new TextDecoder().decode(await arquivo.slice(8, fim).arrayBuffer())) as [string, number][]
  } catch {
    return null
  }
  let em = fim
  const saida = lista.map(([caminho, bytes]): [string, number, number] => {
    const lugar = em
    em += bytes
    return [caminho, lugar, bytes]
  })
  return em === arquivo.size ? saida : null
}

export function pacotesDeImagens(armazem: Armazem, opcoes: { tamanho?: number; espera?: number } = {}): PacotesDeImagens {
  const tamanho = opcoes.tamanho ?? TAMANHO_DO_PACOTE
  const espera = opcoes.espera ?? ESPERA_PARA_GRAVAR_MS
  const lugares = new Map<string, Lugar>()
  const conhecidos = new Set<string>()
  /** Quantos arquivos o `indice.json` ainda não conhece: na abertura, o índice de cada um lê-se à parte. */
  let foraDoIndice = 0
  const abertos = new Map<string, Promise<Blob | null>>()
  /** Na memória, à espera de um arquivo. */
  let juntando = new Map<string, Uint8Array>()
  let gravando = new Map<string, Uint8Array>()
  let bytesJuntos = 0
  let relogio: ReturnType<typeof setTimeout> | undefined
  let fila: Promise<unknown> = Promise.resolve()
  let ultimoNome = ''
  let ultimaListagem = 0

  const naFila = <T>(fazer: () => Promise<T>): Promise<T> => {
    const r = fila.then(fazer)
    fila = r.catch(() => undefined)
    return r
  }
  const abrir = (pacote: string): Promise<Blob | null> => {
    let a = abertos.get(pacote)
    if (!a) {
      a = armazem.arquivo!(pacote)
      abertos.set(pacote, a)
      a.catch(() => abertos.delete(pacote))
    }
    return a
  }
  const novoNome = () => {
    let nome = `${Date.now().toString(36).padStart(9, '0')}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}.img`
    // no mesmo milésimo, ou com o relógio atrasado: sempre depois do último
    if (nome <= ultimoNome) nome = `${ultimoNome.slice(0, -4)}a.img`
    ultimoNome = nome
    return nome
  }
  const anotar = (pacote: string, itens: readonly [string, number, number][]) => {
    conhecidos.add(pacote)
    foraDoIndice++
    if (pacote > ultimoNome) ultimoNome = pacote
    for (const [caminho, em, bytes] of itens) {
      const antes = lugares.get(caminho)
      if (!antes || antes.pacote <= pacote) lugares.set(caminho, { pacote, em, bytes })
    }
  }

  /** Os arquivos que apareceram (outra janela, ou depois do último índice) entram; os que sumiram saem. */
  async function conferirArquivos(): Promise<void> {
    ultimaListagem = Date.now()
    const nomes = new Set((await armazem.listar('')).filter((n) => n.endsWith('.img')))
    for (const n of [...conhecidos]) {
      if (nomes.has(n)) continue
      conhecidos.delete(n)
      abertos.delete(n)
      for (const [c, l] of lugares) if (l.pacote === n) lugares.delete(c)
    }
    for (const n of [...nomes].filter((x) => !conhecidos.has(x)).sort()) {
      const arquivo = await abrir(n)
      const itens = arquivo && (await lerIndiceDoPacote(arquivo))
      if (itens) anotar(n, itens)
      else {
        // ficou pela metade: o que ele levaria não foi registrado como pronto
        abertos.delete(n)
        if (Date.now() - parseInt(n.slice(0, 9), 36) > 60_000) await armazem.remover(n).catch(() => undefined)
      }
    }
  }

  let carregado: Promise<void> | null = null
  const carregar = () =>
    (carregado ??= (async () => {
      try {
        const bytes = await armazem.ler(INDICE)
        const g = bytes && (JSON.parse(new TextDecoder().decode(bytes)) as IndiceGuardado)
        if (g && g.v === 1) {
          for (const p of g.pacotes) conhecidos.add(p)
          for (const [caminho, [p, em, n]] of Object.entries(g.itens)) {
            const pacote = g.pacotes[p]!
            lugares.set(caminho, { pacote, em, bytes: n })
          }
          for (const p of g.pacotes) if (p > ultimoNome) ultimoNome = p
        }
      } catch {
        // índice estragado: os arquivos o refazem
        conhecidos.clear()
        lugares.clear()
      }
      await conferirArquivos()
    })().catch((erro: unknown) => {
      carregado = null
      throw erro
    }))

  async function gravarIndice(): Promise<void> {
    const pacotes = [...conhecidos].sort()
    const numero = new Map(pacotes.map((p, i) => [p, i]))
    const itens: IndiceGuardado['itens'] = {}
    for (const [c, l] of lugares) itens[c] = [numero.get(l.pacote)!, l.em, l.bytes]
    await armazem.gravar(INDICE, new TextEncoder().encode(JSON.stringify({ v: 1, pacotes, itens } satisfies IndiceGuardado)))
    foraDoIndice = 0
  }

  async function gravarPacote(imagens: [string, Uint8Array][]): Promise<void> {
    const nome = novoNome()
    const { bytes, inicio } = montar(imagens)
    try {
      await armazem.gravar(nome, bytes)
    } catch (erro) {
      await armazem.remover(nome).catch(() => undefined)
      throw erro
    }
    let em = inicio
    anotar(
      nome,
      imagens.map(([c, b]): [string, number, number] => {
        const lugar = em
        em += b.length
        return [c, lugar, b.length]
      }),
    )
  }

  function esvaziar(): Promise<void> {
    clearTimeout(relogio)
    return naFila(async () => {
      if (juntando.size === 0) return
      gravando = juntando
      juntando = new Map()
      bytesJuntos = 0
      try {
        await carregar()
        await gravarPacote([...gravando])
      } catch (erro) {
        // volta para a memória: a próxima gravação tenta de novo
        for (const [c, b] of gravando) if (!juntando.has(c)) (juntando.set(c, b), (bytesJuntos += b.length))
        throw erro
      } finally {
        gravando = new Map()
      }
    })
  }

  async function ler(caminho: string): Promise<Blob | null> {
    const naMemoria = juntando.get(caminho) ?? gravando.get(caminho)
    const tipo = tipoDaImagem(caminho)
    if (naMemoria) return new Blob([naMemoria.slice() as BlobPart], { type: tipo })
    const l = lugares.get(caminho)
    if (!l) return null
    const arquivo = await abrir(l.pacote)
    if (!arquivo) return null
    // os bytes, não a fatia do arquivo: o endereço da imagem não depende de o arquivo continuar lá
    const bytes = await arquivo.slice(l.em, l.em + l.bytes).arrayBuffer()
    return bytes.byteLength === l.bytes ? new Blob([bytes], { type: tipo }) : null
  }

  const consta = (caminho: string) => lugares.has(caminho) || juntando.has(caminho) || gravando.has(caminho)

  const guarda: PacotesDeImagens = {
    async tem(caminho) {
      await carregar()
      return consta(caminho)
    },
    async guardarSeFalta(caminho, bytes) {
      await carregar()
      if (!consta(caminho)) await guarda.guardar(caminho, bytes, '')
    },
    async obter(caminho) {
      await carregar()
      const achada = await ler(caminho).catch(() => null)
      if (achada) return achada
      // outra janela pode ter gravado ou juntado os arquivos; a que não consta em lado nenhum não se procura a toda hora
      if (!lugares.has(caminho) && Date.now() - ultimaListagem < 5000) return null
      abertos.clear()
      await conferirArquivos().catch(() => undefined)
      return ler(caminho).catch(() => null)
    },
    async guardar(caminho, bytes) {
      const antes = juntando.get(caminho)
      juntando.set(caminho, bytes.slice())
      bytesJuntos += bytes.length - (antes?.length ?? 0)
      if (bytesJuntos >= tamanho) return esvaziar()
      clearTimeout(relogio)
      relogio = setTimeout(() => void esvaziar().catch(() => undefined), espera)
    },
    async remover(caminho) {
      await carregar()
      const naMemoria = juntando.get(caminho)
      if (naMemoria) {
        bytesJuntos -= naMemoria.length
        juntando.delete(caminho)
      }
      lugares.delete(caminho)
    },
    esvaziar,
    async consolidar() {
      await esvaziar()
      const fazer = () =>
        naFila(async () => {
          await carregar()
          await conferirArquivos()
          const vivos = new Map<string, [string, Lugar][]>()
          for (const [c, l] of lugares) {
            const lista = vivos.get(l.pacote)
            if (lista) lista.push([c, l])
            else vivos.set(l.pacote, [[c, l]])
          }
          const pesoVivo = (p: string) => (vivos.get(p) ?? []).reduce((s, [, l]) => s + l.bytes, 0)
          const pequenos = [...conhecidos].filter((p) => pesoVivo(p) < tamanho / 4)
          const refazer = new Set(pequenos.length > PEQUENOS_DEMAIS ? pequenos : [])
          for (const p of conhecidos) {
            const arquivo = await abrir(p)
            if (arquivo && pesoVivo(p) < arquivo.size / 2) refazer.add(p)
          }
          let lote: [string, Uint8Array][] = []
          let peso = 0
          const fechar = async () => {
            if (lote.length === 0) return
            await gravarPacote(lote)
            lote = []
            peso = 0
          }
          for (const p of refazer) {
            const arquivo = await abrir(p)
            for (const [c, l] of vivos.get(p) ?? []) {
              lote.push([c, new Uint8Array(await arquivo!.slice(l.em, l.em + l.bytes).arrayBuffer())])
              peso += l.bytes
              if (peso >= tamanho) await fechar()
            }
          }
          await fechar()
          for (const p of refazer) conhecidos.delete(p)
          await gravarIndice()
          for (const p of refazer) {
            abertos.delete(p)
            await armazem.remover(p).catch(() => undefined)
          }
        })
      const travas = typeof navigator === 'undefined' ? undefined : navigator.locks
      if (typeof travas?.request !== 'function') return fazer()
      await travas.request(TRAVA, fazer)
    },
    async consolidarSePreciso() {
      await carregar()
      if (foraDoIndice > MUITOS_SOLTOS) await guarda.consolidar()
    },
  }
  return guarda
}

let padrao: PacotesDeImagens | null = null
export function pacotesPadrao(): PacotesDeImagens {
  if (!padrao) {
    const novo = pacotesDeImagens(armazemOpfs({ pasta: PASTA_DOS_PACOTES }))
    padrao = novo
    // ao sair do app, o que ainda está na memória vai para o aparelho
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void novo.esvaziar().catch(() => undefined)
    })
  }
  return padrao
}
