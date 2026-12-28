/**
 * A linha «Inscrição» da peça que um livro descreve e o CSSL não tem (moedas, estelas, relevos; 26/12/2026): a leitura como o livro
 * a imprime, com a marca dele, e a língua e a escrita que ele diz. A língua leva ao parágrafo que o diz.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { InscricaoDoLivro } from '../banco/consultas/inscricoes'
import { rotaDoTrecho } from '../banco/rotasDaLeitura'
import { MarcaDaFonte } from '../cssl/NaPagina'
import { useMarcaDoLivro } from './MarcasDosLivros'
import '../cssl/NomesNaFicha.css'

/** «aramaico e grego»; deduzida do texto que o livro dá, sem que ele a diga: «egípcio (pelo texto)». */
export const textoDaLingua = (i: Pick<InscricaoDoLivro, 'linguas' | 'base'>): string =>
  (i.linguas.length > 1 ? `${i.linguas.slice(0, -1).join(', ')} e ${i.linguas.at(-1)}` : (i.linguas[0] ?? '')) + (i.base === 'leitura' ? ' (pelo texto)' : '')

/** O que vários livros dizem do mesmo jeito, uma vez só, com a marca de cada um. */
export interface InscricaoJunta extends InscricaoDoLivro {
  livros: string[]
}

const NAO_DITA = 'não determinada'
const semLingua = (i: InscricaoDoLivro): boolean => i.linguas.every((l) => l === NAO_DITA)
/** «alfabética semítica» é o que se diz quando o livro não diz qual; a de quem diz («aramaica») vale mais. */
const precisa = (e: string | null): number => (e === null ? 0 : e.includes('alfabética') ? 1 : 2)

/**
 * A mesma leitura na mesma língua, em vários livros, é uma linha só; e o livro que só traz a peça, sem leitura nem língua,
 * cala quando outro as dá (o óbolo MQ 040: quatro livros, uma linha).
 */
export function juntarInscricoes(inscricoes: readonly InscricaoDoLivro[]): InscricaoJunta[] {
  const juntas = new Map<string, InscricaoJunta>()
  for (const i of inscricoes) {
    const chave = `${i.leitura ?? ''}|${[...i.linguas].sort().join()}`
    const ja = juntas.get(chave)
    if (!ja) juntas.set(chave, { ...i, livros: [i.publicacao] })
    else {
      const melhor = precisa(i.escrita) > precisa(ja.escrita) ? { ...ja, publicacao: i.publicacao, escrita: i.escrita, base: i.base, trecho: i.trecho } : ja
      juntas.set(chave, { ...melhor, livros: ja.livros.includes(i.publicacao) ? ja.livros : [...ja.livros, i.publicacao] })
    }
  }
  const todas = [...juntas.values()]
  const comAlgo = todas.filter((i) => i.leitura !== null || !semLingua(i))
  return comAlgo.length > 0 ? comAlgo : todas
}

function Marcas({ livros }: { livros: readonly string[] }) {
  const marcaDoLivro = useMarcaDoLivro()
  return livros.map((l) => (
    <span key={l}>
      {' '}
      <MarcaDaFonte texto={marcaDoLivro(l)} />
    </span>
  ))
}

function UmaInscricao({ i }: { i: InscricaoJunta }) {
  const lingua = textoDaLingua(i)
  return (
    <span className="nome-inscricao">
      {i.leitura && (
        <span className="nome-leitura">
          <i className="nome-translit">{i.leitura}</i>
          <Marcas livros={i.livros} />
        </span>
      )}
      <small className="nome-lingua">
        Língua: {i.trecho ? <Link to={rotaDoTrecho(i.publicacao, i.trecho)}>{lingua}</Link> : lingua}
        {i.escrita && ` · escrita ${i.escrita}`}
        {!i.leitura && <Marcas livros={i.livros} />}
      </small>
    </span>
  )
}

export function linhasDasInscricoes(inscricoes: readonly InscricaoDoLivro[]): [string, ReactNode][] {
  if (inscricoes.length === 0) return []
  return [
    [
      'Inscrição',
      <span key="inscricao" className="nome-inscricao">
        {juntarInscricoes(inscricoes).map((i, k) => (
          <UmaInscricao key={k} i={i} />
        ))}
      </span>,
    ],
  ]
}
