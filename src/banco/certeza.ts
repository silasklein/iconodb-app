import type { Modalidade } from './tipos'

/**
 * A certeza das hipóteses na tela (plano 1, aprovado em 22/12/2026): só a dúvida ganha sinal (≈ provável, ? possível, ≠
 * questionada pela fonte); sem sinal, a fonte afirma. Uma hipótese questionada nunca é o motivo de uma peça.
 */

/** Da mais certa para a menos certa. */
const ORDEM: Record<Modalidade, number> = { asserted: 0, probable: 1, possible: 2, questioned: 3 }

/** Um motivo da peça (o termo de uma hipótese iconográfica), com a certeza que a fonte lhe dá. */
export interface Motivo {
  texto: string
  certeza: Exclude<Modalidade, 'questioned'>
}

/** Um candidato a motivo; `cena`: o termo nomeia uma cena («abate dos inimigos»), e não só uma figura dela («rei»). */
export interface CandidatoAMotivo {
  texto: string | null
  certeza: Modalidade | null
  cena?: boolean
}

/**
 * Os motivos que resumem a peça (o subtítulo e o cartão): o primeiro que a fonte afirma; sem nenhum afirmado, até dois da
 * maior certeza que houver, cada um com o seu sinal. Os questionados ficam de fora. `candidatos` na ordem do texto; entre os da
 * mesma certeza, a cena que a fonte nomeia vem antes das figuras («combate do herói contra a serpente», e não «escaravelho de
 * duas asas»; pedido do usuário, 28/12/2026).
 */
export function motivosPrincipais(candidatos: readonly CandidatoAMotivo[]): Motivo[] {
  const validos = candidatos.filter((c): c is Motivo & { cena?: boolean } => !!c.texto && c.certeza !== null && c.certeza !== 'questioned')
  if (validos.length === 0) return []
  const maior = Math.min(...validos.map((c) => ORDEM[c.certeza]))
  const doGrau = validos.filter((c) => ORDEM[c.certeza] === maior)
  const daMaior = [...doGrau.filter((c) => c.cena), ...doGrau.filter((c) => !c.cena)]
  const semRepetir = daMaior.filter((c, i) => daMaior.findIndex((x) => x.texto === c.texto) === i)
  return semRepetir.slice(0, maior === ORDEM.asserted ? 1 : 2).map(({ texto, certeza }) => ({ texto, certeza }))
}

/** A mais certa das duas (a peça que está num verbete por mais de uma hipótese vale pela mais certa). */
export const maisCerta = (a: Modalidade | undefined, b: Modalidade): Modalidade => (a === undefined || ORDEM[b] < ORDEM[a] ? b : a)
