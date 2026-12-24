import type { Contagens } from '../banco/consultas'

/**
 * As três contagens da última abertura, para o Início as mostrar já (plano 7, 24/12/2026); as do banco, quando chegam, valem sobre
 * elas. Ficam só neste aparelho. Sem localStorage, ou com um valor estragado, o Início espera o banco, como antes.
 */
const CHAVE = 'iconodb:contagens'

export function lerContagens(): Contagens | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Partial<Contagens> | null
    const n = [v?.objetos, v?.hipoteses, v?.verbetes]
    return n.every((x) => typeof x === 'number' && Number.isFinite(x)) ? ({ objetos: n[0], hipoteses: n[1], verbetes: n[2] } as Contagens) : null
  } catch {
    return null
  }
}

export function guardarContagens(c: Contagens): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ objetos: c.objetos, hipoteses: c.hipoteses, verbetes: c.verbetes }))
  } catch {
    /* sem localStorage: a próxima abertura espera o banco */
  }
}
