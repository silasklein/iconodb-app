import { createHash, randomBytes } from 'node:crypto'
import { Sha256Corrido } from './sha256Corrido'

const certo = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

describe('o sha256 aos pedaços', () => {
  it('o vazio e o «abc» da norma', () => {
    expect(new Sha256Corrido().fim()).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    const s = new Sha256Corrido()
    s.juntar(new TextEncoder().encode('abc'))
    expect(s.fim()).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('todo tamanho em volta dos blocos de 64 bytes, inteiro e em pedaços de qualquer tamanho', () => {
    for (let n = 0; n <= 260; n++) {
      const b = new Uint8Array(randomBytes(n))
      const inteiro = new Sha256Corrido()
      inteiro.juntar(b)
      expect(inteiro.fim()).toBe(certo(b))
      const aosPedacos = new Sha256Corrido()
      for (let i = 0; i < n; ) {
        const passo = 1 + ((i * 7 + n) % 71)
        aosPedacos.juntar(b.subarray(i, i + passo))
        i += passo
      }
      expect(aosPedacos.fim()).toBe(certo(b))
    }
  })

  it('um conteúdo de alguns MB, em pedaços desiguais', () => {
    const b = new Uint8Array(randomBytes(3_000_017))
    const s = new Sha256Corrido()
    for (let i = 0; i < b.length; i += 65_521) s.juntar(b.subarray(i, i + 65_521))
    expect(s.fim()).toBe(certo(b))
  })
})
