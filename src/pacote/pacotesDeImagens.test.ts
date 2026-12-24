import { armazemMemoria, type Armazem } from './armazem'
import { pacotesDeImagens } from './pacotesDeImagens'

const img = (n: number, tamanho = 100) => new Uint8Array(tamanho).fill(n)
const bytesDe = async (b: Blob | null) => (b ? new Uint8Array(await b.arrayBuffer()) : null)
const caminho = (n: number) => `imagens/TESTE/TESTE-${String(n).padStart(4, '0')}/thumb-1.webp`
const arquivos = async (a: Armazem) => (await a.listar('')).filter((n) => n.endsWith('.img'))

let armazem: Armazem
beforeEach(() => {
  armazem = armazemMemoria()
})
const abrir = (tamanho = 1000) => pacotesDeImagens(armazem, { tamanho, espera: 5 })

describe('as imagens do pacote em poucos arquivos grandes', () => {
  it('muitas imagens cabem em poucos arquivos, e cada uma volta inteira, também noutra abertura', async () => {
    const p = abrir()
    for (let n = 1; n <= 60; n++) await p.guardar(caminho(n), img(n), 'image/webp')
    await p.esvaziar()
    expect((await arquivos(armazem)).length).toBe(6)
    for (const q of [p, abrir()]) {
      for (const n of [1, 10, 11, 37, 60]) {
        expect(await q.tem(caminho(n))).toBe(true)
        const b = await q.obter(caminho(n))
        expect(b!.type).toBe('image/webp')
        expect(await bytesDe(b)).toEqual(img(n))
      }
      expect(await q.tem(caminho(61))).toBe(false)
      expect(await q.obter(caminho(61))).toBeNull()
    }
  })

  it('a que ainda não foi gravada já se vê; e grava-se sozinha pouco depois', async () => {
    const p = abrir()
    await p.guardar(caminho(1), img(1), '')
    expect(await arquivos(armazem)).toEqual([])
    expect(await bytesDe(await p.obter(caminho(1)))).toEqual(img(1))
    await vi.waitFor(async () => expect(await arquivos(armazem)).toHaveLength(1))
    expect(await bytesDe(await abrir().obter(caminho(1)))).toEqual(img(1))
  })

  it('a imagem que mudou vale na versão nova, também depois de arrumar os arquivos', async () => {
    const p = abrir()
    await p.guardar(caminho(1), img(1), '')
    await p.esvaziar()
    await p.guardar(caminho(1), img(9, 50), '')
    await p.esvaziar()
    expect(await bytesDe(await p.obter(caminho(1)))).toEqual(img(9, 50))
    expect(await bytesDe(await abrir().obter(caminho(1)))).toEqual(img(9, 50))
    await p.consolidar()
    expect(await arquivos(armazem)).toHaveLength(1) // o primeiro só tinha a que já não vale
    expect(await bytesDe(await p.obter(caminho(1)))).toEqual(img(9, 50))
    expect(await bytesDe(await abrir().obter(caminho(1)))).toEqual(img(9, 50))
  })

  it('arrumar junta os pequenos, e a que se tirou não volta', async () => {
    const p = abrir()
    for (let n = 1; n <= 30; n++) {
      await p.guardar(caminho(n), img(n), '')
      await p.esvaziar()
    }
    expect(await arquivos(armazem)).toHaveLength(30)
    await p.remover(caminho(7))
    await p.consolidar()
    expect(await arquivos(armazem)).toHaveLength(3)
    for (const q of [p, abrir()]) {
      expect(await q.tem(caminho(7))).toBe(false)
      for (const n of [1, 6, 8, 30]) expect(await bytesDe(await q.obter(caminho(n)))).toEqual(img(n))
    }
  })

  it('só arruma sozinho quando há muitos arquivos fora do índice', async () => {
    const p = abrir()
    for (let n = 1; n <= 26; n++) {
      await p.guardar(caminho(n), img(n), '')
      await p.esvaziar()
    }
    const outra = abrir()
    await outra.consolidarSePreciso()
    expect((await arquivos(armazem)).length).toBeLessThan(5)
    const antes = await arquivos(armazem)
    const terceira = abrir()
    await terceira.guardar(caminho(99), img(99), '')
    await terceira.esvaziar()
    await terceira.consolidarSePreciso()
    expect(await arquivos(armazem)).toHaveLength(antes.length + 1)
  })

  it('outra janela que arrumou os arquivos não deixa esta sem imagens', async () => {
    const a = abrir()
    for (let n = 1; n <= 30; n++) {
      await a.guardar(caminho(n), img(n), '')
      await a.esvaziar()
    }
    const b = abrir()
    expect(await b.tem(caminho(3))).toBe(true)
    await a.consolidar()
    expect(await bytesDe(await b.obter(caminho(3)))).toEqual(img(3))
  })

  it('sem o índice, ou com ele estragado, os arquivos o refazem', async () => {
    const p = abrir()
    for (let n = 1; n <= 25; n++) await p.guardar(caminho(n), img(n), '')
    await p.consolidar()
    await armazem.gravar('indice.json', new TextEncoder().encode('{"v":1,'))
    expect(await bytesDe(await abrir().obter(caminho(12)))).toEqual(img(12))
    await armazem.remover('indice.json')
    expect(await bytesDe(await abrir().obter(caminho(25)))).toEqual(img(25))
  })

  it('um arquivo que ficou pela metade não vale, e os outros continuam', async () => {
    const p = abrir()
    await p.guardar(caminho(1), img(1), '')
    await p.esvaziar()
    const [nome] = await arquivos(armazem)
    const inteiro = (await armazem.ler(nome!))!
    await armazem.gravar('000000001-aaaa.img', inteiro.slice(0, inteiro.length - 10))
    const q = abrir()
    expect(await bytesDe(await q.obter(caminho(1)))).toEqual(img(1))
    expect(await arquivos(armazem)).toEqual([nome])
  })

  it('sem espaço, a gravação falha e diz; depois, a mesma imagem ainda se grava', async () => {
    const p = abrir()
    const gravar = armazem.gravar
    armazem.gravar = async () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
    await p.guardar(caminho(1), img(1), '')
    await expect(p.esvaziar()).rejects.toThrow('cheio')
    expect(await bytesDe(await p.obter(caminho(1)))).toEqual(img(1))
    armazem.gravar = gravar
    await p.esvaziar()
    expect(await bytesDe(await abrir().obter(caminho(1)))).toEqual(img(1))
  })

  it('guardarSeFalta não passa por cima da que já está', async () => {
    const p = abrir()
    await p.guardar(caminho(1), img(2), '')
    await p.guardarSeFalta(caminho(1), img(1))
    await p.guardarSeFalta(caminho(3), img(3))
    expect(await bytesDe(await p.obter(caminho(1)))).toEqual(img(2))
    expect(await bytesDe(await p.obter(caminho(3)))).toEqual(img(3))
  })
})
