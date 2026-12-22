/**
 * Gera os ícones do app (PNG) a partir da grade 19 x 11 do logo SKC (src/ui/Logo.tsx),
 * pixel a pixel, sem passar por nenhum rasterizador: cada trecho da grade (as barras e os
 * vãos) vira um número INTEIRO de pixels pretos sobre um quadrado branco, espelhado e com
 * margens iguais dos dois lados (decisão 21: pixel perfeito, sem suavização).
 *
 * O símbolo tem 80% do tamanho que tinha até 22/12/2026 (pedido do usuário: «20% menor»).
 * A escala deixou de ser um inteiro só (8 x 0,8 = 6,4 pixels por quadrado), por isso cada
 * trecho diz os seus pixels: o inteiro mais perto que mantém o desenho simétrico.
 *
 * Uso: `npm run icones` (grava em public/). Os testes (src/pwa/icones.test.ts) leem os PNG
 * gravados e conferem cada pixel.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'

export const LARGURA_DA_GRADE = 19
export const ALTURA_DA_GRADE = 11

export interface Retangulo {
  x: number
  y: number
  w: number
  h: number
}

/** Os retângulos da grade, lidos do componente Logo (a fonte única do desenho). */
export function retangulosDoLogo(fonte: string): Retangulo[] {
  const achados = [...fonte.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" \/>/g)]
  if (achados.length === 0) throw new Error('Nenhum <rect> em Logo.tsx')
  return achados.map((m) => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) }))
}

export interface EspecDeIcone {
  arquivo: string
  /** Lado do quadrado, em pixels. */
  lado: number
  /** Os trechos da largura, da esquerda para a direita. */
  colunas: Trecho[]
  /** Os trechos da altura, de cima para baixo. */
  linhas: Trecho[]
}

/** Um trecho da grade: quantos quadrados ele tem e quantos pixels ocupa. */
export type Trecho = readonly [quadrados: number, pixels: number]

/** A largura do logo: letra (3 + 4), vão, haste, vão, letra (4 + 3). */
const colunas = (ponta: number, resto: number, vao: number, haste: number): Trecho[] => [[3, ponta], [4, resto], [1, vao], [3, haste], [1, vao], [4, resto], [3, ponta]]
/** A altura do logo: três barras e dois vãos. */
const linhas = (barra: number, vao: number, meio: number): Trecho[] => [[3, barra], [1, vao], [3, meio], [1, vao], [3, barra]]

/**
 * - 180 (iPhone; o iOS aplica a própria máscara de cantos) e 192: 122 x 70 (eram 152 x 88);
 * - 512: 364 x 212 (eram 456 x 264);
 * - maskable 512: 274 x 158 (eram 342 x 198), dentro do círculo de segurança (raio de 40% do lado).
 */
export const ICONES: EspecDeIcone[] = [
  { arquivo: 'icon-192.png', lado: 192, colunas: colunas(19, 26, 6, 20), linhas: linhas(19, 6, 20) },
  { arquivo: 'icon-512.png', lado: 512, colunas: colunas(58, 76, 19, 58), linhas: linhas(58, 19, 58) },
  { arquivo: 'icon-512-maskable.png', lado: 512, colunas: colunas(43, 58, 14, 44), linhas: linhas(43, 14, 44) },
  { arquivo: 'apple-touch-icon.png', lado: 180, colunas: colunas(19, 26, 6, 20), linhas: linhas(19, 6, 20) },
]

const pixelsDe = (trechos: Trecho[]) => trechos.reduce((soma, [, pixels]) => soma + pixels, 0)

/** O tamanho do logo dentro do ícone, em pixels. */
export const tamanhoDoLogo = (espec: EspecDeIcone) => ({ largura: pixelsDe(espec.colunas), altura: pixelsDe(espec.linhas) })

/** Margens (esquerda/direita e acima/abaixo): inteiras e iguais dos dois lados. */
export function margens(espec: EspecDeIcone): { x: number; y: number } {
  const { largura, altura } = tamanhoDoLogo(espec)
  const x = (espec.lado - largura) / 2
  const y = (espec.lado - altura) / 2
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) throw new Error(`Margens não inteiras em ${espec.arquivo}`)
  return { x, y }
}

/** De uma linha da grade (0, 3, 7, …) para o pixel onde ela cai, a partir da margem. */
export function posicoes(trechos: Trecho[], margem: number): Map<number, number> {
  const mapa = new Map([[0, margem]])
  let quadrado = 0
  let pixel = margem
  for (const [quadrados, pixels] of trechos) {
    quadrado += quadrados
    pixel += pixels
    mapa.set(quadrado, pixel)
  }
  return mapa
}

/** Pixels em tons de cinza (8 bits): 0 = preto, 255 = branco. */
export function desenhar(espec: EspecDeIcone, retangulos: Retangulo[]): Uint8Array {
  const { x: mx, y: my } = margens(espec)
  const { lado } = espec
  const nasColunas = posicoes(espec.colunas, mx)
  const nasLinhas = posicoes(espec.linhas, my)
  const em = (mapa: Map<number, number>, linhaDaGrade: number) => {
    const pixel = mapa.get(linhaDaGrade)
    if (pixel === undefined) throw new Error(`${espec.arquivo}: o logo tem uma borda em ${linhaDaGrade}, que não é o fim de nenhum trecho`)
    return pixel
  }
  const pixels = new Uint8Array(lado * lado).fill(255)
  for (const r of retangulos) {
    for (let y = em(nasLinhas, r.y); y < em(nasLinhas, r.y + r.h); y++) {
      for (let x = em(nasColunas, r.x); x < em(nasColunas, r.x + r.w); x++) pixels[y * lado + x] = 0
    }
  }
  return pixels
}

function crc32(bytes: Uint8Array): number {
  let c = ~0
  for (const b of bytes) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function bloco(tipo: string, dados: Uint8Array): Buffer {
  const nome = Buffer.from(tipo, 'ascii')
  const corpo = Buffer.concat([nome, dados])
  const saida = Buffer.alloc(8 + dados.length + 4)
  saida.writeUInt32BE(dados.length, 0)
  corpo.copy(saida, 4)
  saida.writeUInt32BE(crc32(corpo), 8 + dados.length)
  return saida
}

/** PNG de tons de cinza, 8 bits, sem entrelaçamento e sem filtro. */
export function codificarPng(lado: number, pixels: Uint8Array): Buffer {
  const cabecalho = Buffer.alloc(13)
  cabecalho.writeUInt32BE(lado, 0)
  cabecalho.writeUInt32BE(lado, 4)
  cabecalho[8] = 8 // profundidade
  cabecalho[9] = 0 // tons de cinza
  const linhas = Buffer.alloc(lado * (lado + 1))
  for (let y = 0; y < lado; y++) {
    linhas[y * (lado + 1)] = 0 // filtro "nenhum"
    Buffer.from(pixels.buffer, pixels.byteOffset + y * lado, lado).copy(linhas, y * (lado + 1) + 1)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('IDAT', deflateSync(linhas, { level: 9 })),
    bloco('IEND', new Uint8Array()),
  ])
}

export function gerar(pastaDeSaida: string, raizDoProjeto: string): string[] {
  const retangulos = retangulosDoLogo(readFileSync(join(raizDoProjeto, 'src/ui/Logo.tsx'), 'utf8'))
  mkdirSync(pastaDeSaida, { recursive: true })
  return ICONES.map((espec) => {
    const caminho = join(pastaDeSaida, espec.arquivo)
    writeFileSync(caminho, codificarPng(espec.lado, desenhar(espec, retangulos)))
    return caminho
  })
}

// Executado direto (`node scripts/gerar-icones.ts`): grava em public/.
if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const raiz = join(import.meta.dirname, '..')
  for (const c of gerar(join(raiz, 'public'), raiz)) console.log(c)
}
