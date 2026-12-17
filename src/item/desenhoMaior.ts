/**
 * A primeira imagem de um objeto juntado de vários livros (pedido do usuário de 17/12/2026, na conferência Yavneh/MAQ II):
 * o desenho de traço de maior resolução vem primeiro — é a capa da peça. Os outros seguem na ordem padrão (o livro, depois o
 * ordinal). Sem desenho de traço, ou com as imagens de um livro só, nada muda. A regra da CSSL (`imagensComCssl`) e a ordem
 * escolhida pela pessoa continuam valendo por cima desta.
 *
 * «Maior resolução» = mais pixels no original (largura × altura). Empate: fica o que já vinha antes.
 */
import type { Imagem } from '../banco/tipos'

type Pecas = Pick<Imagem, 'itemId' | 'display_mode' | 'largura' | 'altura' | 'ordinal'>

export function desenhoMaiorPrimeiro<T extends Pecas>(imagens: readonly T[]): T[] {
  if (new Set(imagens.map((i) => i.itemId)).size < 2) return [...imagens]
  let melhor = -1
  let area = 0
  imagens.forEach((img, i) => {
    if (img.display_mode !== 'traco') return
    const a = (img.largura ?? 0) * (img.altura ?? 0)
    if (melhor < 0 || a > area) {
      melhor = i
      area = a
    }
  })
  if (melhor <= 0) return [...imagens]
  const ordem = [imagens[melhor]!, ...imagens.filter((_, i) => i !== melhor)]
  return ordem.map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
}
