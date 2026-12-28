/**
 * O fundo da imagem (pedido do usuário, 28/12/2026): quando a figura tem fundo branco, o espaço da imagem fica todo branco, sem o recorte no
 * preto. A cor vem da própria imagem, pela borda dela (um «branco» de papel, #faf9f5, continua sem emenda). O desenho de traço invertido não
 * passa por aqui: fica branco no preto.
 */
const LADO = 64
const CLARO = 236
const PARTE = 0.7

/** A cor do fundo claro, pelos pontos da borda (RGBA, `lado` × `lado`), ou null: a borda não é quase toda branca. */
export function corDoFundo(dados: ArrayLike<number>, lado: number): string | null {
  const claros: [number, number, number][] = []
  let borda = 0
  for (let y = 0; y < lado; y++)
    for (let x = 0; x < lado; x++) {
      if (x > 0 && y > 0 && x < lado - 1 && y < lado - 1) continue
      borda++
      const i = (y * lado + x) * 4
      const [r, g, b, a] = [dados[i]!, dados[i + 1]!, dados[i + 2]!, dados[i + 3]!]
      if (a > 250 && Math.min(r, g, b) >= CLARO && Math.max(r, g, b) - Math.min(r, g, b) <= 14) claros.push([r, g, b])
    }
  if (claros.length < borda * PARTE) return null
  const meio = (k: 0 | 1 | 2) => claros.map((c) => c[k]).sort((p, q) => p - q)[claros.length >> 1]!
  return `rgb(${meio(0)}, ${meio(1)}, ${meio(2)})`
}

/** O mesmo, da imagem já carregada; null também quando o navegador não deixa ler os pontos. */
export function fundoClaro(img: HTMLImageElement): string | null {
  try {
    const tela = document.createElement('canvas')
    tela.width = tela.height = LADO
    const c = tela.getContext('2d', { willReadFrequently: true })
    if (!c) return null
    c.drawImage(img, 0, 0, LADO, LADO)
    return corDoFundo(c.getImageData(0, 0, LADO, LADO).data, LADO)
  } catch {
    return null
  }
}
