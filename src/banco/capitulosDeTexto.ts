import { paginaDoLocator } from '../leitura/ordem'
import { executar, publicacoesAbertas } from './cliente'
import type { CapituloDeTexto } from './tipos'

/**
 * Os capítulos de texto de um livro de catálogo (o IPIAO; pedido do usuário, 23/12/2026, 20:00): «I. Datação», «II. Principais
 * sítios», «V. Referências bíblicas» e as seções deles. São grupos sem entradas do catálogo, com os trechos em
 * `author_group_passage`; o capítulo conta também os das seções. Fora daqui: o grupo com entradas (os temas), o livro em
 * parágrafos (GGG) e o livro em capítulos (a Nunn), que têm os seus resumos.
 */
export interface TextoDoGrupo extends CapituloDeTexto {
  /** As peças que o texto cita, na ordem em que aparecem, cada uma uma vez. */
  itens: string[]
}

type Linha = Record<string, string | number | null>

/**
 * Os capítulos de texto entre `ids` (ou todos, sem `ids`), pelo id do grupo. `emCapitulos`: os livros em capítulos (`livrosEmCapitulos`).
 * Só com as tabelas das subcoleções (`temSubcolecoes`), que quem chama confere.
 */
export async function capitulosDeTexto(emCapitulos: ReadonlySet<string>, ids: readonly string[] | null = null): Promise<Map<string, TextoDoGrupo>> {
  const saida = new Map<string, TextoDoGrupo>()
  for (const p of await publicacoesAbertas()) {
    if (emCapitulos.has(p.sigla)) continue
    const esq = p.esquema
    const grupos = await executar<Linha>(
      `SELECT g.id, g.parent_id FROM ${esq}.author_group g
       WHERE NOT EXISTS (SELECT 1 FROM ${esq}.author_group_item gi WHERE gi.group_id = g.id)
         ${ids === null ? '' : 'AND (g.id IN (SELECT value FROM json_each($ids)) OR g.parent_id IN (SELECT value FROM json_each($ids)))'}`,
      ids === null ? {} : { $ids: JSON.stringify(ids) },
    )
    if (grupos.length === 0) continue
    const doGrupo = JSON.stringify(grupos.map((g) => g.id))
    const [trechos, citadas] = await Promise.all([
      executar<Linha>(
        `SELECT ap.group_id, ap.ordinal, p.id, p.locator FROM ${esq}.author_group_passage ap JOIN ${esq}.passage p ON p.id = ap.passage_id
         WHERE ap.group_id IN (SELECT value FROM json_each($ids)) ORDER BY ap.group_id, ap.ordinal`,
        { $ids: doGrupo },
      ),
      executar<Linha>(
        `SELECT DISTINCT pi.passage_id, pi.item_id, i.number, i.suffix FROM ${esq}.author_group_passage ap
         JOIN ${esq}.passage_item pi ON pi.passage_id = ap.passage_id AND pi.role = 'mentions'
         JOIN ${esq}.item i ON i.id = pi.item_id
         WHERE ap.group_id IN (SELECT value FROM json_each($ids)) ORDER BY pi.passage_id, i.number, i.suffix`,
        { $ids: doGrupo },
      ),
    ])
    const porTrecho = new Map<string, string[]>()
    for (const c of citadas) porTrecho.set(String(c.passage_id), [...(porTrecho.get(String(c.passage_id)) ?? []), String(c.item_id)])
    const doTexto = new Map<string, { id: string; pagina: number }[]>()
    for (const t of trechos) {
      const pagina = paginaDoLocator(String(t.locator))
      if (pagina === null) continue
      doTexto.set(String(t.group_id), [...(doTexto.get(String(t.group_id)) ?? []), { id: String(t.id), pagina }])
    }
    for (const g of grupos) {
      const id = String(g.id)
      const filhos = grupos.filter((f) => f.parent_id === id).map((f) => String(f.id)).sort()
      const todos = [id, ...filhos].flatMap((x) => doTexto.get(x) ?? [])
      if (todos.length === 0) continue
      const paginas = todos.map((t) => t.pagina)
      const itens = [...new Set(todos.flatMap((t) => porTrecho.get(t.id) ?? []))]
      saida.set(id, { paginas: { de: Math.min(...paginas), ate: Math.max(...paginas) }, citadas: itens.length, itens })
    }
  }
  return saida
}
