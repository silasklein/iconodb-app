/**
 * O texto à vista de um elemento: uma cópia sem as notas só para o leitor de tela (`.so-leitor`). As citações das hipóteses
 * levam o nível e a certeza numa dessas notas (a âncora da leitura; na página do §, desde a segunda passada do GGG, q8), e o
 * `textContent` do trecho as inclui.
 */
export function aVista(el: HTMLElement): HTMLElement {
  const copia = el.cloneNode(true) as HTMLElement
  copia.querySelectorAll('.so-leitor').forEach((n) => n.remove())
  return copia
}
