import { armazemMemoria, type Armazem } from './armazem'
import { chaveNoCache, NOME_DO_CACHE } from './guardaDeImagens'
import { esquecerOAntigo, imagensDoAparelho, mudarAsImagens } from './mudarImagens'
import { pacotesDeImagens } from './pacotesDeImagens'

const MUDOU = 'iconodb:imagens-em-pacotes'
const img = (n: number) => new Uint8Array(100).fill(n % 251)
const caminho = (n: number) => `imagens/TESTE/Peça ${n}/thumb-1.webp`
const bytesDe = async (b: Blob | null) => (b ? new Uint8Array(await b.arrayBuffer()) : null)

/** Um Cache Storage na memória, com o que o app usa dele. */
function cachesDeTeste() {
  const todos = new Map<string, Map<string, { corpo: Uint8Array; tipo: string }>>()
  const abertos: string[] = []
  const api = {
    has: async (n: string) => todos.has(n),
    keys: async () => [...todos.keys()],
    delete: async (n: string) => todos.delete(n),
    open: async (n: string) => {
      abertos.push(n)
      const m = todos.get(n) ?? new Map<string, { corpo: Uint8Array; tipo: string }>()
      todos.set(n, m)
      return {
        match: async (r: Request) => {
          const e = m.get(r.url)
          return e && { arrayBuffer: async () => e.corpo.slice().buffer, blob: async () => new Blob([e.corpo.slice()], { type: e.tipo }) }
        },
        delete: async (r: Request) => m.delete(r.url),
        keys: async () => [...m.keys()].map((url) => ({ url })),
      }
    },
  }
  return { api, todos, abertos }
}

let armazem: Armazem
let falsos: ReturnType<typeof cachesDeTeste>
beforeEach(() => {
  armazem = armazemMemoria()
  falsos = cachesDeTeste()
  vi.stubGlobal('caches', falsos.api)
  localStorage.clear()
  esquecerOAntigo()
})
afterEach(() => vi.unstubAllGlobals())

const pacotes = () => pacotesDeImagens(armazem, { tamanho: 20_000, espera: 5 })
async function encher(n: number) {
  await falsos.api.open(NOME_DO_CACHE)
  const m = falsos.todos.get(NOME_DO_CACHE)!
  for (let i = 1; i <= n; i++) m.set(chaveNoCache(caminho(i)).url, { corpo: img(i), tipo: 'image/webp' })
}

describe('a mudança das imagens para os arquivos grandes', () => {
  it('leva todas, tira o cache de antes e nunca mais o abre', async () => {
    await encher(450)
    const p = pacotes()
    await mudarAsImagens(p)
    expect(falsos.todos.has(NOME_DO_CACHE)).toBe(false)
    expect(localStorage.getItem(MUDOU)).toBe('1')
    esquecerOAntigo()
    falsos.abertos.length = 0
    const outra = imagensDoAparelho(pacotes())
    for (const i of [1, 200, 201, 450]) {
      expect(await outra.tem(caminho(i))).toBe(true)
      expect(await bytesDe(await outra.obter(caminho(i)))).toEqual(img(i))
    }
    expect(await outra.obter(caminho(451))).toBeNull()
    expect(falsos.abertos).toEqual([])
    expect((await armazem.listar('')).length).toBeLessThan(6)
  })

  it('antes e durante a mudança, cada imagem se vê de onde estiver', async () => {
    await encher(3)
    const i = imagensDoAparelho(pacotes())
    expect(await i.tem(caminho(2))).toBe(true)
    expect(await i.tem(caminho(4))).toBe(false)
    expect(await bytesDe(await i.obter(caminho(2)))).toEqual(img(2))
    await i.remover(caminho(2))
    expect(await i.tem(caminho(2))).toBe(false)
    expect(await i.obter(caminho(2))).toBeNull()
  })

  it('interrompida, continua na abertura seguinte sem perder nenhuma', async () => {
    await encher(450)
    const gravar = armazem.gravar
    let vezes = 0
    armazem.gravar = async (c, b) => {
      if (++vezes > 2) throw new DOMException('cheio', 'QuotaExceededError')
      return gravar(c, b)
    }
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await mudarAsImagens(pacotes())
    expect(aviso).toHaveBeenCalled()
    aviso.mockRestore()
    expect(localStorage.getItem(MUDOU)).toBeNull()
    const sobraram = falsos.todos.get(NOME_DO_CACHE)!.size
    expect(sobraram).toBeGreaterThan(0)
    armazem.gravar = gravar
    esquecerOAntigo()
    const p = pacotes()
    await mudarAsImagens(p)
    expect(falsos.todos.has(NOME_DO_CACHE)).toBe(false)
    const depois = pacotes()
    for (let i = 1; i <= 450; i++) expect(await depois.tem(caminho(i)), caminho(i)).toBe(true)
  })

  it('a que já veio mais nova do Dropbox não é trocada pela de antes', async () => {
    await encher(2)
    const p = pacotes()
    await p.guardar(caminho(1), img(77), '')
    await mudarAsImagens(p)
    expect(await bytesDe(await p.obter(caminho(1)))).toEqual(img(77))
    expect(await bytesDe(await p.obter(caminho(2)))).toEqual(img(2))
  })

  it('num aparelho novo, o cache de antes nem chega a existir', async () => {
    const i = imagensDoAparelho(pacotes())
    await i.guardar(caminho(1), img(1), '')
    expect(await i.obter(caminho(9))).toBeNull()
    await mudarAsImagens(pacotes())
    expect(falsos.todos.size).toBe(0)
    expect(falsos.abertos).toEqual([])
  })
})
