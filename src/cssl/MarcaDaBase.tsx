/**
 * As bases de dados sempre na mesma caixa (usuário, 04/12/2026, 09:34: «They should all be the box [ONOM]… Standardize all
 * mentions to these databases in all app»): [CSSL], [PN], [ONOM] (e [SKC], a sua camada), com o nome inteiro na dica e para o
 * leitor de tela. `comMarcasDasBases` troca, num texto que vem do pacote, o nome por extenso de uma base pela caixa dela.
 */
import { Fragment, type ReactNode } from 'react'
import { MarcaDaFonte } from './NaPagina'

export const NOME_DA_BASE: Record<string, string> = {
  CSSL: 'Corpus of Stamp Seals from the Southern Levant',
  PN: 'Paleographic Networks',
  ONOM: 'Onomasticon.net',
  WSS: 'Avigad e Sass 1997, Corpus of West Semitic Stamp Seals',
}

/** A caixa de uma base: a sigla, e o nome inteiro na dica e para o leitor de tela. */
export function MarcaDaBase({ sigla }: { sigla: string }) {
  return <MarcaDaFonte texto={sigla} dica={NOME_DA_BASE[sigla]} />
}

const POR_EXTENSO: [RegExp, string][] = [
  [/Onomasticon(?:\.net)?/, 'ONOM'],
  [/Paleographic Networks/, 'PN'],
]

/** O texto com cada base por extenso trocada pela caixa dela (o separador « · » antes do nome sai). */
export function comMarcasDasBases(texto: string): ReactNode {
  const re = new RegExp(`\\s*·?\\s*(${POR_EXTENSO.map(([r]) => r.source).join('|')})`, 'g')
  const partes: ReactNode[] = []
  let desde = 0
  for (const m of texto.matchAll(re)) {
    partes.push(texto.slice(desde, m.index))
    const sigla = POR_EXTENSO.find(([r]) => r.test(m[1]!))![1]
    partes.push(
      <Fragment key={m.index}>
        {' '}
        <MarcaDaBase sigla={sigla} />
      </Fragment>,
    )
    desde = m.index! + m[0].length
  }
  partes.push(texto.slice(desde))
  return <>{partes}</>
}
