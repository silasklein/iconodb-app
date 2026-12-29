/**
 * O capítulo dentro de um livro do usuário (24/12/2026): o livro é um grupo («2025b. O código devorado»), os capítulos estão nele, e
 * as seções nos capítulos. As outras obras têm só dois níveis. De cada um destes grupos, as páginas e as peças dele com as de tudo o
 * que está dentro (a página é a do capítulo de texto do IPIAO, src/telas/CapituloDeTexto.tsx).
 */
import { executar } from './cliente'
import type { TextoDoGrupo } from './capitulosDeTexto'

type Linha = Record<string, string | number | null>

const DENTRO = (esq: string) => `WITH RECURSIVE dentro(raiz, id) AS (
  SELECT id, id FROM ${esq}.author_group WHERE id IN (SELECT value FROM json_each($ids))
  UNION ALL SELECT d.raiz, g.id FROM ${esq}.author_group g JOIN dentro d ON g.parent_id = d.id)`

/** Os esquemas dos livros com um índice de temas, em que cada verbete remete às figuras (28/12/2026: Figueras 2013). */
const COM_INDICE_DE_TEMAS: readonly string[] = ['pub_FIGUERAS']

/** As peças que o texto de cada seção cita, na ordem do livro. */
const citadasNoTexto = (esq: string, ids: readonly string[]): Promise<Linha[]> =>
  executar<Linha>(
    `SELECT DISTINCT ap.group_id AS raiz, pi.item_id, i.number, i.suffix FROM ${esq}.author_group_passage ap
     JOIN ${esq}.passage_item pi ON pi.passage_id = ap.passage_id AND pi.role = 'mentions' JOIN ${esq}.item i ON i.id = pi.item_id
     WHERE ap.group_id IN (SELECT value FROM json_each($ids)) AND i.kind <> 'intro_figure' ORDER BY ap.group_id, i.number, i.suffix`,
    { $ids: JSON.stringify(ids) },
  )

/**
 * Dos grupos pedidos, os que têm um pai e têm filhos ou avô (o capítulo e as seções de um livro em três níveis ou mais), e a obra
 * em seções que não tem peça nenhuma (um artigo só de texto): a página dela não tem capa nem contagem de peças a mostrar. A figura do
 * texto (`intro_figure`: um gráfico, a fotografia de uma ficha) não é peça. Com `secoes`, também a seção sem peça nem figura: a página
 * dela mostra o começo do texto, e não uma grade vazia (relato do usuário, 26/12/2026). No índice de temas de Figueras 2013, essa seção
 * («Nó de Hércules») mostra as peças que o verbete cita, como os capítulos de texto do IPIAO.
 */
export async function capitulosAninhados(esq: string, ids: readonly string[], secoes = false): Promise<Map<string, TextoDoGrupo>> {
  const aninhados = await executar<Linha>(
    `SELECT g.id FROM ${esq}.author_group g LEFT JOIN ${esq}.author_group pai ON pai.id = g.parent_id
     WHERE g.id IN (SELECT value FROM json_each($ids))
       AND (pai.parent_id IS NOT NULL
         OR (EXISTS (SELECT 1 FROM ${esq}.author_group f WHERE f.parent_id = g.id)
           AND (pai.id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM ${esq}.author_group x JOIN ${esq}.author_group_item gi ON gi.group_id = x.id
             JOIN ${esq}.item i ON i.id = gi.item_id WHERE i.kind <> 'intro_figure' AND (x.id = g.id OR x.parent_id = g.id))))
         OR ($secoes AND pai.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${esq}.author_group_item gi WHERE gi.group_id = g.id)))`,
    { $ids: JSON.stringify(ids), $secoes: secoes ? 1 : 0 },
  )
  if (aninhados.length === 0) return new Map()
  const $ids = JSON.stringify(aninhados.map((l) => l.id))
  const [paginas, itens] = await Promise.all([
    executar<Linha>(
      `${DENTRO(esq)} SELECT d.raiz, min(p.page) AS de, max(p.page) AS ate FROM dentro d JOIN ${esq}.author_group_passage ap ON ap.group_id = d.id
       JOIN ${esq}.passage p ON p.id = ap.passage_id WHERE p.kind = 'running_text' GROUP BY d.raiz`,
      { $ids },
    ),
    executar<Linha>(
      `${DENTRO(esq)} SELECT d.raiz, gi.item_id FROM dentro d JOIN ${esq}.author_group g ON g.id = d.id JOIN ${esq}.author_group_item gi ON gi.group_id = d.id
       JOIN ${esq}.item i ON i.id = gi.item_id WHERE i.kind <> 'intro_figure'
       ORDER BY d.raiz, g.ordinal, gi.ordinal`,
      { $ids },
    ),
  ])
  const doVerbete = secoes && COM_INDICE_DE_TEMAS.includes(esq) ? await citadasNoTexto(esq, ids) : []
  const saida = new Map<string, TextoDoGrupo>()
  for (const l of paginas) {
    const proprios = itens.filter((x) => x.raiz === l.raiz)
    const lista = [...new Set((proprios.length > 0 ? proprios : doVerbete.filter((x) => x.raiz === l.raiz)).map((x) => String(x.item_id)))]
    saida.set(String(l.raiz), { paginas: { de: Number(l.de), ate: Number(l.ate) }, citadas: lista.length, itens: lista })
  }
  return saida
}
