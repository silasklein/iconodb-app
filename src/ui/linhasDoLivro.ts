import { LIVROS_DE_AUTOR, PUBLICACOES_SKC } from '../leitura/rotulos'
import './linhasDoLivro.css'

/**
 * As legendas guardam a quebra de linha impressa (passo 4 do plano geral, 23/12/2026): na MAQ II cada parte da figura («a: …»)
 * e os créditos, na YAV cada foto da prancha («1. …»). A classe faz a quebra aparecer; o texto e as posições não mudam. Nas
 * publicações do usuário (SKC), também a lista dentro do parágrafo («(1) motivos astrais…»; 23/12/2026); nos livros de autor, os versos dos salmos
 * que o texto cita (Keel) e as partes da entrada de catálogo (Uehlinger: «Objeto: …», «Iconografia: …»; 26/12/2026).
 */
export const LINHAS_DO_LIVRO = 'linhas-do-livro'

/** O trecho é uma legenda («PA-MAQII-Fig060-cap-1»). */
export const ehLegenda = (trechoId: string | null | undefined): boolean => /-cap-\d+$/.test(trechoId ?? '')

const DE_AUTOR = new RegExp(`^PA-(?:${LIVROS_DE_AUTOR.join('|')})-`)
/** O Muller (I e II): as listas de tipos («B-1: …») e os quadros anexos, um por linha, como na página (1/1/2027). */
const COM_LISTAS = /^PA-MAQ(?:II)?-/

/** A classe do parágrafo de um trecho: a legenda ganha as linhas do livro. */
export const comLinhasDoLivro = (classe: string, trechoId: string | null | undefined): string => (ehLegenda(trechoId) || trechoId?.startsWith(`PA-${PUBLICACOES_SKC}-`) || DE_AUTOR.test(trechoId ?? '') || COM_LISTAS.test(trechoId ?? '') ? `${classe} ${LINHAS_DO_LIVRO}` : classe)

/** Na leitura seguida, só os livros de autor: os versos que o parágrafo cita, as notas da edição inglesa depois dele, as partes da entrada. (Nas SKC, a leitura desenha as tabelas.) */
export const comVersos = (classe: string, trechoId: string): string => (DE_AUTOR.test(trechoId) || COM_LISTAS.test(trechoId) ? `${classe} ${LINHAS_DO_LIVRO}` : classe)
