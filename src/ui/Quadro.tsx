import { Fragment, type ReactNode } from 'react'
import { blocosDoTexto, type Celula } from './quadro'
import './Quadro.css'

/**
 * O texto de um trecho com quadro (./quadro.ts): cada linha solta num parágrafo e cada quadro numa tabela, com `desenhar` para
 * cada pedaço (o mesmo desenho das peças do texto corrido). No celular, a tabela larga rola de lado dentro da própria caixa.
 */
export function TextoComQuadro<P extends { tipo: string; texto?: string }>({ pecas, desenhar }: { pecas: readonly (readonly [P, number])[]; desenhar: (peca: P, b: number) => ReactNode }) {
  const conteudo = (c: Celula<P> | undefined) => c?.map((f) => <Fragment key={f.b}>{desenhar(f.peca, f.b)}</Fragment>)
  return (
    <>
      {blocosDoTexto(pecas).map((bloco, i) =>
        bloco.tipo === 'linha' ? (
          <span key={i} className="quadro-linha">
            {conteudo(bloco.fatias)}
          </span>
        ) : (
          <span key={i} className="quadro-caixa" tabIndex={bloco.colunas > 3 ? 0 : undefined} role={bloco.colunas > 3 ? 'group' : undefined} aria-label={bloco.colunas > 3 ? 'Quadro' : undefined}>
            <span role="table" className={`quadro quadro-${Math.min(bloco.colunas, 9)}`}>
              {bloco.cabecalho && (
                <span role="row" className="quadro-tr">
                  {Array.from({ length: bloco.colunas }, (_, k) => (
                    <span key={k} role="columnheader" className="quadro-th">
                      {conteudo(bloco.cabecalho![k])}
                    </span>
                  ))}
                </span>
              )}
              {bloco.linhas.map((linha, j) => (
                <span key={j} role="row" className="quadro-tr">
                  {Array.from({ length: bloco.colunas }, (_, k) => (
                    <span key={k} role={k === 0 ? 'rowheader' : 'cell'} className={k === 0 ? 'quadro-td quadro-rotulo' : 'quadro-td'}>
                      {conteudo(linha[k])}
                    </span>
                  ))}
                </span>
              ))}
            </span>
          </span>
        ),
      )}
    </>
  )
}
