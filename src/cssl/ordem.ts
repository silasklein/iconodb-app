/**
 * As imagens de um objeto com a CSSL (regra do usuário de 30/11/2026): as da CSSL substituem as do GGG (e da tradução dele, o
 * GGIG), porque foram todas revisadas; as do IPIAO ficam sempre, porque seguem outra lógica. Os arquivos do GGG continuam no
 * pacote: só deixam de ser mostrados na peça. Sem imagem da CSSL, as do GGG ficam.
 *
 * A ordem (regra do usuário, 26–27/11/2026): a primeira imagem é sempre um desenho
 * de traço quando houver. Quando a primeira imagem do livro é desenho (`traco`), ela continua a primeira e as da CSSL vêm
 * depois dela e das outras do livro (os desenhos da CSSL antes das fotos). Quando o livro só tem foto (ou nenhuma
 * imagem), os desenhos da CSSL vêm primeiro, depois as imagens do livro, depois as fotos da CSSL.
 */
import type { Imagem } from '../banco/consultas'
import type { ImagemCssl, RegistroCssl } from './consultas'

export function imagensComCssl<T extends Imagem>(livro: readonly T[], registros: readonly RegistroCssl[]): (T | ImagemCssl)[] {
  const daCssl = registros.flatMap((r) => r.imagens)
  if (daCssl.length === 0) return [...livro]
  livro = livro.filter((img) => !eImagemDoGgg(img))
  const desenhos = daCssl.filter((i) => i.tipo === 'desenho')
  const fotos = daCssl.filter((i) => i.tipo !== 'desenho')
  const ordem = livro[0]?.display_mode === 'traco' || desenhos.length === 0 ? [...livro, ...desenhos, ...fotos] : [...desenhos, ...livro, ...fotos]
  // A posição na lista é o número que a tela mostra («Imagem 2 de …»): as da CSSL entram na conta.
  return ordem.map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
}

export const eImagemDaCssl = (img: Pick<Imagem, 'id'>): boolean => img.id.startsWith('CSSL-')

/** Uma imagem do GGG ou do GGIG (`IMG-GGG-…`, `IMG-GGIG-…`): a da CSSL a substitui na peça (30/11/2026). */
export const eImagemDoGgg = (img: Pick<Imagem, 'id'>): boolean => /^IMG-GGI?G-/.test(img.id)
