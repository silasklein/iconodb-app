import { useMemo } from 'react'
import { comCitacoesDePecas } from '../banco/citacoesDePecas'
import { obrasDasLeituras, referenciasDasLeituras } from '../banco/leitura'
import { marcaEFrase } from '../banco/marcas'
import type { Ancora, ItemDetalhe, ReferenciaBibliografica } from '../banco/tipos'
import { linksDaSecao } from '../leitura/linksDaSecao'
import { comObras, linksDasObras } from '../leitura/listaDeLiteratura'
import { useCarregar } from '../ui/useCarregar'
import type { Citacoes } from './CitacoesNoTexto'
import { semCruzar } from './intervalos'
import { acharLinks } from './links'
import { trechosEmUtf16 } from './offsets'
import type { LinkNoTexto } from './trechos'

/**
 * Os links do texto português de cada leitura do objeto (R14): citações e números, achados na hora, fora dos trechos de termo e
 * âncora. São os da página da peça e os da legenda da figura ampliada (24/12/2026). `citacoes`: as citações às peças dos outros
 * livros já carregadas (`useCitacoesDosTrechos`).
 */
export function useLinksDasLeituras(d: ItemDetalhe, ancorasDaLeitura: readonly (readonly Ancora[])[], bibliografia: readonly ReferenciaBibliografica[], citacoes: Citacoes): LinkNoTexto[][] {
  // as peças que as descrições dos livros em capítulos citam, cada uma do jeito do livro («nº 182», «CAT28»)
  const referencias = useCarregar(() => referenciasDasLeituras(d.leituras), d.leituras.map((l) => l.passagemId).join('|'))
  const obrasCitadas = useCarregar(() => obrasDasLeituras(d.leituras), d.leituras.map((l) => l.passagemId).join('|'))
  return useMemo(
    () =>
      d.leituras.map((l, i): LinkNoTexto[] => {
        if (l.texto === null) return []
        const ocupados = trechosEmUtf16(l.texto, [...l.termos, ...(ancorasDaLeitura[i] ?? []).filter((a) => !marcaEFrase(a))])
        const achados = acharLinks(l.texto, ocupados, { fonte: l.fonte, itemId: l.itemId, bibliografia, remissoes: d.relacoes.remissoes })
        const obras = obrasCitadas.fase === 'ok' ? obrasCitadas.dados.get(l.passagemId) : undefined
        const doTexto = obras ? comObras(achados, linksDasObras(l.texto, obras)) : achados
        const deste = referencias.fase === 'ok' ? referencias.dados.filter((r) => r.trechos?.includes(l.passagemId)) : []
        const doLivro = deste.length > 0 ? linksDaSecao(l.texto, deste, [], { trechoId: l.passagemId, obra: l.fonte.replace(/\s+[A-Z]*\d\S*$/, '') }) : []
        return comCitacoesDePecas(l.texto, semCruzar(doTexto, doLivro, ocupados), citacoes.get(l.passagemId))
      }),
    [d, ancorasDaLeitura, bibliografia, citacoes, referencias, obrasCitadas],
  )
}
