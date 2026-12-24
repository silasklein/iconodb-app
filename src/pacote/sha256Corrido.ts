/**
 * O sha256 de um conteúdo que chega aos pedaços. O `crypto.subtle.digest` do navegador só aceita o conteúdo inteiro, e um
 * banco de 140 MB não cabe inteiro na memória do iPhone (24/12/2026). FIPS 180-4.
 */
const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be,
  0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa,
  0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85,
  0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f,
  0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

export class Sha256Corrido {
  private readonly h = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  private readonly w = new Int32Array(64)
  /** O começo de um bloco de 64 bytes que ainda não se completou. */
  private readonly resto = new Uint8Array(64)
  private noResto = 0
  private total = 0

  juntar(bytes: Uint8Array): void {
    this.total += bytes.length
    let i = 0
    if (this.noResto > 0) {
      const falta = Math.min(64 - this.noResto, bytes.length)
      this.resto.set(bytes.subarray(0, falta), this.noResto)
      this.noResto += falta
      i = falta
      if (this.noResto < 64) return
      this.bloco(this.resto, 0)
      this.noResto = 0
    }
    for (; i + 64 <= bytes.length; i += 64) this.bloco(bytes, i)
    if (i < bytes.length) {
      this.resto.set(bytes.subarray(i))
      this.noResto = bytes.length - i
    }
  }

  /** O resumo em hexadecimal. Depois dele, este objeto não serve mais. */
  fim(): string {
    const bits = this.total * 8
    const cauda = new Uint8Array(this.noResto < 56 ? 64 : 128)
    cauda.set(this.resto.subarray(0, this.noResto))
    cauda[this.noResto] = 0x80
    const v = new DataView(cauda.buffer)
    v.setUint32(cauda.length - 8, Math.floor(bits / 0x100000000))
    v.setUint32(cauda.length - 4, bits >>> 0)
    for (let i = 0; i < cauda.length; i += 64) this.bloco(cauda, i)
    return Array.from(this.h, (x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
  }

  private bloco(b: Uint8Array, p: number): void {
    const { w, h } = this
    for (let t = 0; t < 16; t++, p += 4) w[t] = (b[p]! << 24) | (b[p + 1]! << 16) | (b[p + 2]! << 8) | b[p + 3]!
    for (let t = 16; t < 64; t++) {
      const x = w[t - 15]!
      const y = w[t - 2]!
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) | 0
    }
    let a = h[0]!
    let bb = h[1]!
    let c = h[2]!
    let d = h[3]!
    let e = h[4]!
    let f = h[5]!
    let g = h[6]!
    let hh = h[7]!
    for (let t = 0; t < 64; t++) {
      const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const t1 = (hh + s1 + ((e & f) ^ (~e & g)) + K[t]! + w[t]!) | 0
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const t2 = (s0 + ((a & bb) ^ (a & c) ^ (bb & c))) | 0
      hh = g
      g = f
      f = e
      e = (d + t1) | 0
      d = c
      c = bb
      bb = a
      a = (t1 + t2) | 0
    }
    h[0] = (h[0]! + a) | 0
    h[1] = (h[1]! + bb) | 0
    h[2] = (h[2]! + c) | 0
    h[3] = (h[3]! + d) | 0
    h[4] = (h[4]! + e) | 0
    h[5] = (h[5]! + f) | 0
    h[6] = (h[6]! + g) | 0
    h[7] = (h[7]! + hh) | 0
  }
}
