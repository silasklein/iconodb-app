/**
 * «Os livros divergem» (decisão 89; o sinal aprovado em 23/12/2026): as peças que dois livros leem de modo diferente, com a leitura
 * de cada um numa linha e o trecho em que ele a dá; e as duas peças que um livro toma por uma só (o sinal sai na página das duas). Vem da tabela `leitura_divergente` do comum; [] num pacote sem ela.
 */
import { executar } from './cliente'
import { tabelaDoComum } from './consultas'
import { linhasPorPublicacao, origensDosItens } from './consultas/base'
import { lugarNoOutroLivro } from '../leitura/rotulos'
import { rotaDoTrecho } from './leitura'
import { caminhoDoParagrafo } from './paragrafos'

export interface LeituraDivergente {
  itemId: string
  sigla: string
  /** O rótulo, quando não é o da peça no livro: o registro da CSSL («CSSL Atlit 10») ou o lugar no livro que só a cita («Beck 2002, p. 55»). */
  rotulo?: string
  /** O § do livro em parágrafos; null nos outros, em que o rótulo é o da peça no livro. */
  paragrafo: number | null
  /** A página do trecho no livro. */
  pagina: number | null
  texto: string
  /** O trecho na leitura do livro; null: o que se lê está nesta mesma página (a CSSL, um campo da ficha). */
  rota: string | null
}

export async function leiturasDivergentes(itens: readonly string[]): Promise<LeituraDivergente[]> {
  if (itens.length === 0 || !(await tabelaDoComum('leitura_divergente'))) return []
  const linhas = await executar<{ item_id: string; passage_id: string; paragrafo: number | null; texto: string }>(
    `SELECT item_id, passage_id, paragrafo, texto FROM main.leitura_divergente
      WHERE grupo IN (SELECT grupo FROM main.leitura_divergente WHERE item_id IN (SELECT value FROM json_each($ids))) ORDER BY grupo, ordem`,
    { $ids: JSON.stringify(itens) },
  )
  const paginas = new Map((await linhasPorPublicacao((esq) => `SELECT id, page FROM ${esq}.passage WHERE id IN (SELECT value FROM json_each($trechos))`, { $trechos: JSON.stringify(linhas.map((l) => l.passage_id)) })).map((l) => [String(l.id), l.page === null ? null : Number(l.page)] as const))
  // a frase do campo dos paralelos do IPIAO («PA-IPIAO-1048-par-1»): o rótulo e o endereço são os da entrada de que ela é parte
  const entrada = (trecho: string) => /^PA-([A-Z]+-.+)-par-\d+$/.exec(trecho)?.[1] ?? null
  const origens = await origensDosItens(linhas.flatMap((l) => entrada(l.passage_id) ?? []))
  return linhas.map((l): LeituraDivergente => {
    const paragrafo = l.paragrafo === null ? null : Number(l.paragrafo)
    const pagina = paginas.get(l.passage_id) ?? null
    const comum = { itemId: l.item_id, paragrafo, pagina, texto: l.texto }
    if (l.passage_id.startsWith('cssl:')) return { ...comum, sigla: 'CSSL', rotulo: `CSSL ${l.passage_id.slice(5)}`, rota: null }
    if (!l.passage_id.startsWith('PA-')) return { ...comum, sigla: l.passage_id.split('-')[0]!, rota: null } // um campo da ficha («IPIAO-0540#4»)
    const sigla = l.passage_id.split('-')[1]!
    const daEntrada = entrada(l.passage_id)
    if (daEntrada) return { ...comum, sigla, rotulo: origens.get(daEntrada) ?? lugarNoOutroLivro(l.passage_id, pagina), rota: `/item/${encodeURIComponent(daEntrada)}` }
    const deFora = paragrafo === null && l.item_id.split('-')[0] !== sigla ? { rotulo: lugarNoOutroLivro(l.passage_id, pagina) } : {}
    return { ...comum, ...deFora, sigla, rota: paragrafo === null ? rotaDoTrecho(sigla, l.passage_id) : caminhoDoParagrafo(sigla, paragrafo) }
  })
}
