import { corDoDesenho, corDoFundo } from './fundoDaImagem'

const LADO = 8
/** Uma imagem de 8 × 8 com a cor de cada ponto. */
const imagem = (cor: (x: number, y: number) => [number, number, number]) => {
  const d: number[] = []
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) d.push(...cor(x, y), 255)
  return d
}

describe('corDoFundo', () => {
  it('a figura de fundo branco: a cor da borda, também quando o papel não é branco puro', () => {
    expect(corDoFundo(imagem(() => [255, 255, 255]), LADO)).toBe('rgb(255, 255, 255)')
    expect(corDoFundo(imagem((x, y) => (x > 2 && x < 5 && y > 2 && y < 5 ? [40, 90, 160] : [250, 249, 245])), LADO)).toBe('rgb(250, 249, 245)')
  })
  it('a peça pode encostar na borda; a foto de fundo cinza ou preto fica no preto', () => {
    expect(corDoFundo(imagem((x, y) => (y === 7 && x < 6 ? [40, 90, 160] : [254, 254, 254])), LADO)).toBe('rgb(254, 254, 254)')
    expect(corDoFundo(imagem(() => [120, 120, 120]), LADO)).toBeNull()
    expect(corDoFundo(imagem((x) => (x < 4 ? [255, 255, 255] : [0, 0, 0])), LADO)).toBeNull()
  })
  it('o amarelado de uma foto não é fundo branco', () => {
    expect(corDoFundo(imagem(() => [255, 250, 236]), LADO)).toBeNull()
  })
})

describe('corDoDesenho: a figura que encosta na borda (Tel Eton 10, 1/1/2027)', () => {
  it('o desenho de traço cujo contorno corre pela borda da imagem tem fundo branco', () => {
    const contorno = imagem((x, y) => (x === 0 || y === 0 || x === 7 || (y === 7 && x < 4) ? [0, 0, 0] : [255, 255, 255]))
    expect(corDoFundo(contorno, LADO)).toBeNull()
    expect(corDoDesenho(contorno, 0.3)).toBe('rgb(255, 255, 255)')
  })
  it('as peças lado a lado que tocam a borda, com metade dela branca', () => {
    const pecas = imagem((x) => (x % 2 ? [120, 100, 80] : x % 4 ? [255, 255, 255] : [254, 254, 254]))
    expect(corDoDesenho(pecas, 0.5)).toBe('rgb(255, 255, 255)')
    expect(corDoDesenho(pecas, 0.2)).toBeNull()
  })
  it('a peça clara no fundo preto e a foto de meios-tons ficam no preto', () => {
    expect(corDoDesenho(imagem((x, y) => (x > 1 && x < 6 && y > 0 && y < 7 ? [250, 250, 250] : [0, 0, 0])), 0)).toBeNull()
    expect(corDoDesenho(imagem((x) => (x < 3 ? [255, 255, 255] : [150, 150, 150])), 0.3)).toBeNull()
  })
})
