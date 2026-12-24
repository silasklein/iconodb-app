/**
 * No celular, segurar o dedo num ícone mostra o nome dele (plano 3, 24/12/2026): a mesma dica do mouse (`data-tip`). Soltar
 * depois da dica não aciona o botão; ela some sozinha.
 */
const ESPERA_MS = 450
const FICA_MS = 1600

export function ligarNomeAoSegurar(doc: Document = document): () => void {
  let espera: ReturnType<typeof setTimeout> | undefined
  let some: ReturnType<typeof setTimeout> | undefined
  let esquece: ReturnType<typeof setTimeout> | undefined
  let mostrado: HTMLElement | null = null
  let segurou = false
  const esconder = () => {
    mostrado?.classList.remove('tip-visivel')
    mostrado = null
  }
  const aoTocar = (e: PointerEvent) => {
    clearTimeout(esquece)
    segurou = false
    if (e.pointerType === 'mouse') return
    const alvo = (e.target as Element | null)?.closest<HTMLElement>('[data-tip]')
    clearTimeout(espera)
    if (!alvo) return esconder()
    espera = setTimeout(() => {
      esconder()
      clearTimeout(some)
      segurou = true
      mostrado = alvo
      alvo.classList.add('tip-visivel')
    }, ESPERA_MS)
  }
  const aoSoltar = () => {
    clearTimeout(espera)
    if (mostrado) some = setTimeout(esconder, FICA_MS)
    // o clique deste toque vem logo a seguir; o de outro (o teclado, o leitor de tela) já não é dele
    if (segurou) esquece = setTimeout(() => (segurou = false), 400)
  }
  const aoClicar = (e: MouseEvent) => {
    if (!segurou) return
    segurou = false
    e.preventDefault()
    e.stopPropagation()
  }
  doc.addEventListener('pointerdown', aoTocar, true)
  doc.addEventListener('pointerup', aoSoltar, true)
  doc.addEventListener('pointercancel', aoSoltar, true)
  doc.addEventListener('click', aoClicar, true)
  return () => {
    clearTimeout(espera)
    clearTimeout(some)
    clearTimeout(esquece)
    esconder()
    doc.removeEventListener('pointerdown', aoTocar, true)
    doc.removeEventListener('pointerup', aoSoltar, true)
    doc.removeEventListener('pointercancel', aoSoltar, true)
    doc.removeEventListener('click', aoClicar, true)
  }
}
