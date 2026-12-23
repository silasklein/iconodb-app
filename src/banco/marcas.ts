import type { Ancora, Hipotese, Termo } from './tipos'

/**
 * As marcas das hipóteses no texto português (plano 5, 23/12/2026). O pacote diz onde está a citação inteira (`frase`) e qual
 * verbete marcado dentro dela leva o sublinhado (`glId`: o da hipótese; senão, um parente dele; senão, o primeiro da frase):
 * a leitura fica com palavras sublinhadas, e não com frases. Sem nenhum verbete marcado na frase, a marca é a frase. A
 * hipótese de um pacote de antes (`termo`) já traz só a palavra.
 */
export function ancorasNoTexto(hipoteses: readonly Hipotese[], unidade: string, termos: readonly Termo[]): Ancora[] {
  const ancoras: Ancora[] = []
  for (const h of hipoteses) {
    const a = h.ancora
    if (!a || a.unidade !== unidade || a.inicio === null || a.fim === null || (a.metodo !== 'termo' && a.metodo !== 'frase')) continue
    const base = { hipoteseId: h.id, nivel: h.nivel, modalidade: h.modalidade }
    if (a.metodo === 'termo') {
      ancoras.push({ ...base, glId: a.glId!, inicio: a.inicio, fim: a.fim })
      continue
    }
    const frase = { inicio: a.inicio, fim: a.fim }
    const termo = a.glId === null ? undefined : termos.find((t) => t.glId === a.glId && t.inicio >= frase.inicio && t.fim <= frase.fim)
    ancoras.push({ ...base, glId: termo?.glId ?? h.termos[0]?.glId ?? '', inicio: termo?.inicio ?? frase.inicio, fim: termo?.fim ?? frase.fim, frase })
  }
  return ancoras.sort((x, y) => x.inicio - y.inicio || x.fim - y.fim)
}

/** A marca é a frase inteira (nenhum verbete marcado dentro dela): os links do texto ficam por cima dela. */
export const marcaEFrase = (a: Ancora): boolean => a.frase !== undefined && a.frase.inicio === a.inicio && a.frase.fim === a.fim
