import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { LinkComOrigem } from '../app/OrigemDosLinks'
import { substituirBandeja } from '../comparar/operacoes'
import { textoDaSubstituicao } from '../comparar/textos'
import { useBandeja } from '../comparar/useBandeja'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { Camada } from '../ui/Camada'
import { IconButton } from '../ui/IconButton'
import { useBreakpoint } from '../ui/useBreakpoint'
import './FolhaDePecas.css'

/** Uma peça da folha. `rota` null: o número citado que não existe no pacote. `esperando`: ainda se procura. */
export interface PecaDaFolha {
  chave: string
  /** O número do sistema («BM00021»); null na que não existe. */
  numero: string | null
  /** O número com que o livro a cita («437», «CAT95»). */
  citada: string
  rota: string | null
  /** A ref da miniatura e da comparação: o número do objeto do livro, ou o id do objeto do usuário. */
  ref: string | null
  miniatura: string | null
  semFigura?: boolean
  esperando?: boolean
}

interface Props {
  titulo: string
  pecas: readonly PecaDaFolha[]
  aoFechar: () => void
  /** O link que abriu a folha: o foco volta para ele. */
  devolverFoco: () => HTMLElement | null
}

/** Quantas peças entram de cada vez: um intervalo pode ter mais de cem («CAT1–119»), e cada uma busca a sua miniatura. */
const DE_CADA_VEZ = 36

/**
 * A folha com todas as peças de um intervalo citado, nas notas e nos textos dos livros (passo 2 do plano geral, opção A aprovada
 * em 23/12/2026): a figura primeiro, embaixo o número do sistema e o do livro; tocar na figura abre a peça. Celular: folha de
 * baixo; computador: diálogo (src/ui/Camada.tsx: foco preso, Esc e o fundo fecham, o foco volta ao link). As setas andam pelas
 * peças; Enter abre. O ícone de comparar TROCA a bandeja pelas peças citadas (as 4 primeiras; decisão 44) e abre Comparar, que diz
 * as que ficaram de fora e tem o «Desfazer».
 */
export function FolhaDePecas({ titulo, pecas, aoFechar, devolverFoco }: Props) {
  const computador = useBreakpoint() === 'computador'
  const esperando = pecas.some((p) => p.esperando)
  const existentes = pecas.filter((p) => p.rota !== null)
  const [ate, setAte] = useState(DE_CADA_VEZ)
  const fim = useRef<HTMLLIElement>(null)
  const falta = pecas.length > ate
  useEffect(() => {
    const el = fim.current
    if (!falta || !el) return
    if (typeof IntersectionObserver === 'undefined') {
      setAte(pecas.length)
      return
    }
    const obs = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setAte((n) => n + DE_CADA_VEZ), { rootMargin: '400px' })
    obs.observe(el)
    return () => obs.disconnect()
  }, [falta, ate, pecas.length])

  const navegar = useNavigate()
  const naBandeja = useBandeja().todos.length
  const [comparando, setComparando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const compararTodos = async () => {
    const nomes = new Map(existentes.map((p) => [p.ref!, p.numero!]))
    setComparando(true)
    setFalhou(false)
    try {
      const r = await substituirBandeja([...nomes.keys()])
      const aviso = textoDaSubstituicao(titulo, { entraram: r.entraram, deFora: r.deFora, tiradas: r.previa.filter((m) => !r.entraram.includes(m.ref)).length, igual: r.igual }, (ref) => nomes.get(ref) ?? ref)
      aoFechar()
      // O Desfazer vai no estado do histórico: sobrevive a recarregar a página (a tela lê de lá ao montar).
      const gravou = !r.igual && r.entraram.length > 0 && r.hlc !== null
      void navegar('/comparar', { state: gravou ? { aviso, desfazer: { previa: r.previa, entraram: r.entraram, hlc: r.hlc } } : { aviso } })
    } catch {
      setFalhou(true)
    } finally {
      setComparando(false)
    }
  }

  // As setas andam pelas peças da grade, também a partir da própria folha (que tem o foco ao abrir); Enter abre (é um link).
  const grade = useRef<HTMLUListElement>(null)
  const andar = useCallback((e: KeyboardEvent) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 'linha', ArrowUp: '-linha' }[e.key]
    if (passo === undefined) return
    const links = [...(grade.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])]
    if (links.length === 0) return
    e.preventDefault()
    const colunas = Math.max(1, links.filter((l) => l.offsetTop === links[0]!.offsetTop).length)
    const i = links.indexOf(document.activeElement as HTMLAnchorElement)
    const soma = passo === 'linha' ? (links[0]!.offsetTop === 0 ? 1 : colunas) : passo === '-linha' ? -(links[0]!.offsetTop === 0 ? 1 : colunas) : (passo as number)
    const j = i < 0 ? 0 : Math.max(0, Math.min(links.length - 1, i + soma))
    links[j]!.focus()
  }, [])

  return (
    // A folha vive num portal, mas o clique (também no fundo) sobe pela árvore do React até o bloco que a abriu (a nota abriria
    // a edição; a leitura, a hipótese): ele para aqui.
    <span className="folha-pecas-ancora" onClick={(e: MouseEvent) => e.stopPropagation()} onKeyDown={andar}>
      <Camada variante={computador ? 'dialogo' : 'folha'} rotulo={titulo} aoFechar={aoFechar} devolverFoco={devolverFoco} prefixo="folha-citacao">
        <div className="folha-pecas">
          <div className="folha-citacao-topo">
            <span className="folha-pecas-titulo">
              <h2 className="folha-citacao-titulo">{titulo}</h2>
              <span className="folha-pecas-quantas" aria-label={`${pecas.length} peças`}>
                {pecas.length}
              </span>
            </span>
            <span className="folha-pecas-acoes">
              {!esperando && existentes.length > 1 && (
                <span aria-busy={comparando || undefined}>
                  <IconButton icon="comparar" label="Comparar todos" onClick={() => void compararTodos()} />
                  {/* o que o ícone faz, para o leitor de tela; na tela, é a mensagem de Comparar que diz o que entrou e saiu */}
                  <span className="so-leitor">
                    {existentes.length > 4
                      ? 'Troca a comparação por estes objetos. Ela leva até 4: entram os 4 primeiros e o aviso diz quais ficaram de fora.'
                      : naBandeja > 0
                        ? 'Troca o que está na comparação por estes objetos. Dá para desfazer.'
                        : 'Põe estes objetos na comparação.'}
                  </span>
                </span>
              )}
              <IconButton icon="fechar" label="Fechar a lista" shortcut="Escape" shortcutLabel="Esc" onClick={aoFechar} />
            </span>
          </div>
          <p className="folha-pecas-apoio" aria-live="polite">
            {esperando ? 'Procurando os objetos…' : existentes.length < pecas.length ? `${existentes.length} de ${pecas.length} encontrados` : null}
          </p>
          {falhou && (
            <p className="folha-pecas-apoio" role="alert">
              Não foi possível guardar; tente de novo.
            </p>
          )}
          <ul ref={grade} className="folha-pecas-grade">
            {pecas.slice(0, ate).map((p) => (
              <li key={p.chave}>
                {p.rota ? (
                  <LinkComOrigem className="folha-pecas-peca" to={p.rota} onClick={aoFechar}>
                    <span className="folha-pecas-figura">
                      <MiniaturaDoObjeto numero={p.ref!} caminho={p.miniatura} alt="" semFigura={p.semFigura} />
                    </span>
                    <span className="folha-pecas-numero codigo">{p.numero}</span>
                    <span className="folha-pecas-citada">{p.citada}</span>
                  </LinkComOrigem>
                ) : (
                  <span className="folha-pecas-peca folha-pecas-ausente" aria-busy={p.esperando || undefined} title={p.esperando ? undefined : `Não encontrado: ${p.citada}`}>
                    <span className="folha-pecas-figura" aria-hidden="true" />
                    <span className="folha-pecas-citada">{p.citada}</span>
                    {!p.esperando && (
                      <span className="folha-pecas-citada">
                        não encontrado<sup aria-hidden="true" className="nota-ausente-marca">?</sup>
                      </span>
                    )}
                  </span>
                )}
              </li>
            ))}
            {falta && <li ref={fim} className="folha-pecas-fim" aria-hidden="true" />}
          </ul>
        </div>
      </Camada>
    </span>
  )
}
