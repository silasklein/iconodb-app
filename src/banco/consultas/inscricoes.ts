/**
 * A inscrição das peças que os livros descrevem (`inscricao_do_livro`; pedido do usuário, 26/12/2026, 21:19: a língua também das
 * moedas e das outras peças inscritas dos livros): a leitura como o livro a imprime, a língua e a escrita que ele diz, e onde.
 */
import { executar } from '../cliente'
import { n, s, type L } from './base'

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

/** A leitura de Avigad e Sass 1997 de uma peça inscrita dos livros que a CSSL não tem (`leitura_do_corpus`, 01/01/2027). */
export interface LeituraDoCorpus {
  ref: string
  leitura: string
  he: string
  lingua: string | null
  pagina: number | null
  impressoes: number | null
  nota: { pt: string; original: string } | null
  /** A tradução deles, em português, com as palavras ligadas aos verbetes. */
  traducao: string | null
  palavras: { inicio: number; fim: number; glId: string }[]
}

export async function leituraDoCorpus(objeto: string): Promise<LeituraDoCorpus | null> {
  const [tem] = await executar<L>(`SELECT 1 AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'leitura_do_corpus'`)
  if (!tem) return null
  const [l] = await executar<L>(`SELECT * FROM main.leitura_do_corpus WHERE objeto = $objeto`, { $objeto: objeto })
  if (!l) return null
  const nota = s(l.nota)
  return {
    ref: s(l.ref)!,
    leitura: s(l.leitura)!,
    he: s(l.leitura_he)!,
    lingua: s(l.lingua),
    pagina: n(l.pagina),
    impressoes: n(l.impressoes),
    nota: nota ? { pt: nota, original: s(l.nota_o) ?? '' } : null,
    traducao: s(l.traducao),
    palavras: (JSON.parse(s(l.palavras) ?? '[]') as [number, number, string][]).map(([inicio, fim, glId]) => ({ inicio, fim, glId })),
  }
}
