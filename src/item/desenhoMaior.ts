/**
 * A primeira imagem de um objeto juntado de vários livros (pedido do usuário de 17/12/2026, na conferência Yavneh/MAQ II):
 * o desenho de traço de maior resolução vem primeiro — é a capa da peça. Os outros seguem na ordem padrão (o livro, depois o
 * ordinal). Sem desenho de traço, ou com as imagens de um livro só, nada muda. A regra da CSSL (`imagensComCssl`) e a ordem
 * escolhida pela pessoa continuam valendo por cima desta.
 *
 * «Maior resolução» = mais pixels no original (largura × altura). Empate: fica o que já vinha antes.
 * Só concorrem as primeiras imagens de cada livro (a vista principal que o livro dá à peça): sem isso, num objeto como o
 * MAQ 217 o perfil das cerâmicas do depósito (o maior desenho da fig. 217) virava a capa da maquete.
 * Os desenhos do IPIAO são os melhores (regra do usuário de 29/12/2026): quando a primeira imagem do IPIAO é um desenho de
 * traço, ela abre a peça, mesmo com um maior de outro livro. A imagem que o pacote deixa fora da página não concorre.
 */
import type { Imagem } from '../banco/tipos'

type Pecas = Pick<Imagem, 'itemId' | 'display_mode' | 'largura' | 'altura' | 'ordinal' | 'fora'>

export function desenhoMaiorPrimeiro<T extends Pecas>(imagens: readonly T[]): T[] {
  if (new Set(imagens.map((i) => i.itemId)).size < 2) return [...imagens]
  let melhor = -1
  let area = 0
  let doIpiao = false
  const vistos = new Set<string>()
  imagens.forEach((img, i) => {
    if (img.fora) return
    const primeira = !vistos.has(img.itemId)
    vistos.add(img.itemId)
    if (!primeira || img.display_mode !== 'traco') return
    const a = (img.largura ?? 0) * (img.altura ?? 0)
    const ipiao = img.itemId.startsWith('IPIAO-')
    if (melhor < 0 || (ipiao === doIpiao ? a > area : ipiao)) {
      melhor = i
      area = a
      doIpiao = ipiao
    }
  })
  if (melhor <= 0) return [...imagens]
  const ordem = [imagens[melhor]!, ...imagens.filter((_, i) => i !== melhor)]
  return ordem.map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
}
