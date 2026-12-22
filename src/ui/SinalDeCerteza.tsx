import type { Modalidade } from '../banco/tipos'
import './SinalDeCerteza.css'

/** O nome de cada sinal: o que o leitor de tela ouve e a dica no computador. */
export const NOME_DO_SINAL: Record<Exclude<Modalidade, 'asserted'>, string> = {
  probable: 'provável',
  possible: 'possível',
  questioned: 'questionada pela fonte',
}

const GLIFOS: Record<Exclude<Modalidade, 'asserted'>, string[]> = {
  /** ≈ */
  probable: ['M4.5 10.2c2.5-2.7 5-2.7 7.5-.8s5 1.9 7.5-.8', 'M4.5 15.6c2.5-2.7 5-2.7 7.5-.8s5 1.9 7.5-.8'],
  /** ? */
  possible: ['M8.3 8.7a3.8 3.8 0 1 1 5.4 3.4c-1.1.5-1.7 1.3-1.7 2.4v.5', 'M12 18.7v.2'],
  /** ≠ */
  questioned: ['M5 9.5h14', 'M5 14.5h14', 'M15.6 5.2L8.4 18.8'],
}

interface Props {
  /** Afirmada (ou sem certeza): nada é desenhado nem dito. */
  certeza: Modalidade | null | undefined
  tamanho?: number
  /** Falso quando a palavra já está escrita ao lado (o painel, a legenda). */
  comTexto?: boolean
}

/** O sinal da certeza de uma hipótese (22/12/2026): ≈ provável, ? possível, ≠ questionada pela fonte. Afirmada não tem sinal. */
export function SinalDeCerteza({ certeza, tamanho = 18, comTexto = true }: Props) {
  if (!certeza || certeza === 'asserted') return null
  return (
    <span className="sinal-de-certeza" data-certeza={certeza}>
      <svg aria-hidden="true" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={tamanho <= 16 ? 1.75 : 1.5} strokeLinecap="round" strokeLinejoin="round">
        {GLIFOS[certeza].map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {comTexto && <span className="so-leitor">{NOME_DO_SINAL[certeza]}</span>}
    </span>
  )
}
