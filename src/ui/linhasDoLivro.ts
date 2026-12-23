import './linhasDoLivro.css'

/**
 * As legendas guardam a quebra de linha impressa (passo 4 do plano geral, 23/12/2026): na MAQ II cada parte da figura («a: …»)
 * e os créditos, na YAV cada foto da prancha («1. …»). A classe faz a quebra aparecer; o texto e as posições não mudam. Nas
 * publicações do usuário (SKC), também a lista dentro do parágrafo («(1) motivos astrais…»; 23/12/2026).
 */
export const LINHAS_DO_LIVRO = 'linhas-do-livro'

/** O trecho é uma legenda («PA-MAQII-Fig060-cap-1»). */
export const ehLegenda = (trechoId: string | null | undefined): boolean => /-cap-\d+$/.test(trechoId ?? '')

/** A classe do parágrafo de um trecho: a legenda ganha as linhas do livro. */
export const comLinhasDoLivro = (classe: string, trechoId: string | null | undefined): string => (ehLegenda(trechoId) || /^PA-KLEIN-/.test(trechoId ?? '') ? `${classe} ${LINHAS_DO_LIVRO}` : classe)
