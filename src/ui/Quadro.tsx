import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { blocosDoTexto, type Celula } from './quadro'
import './Quadro.css'

/** O rótulo comprido («Decoração, elementos») quebra em linhas, para a coluna do valor caber no celular; o curto («l. 4») não. */
const ROTULO_COMPRIDO = 12
const comprido = <P extends { tipo: string; texto?: string }>(c: Celula<P> | undefined) => (c ?? []).reduce((n, f) => n + (f.peca.texto?.length ?? ROTULO_COMPRIDO), 0) > ROTULO_COMPRIDO

/** O quadro só de números e sinais (contagens, medidas): as colunas ficam na largura do que trazem, e cabem mais delas no celular. */
const CELULA_CURTA = 9
const curtas = <P extends { tipo: string; texto?: string }>(linhas: readonly (readonly (Celula<P> | undefined)[])[]) =>
  linhas.every((l) => l.slice(1).every((c) => (c ?? []).reduce((n, f) => n + (f.peca.texto?.length ?? CELULA_CURTA + 1), 0) <= CELULA_CURTA))

/** O quadro de texto (três colunas ou mais, alguma célula com frases): as colunas não se espremem no celular, e a caixa rola de lado. */
const CELULA_DE_TEXTO = 60
const LETRAS_DO_ROTULO = 20
const tamanho = <P extends { tipo: string; texto?: string }>(c: Celula<P> | undefined) => (c ?? []).reduce((n, f) => n + (f.peca.texto?.length ?? 1), 0)

const comFrases = <P extends { tipo: string; texto?: string }>(linhas: readonly (readonly (Celula<P> | undefined)[])[]) => linhas.some((l) => l.length > 2 && l.slice(1).some((c) => tamanho(c) > CELULA_DE_TEXTO))

/**
 * As colunas só de números e sinais num quadro que tem frases («Peso (g)», «Eixo (h)», no catálogo das moedas de Wyssmann): ficam na largura
 * do que trazem. Se sobra uma só coluna com frases, ela cabe no celular, e a caixa não rola.
 */
const colunasCurtas = <P extends { tipo: string; texto?: string }>(linhas: readonly (readonly (Celula<P> | undefined)[])[], colunas: number): ReadonlySet<number> =>
  comFrases(linhas) ? new Set(Array.from({ length: colunas - 1 }, (_, k) => k + 1).filter((k) => linhas.every((l) => tamanho(l[k]) <= CELULA_CURTA))) : new Set()

const deTexto = <P extends { tipo: string; texto?: string }>(linhas: readonly (readonly (Celula<P> | undefined)[])[], colunas: number) => comFrases(linhas) && colunas - 1 - colunasCurtas(linhas, colunas).size > 1

/** A caixa do quadro: enquanto houver coluna escondida à direita, a borda se esfuma (o sinal de que ali se rola de lado). */
function CaixaDoQuadro({ larga, children }: { larga: boolean; children: ReactNode }) {
  const caixa = useRef<HTMLSpanElement>(null)
  const [continua, setContinua] = useState(false)
  useEffect(() => {
    const el = caixa.current
    if (!el || !larga) return
    const ver = () => setContinua(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
    ver()
    el.addEventListener('scroll', ver, { passive: true })
    const tamanho = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(ver)
    tamanho?.observe(el)
    return () => {
      el.removeEventListener('scroll', ver)
      tamanho?.disconnect()
    }
  }, [larga])
  return (
    <span ref={caixa} className={`quadro-caixa${continua ? ' quadro-continua' : ''}`} tabIndex={larga ? 0 : undefined} role={larga ? 'group' : undefined} aria-label={larga ? 'Quadro' : undefined}>
      {children}
    </span>
  )
}

/**
 * O texto de um trecho com quadro (./quadro.ts): cada linha solta num parágrafo e cada quadro numa tabela, com `desenhar` para
 * cada pedaço (o mesmo desenho das peças do texto corrido). No celular, a tabela larga rola de lado dentro da própria caixa.
 */
export function TextoComQuadro<P extends { tipo: string; texto?: string }>({ pecas, desenhar }: { pecas: readonly (readonly [P, number])[]; desenhar: (peca: P, b: number) => ReactNode }) {
  const conteudo = (c: Celula<P> | undefined) => c?.map((f) => <Fragment key={f.b}>{desenhar(f.peca, f.b)}</Fragment>)
  return (
    <>
      {blocosDoTexto(pecas).map((bloco, i) => {
        const estreitas = bloco.tipo === 'linha' ? null : colunasCurtas(bloco.linhas, bloco.colunas)
        const umaDeTexto = estreitas !== null && estreitas.size > 0 && bloco.tipo !== 'linha' && !deTexto(bloco.linhas, bloco.colunas)
        return bloco.tipo === 'linha' ? (
          <span key={i} className="quadro-linha">
            {conteudo(bloco.fatias)}
          </span>
        ) : (
          <CaixaDoQuadro key={i} larga={(bloco.colunas > 3 && !umaDeTexto) || deTexto(bloco.linhas, bloco.colunas)}>
            <span role="table" className={`quadro quadro-${Math.min(bloco.colunas, 9)}${bloco.colunas === 2 && bloco.linhas.some((l) => comprido(l[0])) ? ' quadro-rotulos-compridos' : ''}${bloco.colunas > 3 && curtas(bloco.linhas) ? ' quadro-de-numeros' : ''}${deTexto(bloco.linhas, bloco.colunas) ? ' quadro-de-texto' : ''}${bloco.colunas > 2 && bloco.linhas.some((l) => tamanho(l[0]) > LETRAS_DO_ROTULO) ? ' quadro-rotulos-quebram' : ''}`}>
              {bloco.cabecalho && (
                <span role="row" className="quadro-tr">
                  {Array.from({ length: bloco.colunas }, (_, k) => (
                    <span key={k} role="columnheader" className={estreitas?.has(k) ? 'quadro-th quadro-curta' : 'quadro-th'}>
                      {conteudo(bloco.cabecalho![k])}
                    </span>
                  ))}
                </span>
              )}
              {bloco.linhas.map((linha, j) => (
                <span key={j} role="row" className="quadro-tr">
                  {Array.from({ length: bloco.colunas }, (_, k) => (
                    // `dir="auto"`: a célula em hebraico («[גבען . גד]ר») lê-se da direita, com os colchetes no lugar
                    <span key={k} role={k === 0 ? 'rowheader' : 'cell'} dir="auto" className={k === 0 ? 'quadro-td quadro-rotulo' : estreitas?.has(k) ? 'quadro-td quadro-curta' : 'quadro-td'}>
                      {conteudo(linha[k])}
                    </span>
                  ))}
                </span>
              ))}
            </span>
          </CaixaDoQuadro>
        )
      })}
    </>
  )
}
