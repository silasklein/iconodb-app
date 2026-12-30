import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './LerTudo.css'

/**
 * Um texto comprido começa cortado, com «Ler tudo» embaixo (22/12/2026). `altura`: quantos pixels ficam à vista; o corte só
 * vale quando sobra bem mais que isso (um corte de duas linhas não ajuda ninguém). O texto inteiro está sempre na página: a
 * busca do navegador e o leitor de tela o leem cortado ou não. Um foco dentro do que está cortado (um link, uma âncora) abre.
 * `mostra`: o que tem de ficar à vista (a frase sobre a peça, num parágrafo que só chega a ela no fim): se está depois do corte, a
 * janela começa uma linha antes dele (30/12/2026).
 */
export function LerTudo({ altura, ativo = true, aberto: forcado = false, mostra, children }: { altura: number; ativo?: boolean; aberto?: boolean; mostra?: string; children: ReactNode }) {
  const corpo = useRef<HTMLDivElement>(null)
  const [aberto, setAberto] = useState(false)
  const [comprido, setComprido] = useState(false)
  const id = useId()
  useLayoutEffect(() => {
    const el = corpo.current
    if (!el || !ativo) return
    const medir = () => setComprido(el.scrollHeight > altura * 1.35)
    medir()
    if (typeof ResizeObserver === 'undefined') return
    // o miolo, não a caixa: a caixa cortada tem sempre a mesma altura
    const olho = new ResizeObserver(medir)
    olho.observe(el.firstElementChild ?? el)
    return () => olho.disconnect()
  }, [altura, ativo])
  // aberto de fora uma vez (uma hipótese aberta no texto), fica aberto: fechar o painel não encolhe o texto debaixo do dedo
  if (forcado && !aberto) setAberto(true)
  const cortado = ativo && comprido && !aberto && !forcado
  const [adiante, setAdiante] = useState(false)
  useLayoutEffect(() => {
    const el = corpo.current
    const alvo = cortado && mostra ? el?.querySelector(mostra) : null
    if (!el || !alvo) return setAdiante(false)
    const linha = parseFloat(getComputedStyle(alvo).lineHeight) || 25
    const onde = alvo.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
    const longe = onde > altura - 2 * linha
    el.scrollTop = longe ? Math.floor(onde / linha - 1) * linha : 0
    setAdiante(longe)
  }, [cortado, mostra, altura])
  return (
    <>
      <div
        ref={corpo}
        id={id}
        className={cortado ? (adiante ? 'ler-tudo-cortado ler-tudo-adiante' : 'ler-tudo-cortado') : undefined}
        style={cortado ? { maxHeight: altura } : undefined}
        // um trecho com várias hipóteses abre a lista delas ali mesmo: a caixa cortada a esconderia
        onClickCapture={cortado ? (e) => (e.target as Element).closest('button') && setAberto(true) : undefined}
        onFocus={
          cortado
            ? (e) => {
                const caixa = corpo.current
                if (caixa && e.target.getBoundingClientRect().bottom > caixa.getBoundingClientRect().bottom) setAberto(true)
              }
            : undefined
        }
      >
        <div>{children}</div>
      </div>
      {cortado && (
        <button type="button" className="ler-tudo-botao" aria-expanded={false} aria-controls={id} onClick={() => setAberto(true)}>
          Ler tudo
        </button>
      )}
    </>
  )
}
