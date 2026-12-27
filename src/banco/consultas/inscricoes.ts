/**
 * A inscrição das peças que os livros descrevem (`inscricao_do_livro`; pedido do usuário, 26/12/2026, 21:19: a língua também das
 * moedas e das outras peças inscritas dos livros): a leitura como o livro a imprime, a língua e a escrita que ele diz, e onde.
 */
import { executar } from '../cliente'
import { s, type L } from './base'

export interface InscricaoDoLivro {
  publicacao: string
  leitura: string | null
  /** Os nomes das línguas («aramaico»), na ordem do livro. */
  linguas: string[]
  escrita: string | null
  /** «dita», «geral» (a do grupo da peça), «escrita», «leitura» (deduzida do texto) ou «nada». */
  base: string
  /** O parágrafo que o diz; null: a própria ficha da peça. */
  trecho: string | null
}

export async function inscricoesDosLivros(objeto: string): Promise<InscricaoDoLivro[]> {
  const [tem] = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name IN ('inscricao_do_livro', 'filtro_valor')`)
  if (Number(tem?.n) !== 2) return []
  const [linhas, nomes] = await Promise.all([
    executar<L>(`SELECT publicacao, leitura, linguas, escrita, base, trecho FROM main.inscricao_do_livro WHERE objeto = $objeto ORDER BY item`, { $objeto: objeto }),
    executar<L>(`SELECT valor, rotulo FROM main.filtro_valor WHERE chave = 'lingua'`),
  ])
  const nome = new Map(nomes.map((l) => [s(l.valor)!, s(l.rotulo)!]))
  return linhas.map((l) => ({
    publicacao: s(l.publicacao)!,
    leitura: s(l.leitura),
    linguas: (JSON.parse(s(l.linguas) ?? '[]') as string[]).map((v) => nome.get(v) ?? v),
    escrita: s(l.escrita),
    base: s(l.base)!,
    trecho: s(l.trecho),
  }))
}
