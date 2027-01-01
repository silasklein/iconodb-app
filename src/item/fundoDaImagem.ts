/**
 * O fundo da imagem (pedido do usuário, 28/12/2026): quando a figura tem fundo branco, o espaço da imagem fica todo branco, sem o recorte no
 * preto. A cor vem da própria imagem, pela borda dela (um «branco» de papel, #faf9f5, continua sem emenda). O desenho de traço invertido não
 * passa por aqui: fica branco no preto.
 */
const LADO = 64
const CLARO = 236
const PARTE = 0.7

type Cor = [number, number, number]
const ehClaro = (r: number, g: number, b: number, a: number): boolean => a > 250 && Math.min(r, g, b) >= CLARO && Math.max(r, g, b) - Math.min(r, g, b) <= 14
const corDoMeio = (claros: readonly Cor[]): string => {
  const meio = (k: 0 | 1 | 2) => claros.map((c) => c[k]).sort((p, q) => p - q)[claros.length >> 1]!
  return `rgb(${meio(0)}, ${meio(1)}, ${meio(2)})`
}

/** Os pontos claros da borda (RGBA, `lado` × `lado`) e a parte dela que eles são. */
function daBorda(dados: ArrayLike<number>, lado: number): { claros: Cor[]; parte: number } {
  const claros: Cor[] = []
  let borda = 0
  for (let y = 0; y < lado; y++)
    for (let x = 0; x < lado; x++) {
      if (x > 0 && y > 0 && x < lado - 1 && y < lado - 1) continue
      borda++
      const i = (y * lado + x) * 4
      const [r, g, b, a] = [dados[i]!, dados[i + 1]!, dados[i + 2]!, dados[i + 3]!]
      if (ehClaro(r, g, b, a)) claros.push([r, g, b])
    }
  return { claros, parte: claros.length / borda }
}

/** A cor do fundo claro, pelos pontos da borda (RGBA, `lado` × `lado`), ou null: a borda não é quase toda branca. */
export function corDoFundo(dados: ArrayLike<number>, lado: number): string | null {
  const { claros, parte } = daBorda(dados, lado)
  return parte < PARTE ? null : corDoMeio(claros)
}

/**
 * A figura de fundo branco que encosta na borda (pedido do usuário, 1/1/2027: o contorno de Tel Eton 10 corre pela borda do recorte; as quatro vistas de um
 * amuleto a tocam): `dados`, pontos da imagem inteira sem suavizar; `borda`, a parte clara da borda. É branco o desenho de traço (quase só branco e preto) e a
 * imagem em que metade da borda é branca. Visto em 5.000 imagens do app; a peça clara num fundo preto fica no preto.
 */
export function corDoDesenho(dados: ArrayLike<number>, borda: number): string | null {
  const claros: Cor[] = []
  const n = dados.length / 4
  let escuros = 0
  for (let i = 0; i < dados.length; i += 4) {
    const [r, g, b, a] = [dados[i]!, dados[i + 1]!, dados[i + 2]!, dados[i + 3]!]
    if (ehClaro(r, g, b, a)) claros.push([r, g, b])
    else if (Math.max(r, g, b) < 100) escuros++
  }
  const claro = claros.length / n
  return (claro >= 0.45 && 1 - claro - escuros / n <= 0.3) || (borda >= 0.5 && claro >= 0.25) ? corDoMeio(claros) : null
}

/** O mesmo, da imagem já carregada; null também quando o navegador não deixa ler os pontos. */
export function fundoClaro(img: HTMLImageElement): string | null {
  try {
    const tela = document.createElement('canvas')
    tela.width = tela.height = LADO
    const c = tela.getContext('2d', { willReadFrequently: true })
    if (!c) return null
    c.drawImage(img, 0, 0, LADO, LADO)
    const borda = c.getImageData(0, 0, LADO, LADO).data
    const cor = corDoFundo(borda, LADO)
    if (cor) return cor
    tela.width = tela.height = LADO * 2                                  // sem suavizar: o traço fino continua preto, e não cinza
    c.imageSmoothingEnabled = false
    c.drawImage(img, 0, 0, LADO * 2, LADO * 2)
    return corDoDesenho(c.getImageData(0, 0, LADO * 2, LADO * 2).data, daBorda(borda, LADO).parte)
  } catch {
    return null
  }
}
