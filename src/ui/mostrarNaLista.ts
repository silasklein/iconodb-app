/**
 * Põe a linha à vista dentro da coluna da lista, sem rolar a página (auditoria de UI de 04/12/2026, G-3): o `scrollIntoView`
 * rola todos os ancestrais, a janela inclusive, e no computador o verbete (ou o sítio, a obra) abria com a página rolada até a
 * linha da lista, e a coluna da direita em branco. Aqui só a coluna que rola anda; sem uma, nada se move.
 */
export function mostrarNaLista(el: Element | null | undefined): void {
  if (!(el instanceof HTMLElement)) return
  let coluna = el.parentElement
  while (coluna && coluna !== document.body && coluna !== document.documentElement) {
    const { overflowY } = getComputedStyle(coluna)
    if ((overflowY === 'auto' || overflowY === 'scroll') && coluna.scrollHeight > coluna.clientHeight) break
    coluna = coluna.parentElement
  }
  if (!coluna || coluna === document.body || coluna === document.documentElement) return
  const linha = el.getBoundingClientRect()
  const caixa = coluna.getBoundingClientRect()
  if (linha.top < caixa.top) coluna.scrollTop -= caixa.top - linha.top
  else if (linha.bottom > caixa.bottom) coluna.scrollTop += linha.bottom - caixa.bottom
}
