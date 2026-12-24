import { useEffect, useRef, useState, type RefObject } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/** Quantos cartões se desenham de começo, e quantos a mais a cada vez que o fim deles se aproxima da tela. */
export const CARTOES_DE_COMECO = 120
const CARTOES_DE_CADA_VEZ = 240
/** Quanto antes de o fim entrar na tela os seguintes já se desenham. */
const MARGEM = '1200px'

/** Quantos cartões cada grade já tinha desenhado, por entrada do histórico: o Voltar encontra a página com a altura de antes. */
const desenhados = new Map<string, number>()

/**
 * Uma grade longa de cartões desenhada aos poucos (plano 7, 24/12/2026): a obra Keel 1995 cita 3 528 peças. `ate` é quantos
 * desenhar; `fim`, a ref do elemento que fica depois do último enquanto falta algum. Sem IntersectionObserver, todos.
 */
export function useAosPoucos(total: number, nome: string): { ate: number; falta: boolean; fim: RefObject<HTMLDivElement | null> } {
  const { key } = useLocation()
  const voltou = useNavigationType() === 'POP'
  const chave = `${key}|${nome}`
  const [ate, setAte] = useState(() => (voltou ? (desenhados.get(chave) ?? CARTOES_DE_COMECO) : CARTOES_DE_COMECO))
  const fim = useRef<HTMLDivElement>(null)
  const falta = total > ate
  useEffect(() => {
    const el = fim.current
    if (!falta || !el) return
    if (typeof IntersectionObserver === 'undefined') {
      setAte(Number.POSITIVE_INFINITY)
      return
    }
    const observador = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setAte((n) => n + CARTOES_DE_CADA_VEZ), { rootMargin: MARGEM })
    observador.observe(el)
    return () => observador.disconnect()
  }, [falta, ate, total])
  useEffect(() => {
    if (ate > CARTOES_DE_COMECO) desenhados.set(chave, ate)
  }, [chave, ate])
  return { ate, falta, fim }
}
