/**
 * As imagens de um objeto com a CSSL (regra do usuário de 30/11/2026): as da CSSL substituem as do GGG (e da tradução dele, o
 * GGIG), porque foram todas revisadas; as do IPIAO ficam sempre, porque seguem outra lógica. Os arquivos do GGG continuam no
 * pacote: só deixam de ser mostrados na peça. Sem imagem da CSSL, as do GGG ficam.
 *
 * A ordem (regra do usuário, 26–27/11/2026): a primeira imagem é sempre um desenho
 * de traço quando houver. Quando a primeira imagem do livro é desenho (`traco`), ela continua a primeira e as da CSSL vêm
 * depois dela e das outras do livro (os desenhos da CSSL antes das fotos). Quando o livro só tem foto (ou nenhuma
 * imagem), os desenhos da CSSL vêm primeiro, depois as imagens do livro, depois as fotos da CSSL.
 *
 * Os volumes VI e VII da CSSL (regra do usuário de 05/12/2026): os autores do GGG e do IPIAO revisaram os desenhos para
 * esses volumes, e as imagens deles são as melhores. O desenho da base de um registro do VI ou do VII vem primeiro (é a
 * capa do objeto), antes das imagens do livro; a prancha composta do VI/VII vem depois das do livro (corrigido em
 * 05/12/2026, 13:11: uma prancha nunca passa à frente de um desenho). As imagens do VI e do VII se
 * reconhecem pelo crédito («© CSSL VI (Uehlinger et al. 2025) · …», «© CSSL VII · …»), não pelo DOI (o VII ainda não tem).
 * As publicações do próprio usuário (regra dele de 23/12/2026, 17:42): a peça que ele leu abre sempre no desenho a traço do
 * artigo dele, e a segunda imagem é a figura composta do artigo, antes das de todos os outros livros e da CSSL. Se o artigo
 * não tem desenho da peça, vale a ordem de cima.
 *
 * As obras digitalizadas dos períodos persa e helenístico (26/12/2026) reproduzem os desenhos em tamanho pequeno: com um desenho da
 * CSSL, as imagens delas vêm depois de todas as outras (a regra do usuário de 17/12/2026, o desenho de maior resolução primeiro).
 *
 * As entradas da CSSL que o próprio usuário escreveu (Tell en-Naṣbeh; pedido dele de 2/1/2027, 17:09): o desenho da base abre a peça e a
 * prancha composta é a segunda imagem; depois vêm todas as outras, na ordem de cima.
 *
 * A ordem escolhida pela pessoa continua valendo acima de tudo isto.
 */
import type { Imagem } from '../banco/consultas'
import type { ImagemCssl } from './consultas'

/** O que a ordem precisa de uma imagem da CSSL (e do registro dela): também a lista leve das capas (src/banco/consultas/imagensDosObjetos.ts). */
type DaCssl = Imagem & Pick<ImagemCssl, 'tipo'>

export function imagensComCssl<T extends Imagem, C extends DaCssl>(livro: readonly T[], registros: readonly { imagens: readonly C[] }[]): (T | C)[] {
  const dele = registros.flatMap((r) => r.imagens).filter(eImagemDaEntradaDele)
  if (dele.some((i) => i.tipo === 'desenho')) {
    const outras = imagensComCssl(livro.filter((i) => !eImagemDoGgg(i)), registros.map((r) => ({ imagens: r.imagens.filter((i) => !eImagemDaEntradaDele(i)) })))
    const ordem = [...dele.filter((i) => i.tipo === 'desenho'), ...dele.filter((i) => i.tipo !== 'desenho'), ...outras]
    return ordem.map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
  }
  const pequenas = livro.filter(eReproducaoPequena)
  if (pequenas.length > 0 && registros.some((r) => r.imagens.some((i) => i.tipo === 'desenho'))) {
    const outras = imagensComCssl(livro.filter((i) => !eReproducaoPequena(i)), registros)
    return [...outras, ...pequenas].map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
  }
  const minhas = livro.filter(eImagemDasMinhasPublicacoes)
  if (minhas.length === 0 || !minhas.some((i) => i.display_mode === 'traco')) return comAsDaCssl(livro, registros)
  const desenho = minhas.filter((i) => i.display_mode === 'traco')
  const ordem = [...desenho, ...minhas.filter((i) => i.display_mode !== 'traco'), ...comAsDaCssl(livro.filter((i) => !eImagemDasMinhasPublicacoes(i)), registros)]
  return ordem.map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
}

function comAsDaCssl<T extends Imagem, C extends DaCssl>(livro: readonly T[], registros: readonly { imagens: readonly C[] }[]): (T | C)[] {
  const daCssl = registros.flatMap((r) => r.imagens)
  if (daCssl.length === 0) return [...livro]
  livro = livro.filter((img) => !eImagemDoGgg(img))
  const revisadas = daCssl.filter(eImagemRevisada)
  const outras = daCssl.filter((i) => !eImagemRevisada(i))
  const desenhos = outras.filter((i) => i.tipo === 'desenho')
  const fotos = outras.filter((i) => i.tipo !== 'desenho')
  const resto = livro[0]?.display_mode === 'traco' || desenhos.length === 0 ? [...livro, ...desenhos, ...fotos] : [...desenhos, ...livro, ...fotos]
  const desenhosRevisados = revisadas.filter((i) => i.tipo === 'desenho')
  const pranchasRevisadas = revisadas.filter((i) => i.tipo !== 'desenho')
  const ordem = desenhosRevisados.length > 0
    ? [...desenhosRevisados, ...livro.filter((i) => resto.includes(i)), ...pranchasRevisadas, ...resto.filter((i) => !livro.includes(i as T))]
    : [...(livro[0]?.display_mode === 'traco' ? [] : pranchasRevisadas), ...resto, ...(livro[0]?.display_mode === 'traco' ? pranchasRevisadas : [])]
  // A posição na lista é o número que a tela mostra («Imagem 2 de …»): as da CSSL entram na conta.
  return ordem.map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
}

/** Uma imagem dos volumes VI e VII da CSSL, pelo crédito (04–05/12/2026). */
export const eImagemRevisada = (img: Pick<ImagemCssl, 'credito'>): boolean => /^©\s*CSSL VII?\b/.test(img.credito ?? '')

/** Uma imagem das entradas da CSSL escritas pelo usuário (Tell en-Naṣbeh, ainda provisórias), pelo crédito. */
export const eImagemDaEntradaDele = (img: Pick<ImagemCssl, 'credito'>): boolean => /^©\s*CSSL, Tell en-Naṣbeh\b/.test((img.credito ?? '').normalize('NFC'))

export const eImagemDaCssl = (img: Pick<Imagem, 'id'>): boolean => img.id.startsWith('CSSL-')

/** Uma imagem do GGG ou do GGIG (`IMG-GGG-…`, `IMG-GGIG-…`): a da CSSL a substitui na peça (30/11/2026). */
export const eImagemDoGgg = (img: Pick<Imagem, 'id'>): boolean => /^IMG-GGI?G-/.test(img.id)

/** Um desenho recortado de um livro digitalizado (`IMG-UEHLINGER-…`): menor do que os da CSSL. */
export const eReproducaoPequena = (img: Pick<Imagem, 'id'>): boolean => /^IMG-(?:UEHLINGER|LEITH|WYSSMANN|FREVEL|ERLICH|MESHORER|HERRMANN|FIGUERAS|BECK|BENSHLOMO)-/.test(img.id)

/** Uma imagem das publicações do usuário (`IMG-KLEIN-…`; na tela, SKC). */
export const eImagemDasMinhasPublicacoes = (img: Pick<Imagem, 'id'>): boolean => img.id.startsWith('IMG-KLEIN-')
