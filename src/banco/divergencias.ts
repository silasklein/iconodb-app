/**
 * «Os livros divergem» (decisão 89; o sinal aprovado em 23/12/2026): as peças que dois livros leem de modo diferente, com a leitura
 * de cada um numa linha e o trecho em que ele a dá; e as duas peças que um livro toma por uma só (o sinal sai na página das duas). Vem da tabela `leitura_divergente` do comum; [] num pacote sem ela.
 */
import { executar } from './cliente'
import { tabelaDoComum } from './consultas'
import { linhasPorPublicacao } from './consultas/base'
import { rotaDoTrecho } from './leitura'
import { caminhoDoParagrafo } from './paragrafos'

export interface LeituraDivergente {
  itemId: string
  sigla: string
  /** O § do livro em parágrafos; null nos outros, em que o rótulo é o da peça no livro. */
  paragrafo: number | null
  /** A página do trecho no livro. */
  pagina: number | null
  texto: string
  rota: string
}

export async function leiturasDivergentes(itens: readonly string[]): Promise<LeituraDivergente[]> {
  if (itens.length === 0 || !(await tabelaDoComum('leitura_divergente'))) return []
  const linhas = await executar<{ item_id: string; passage_id: string; paragrafo: number | null; texto: string }>(
    `SELECT item_id, passage_id, paragrafo, texto FROM main.leitura_divergente
      WHERE grupo IN (SELECT grupo FROM main.leitura_divergente WHERE item_id IN (SELECT value FROM json_each($ids))) ORDER BY grupo, ordem`,
    { $ids: JSON.stringify(itens) },
  )
  const paginas = new Map((await linhasPorPublicacao((esq) => `SELECT id, page FROM ${esq}.passage WHERE id IN (SELECT value FROM json_each($trechos))`, { $trechos: JSON.stringify(linhas.map((l) => l.passage_id)) })).map((l) => [String(l.id), l.page === null ? null : Number(l.page)] as const))
  return linhas.map((l) => {
    const sigla = l.passage_id.split('-')[1]!
    const paragrafo = l.paragrafo === null ? null : Number(l.paragrafo)
    return { itemId: l.item_id, sigla, paragrafo, pagina: paginas.get(l.passage_id) ?? null, texto: l.texto, rota: paragrafo === null ? rotaDoTrecho(sigla, l.passage_id) : caminhoDoParagrafo(sigla, paragrafo) }
  })
}
