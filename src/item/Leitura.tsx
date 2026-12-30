import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { Link, useLocation } from 'react-router'
import { LinkComOrigem } from '../app/OrigemDosLinks'
import type { Ancora, Modalidade, Nivel, Termo } from '../banco/tipos'
import { eHipoteseSkc } from '../hipoteses/modelo'
import { useFormasEmUso } from '../glossario/doUsuario'
import { LinkDoIntervalo } from './LinkDoIntervalo'
import { ajustarDica } from './posicaoDaDica'
import { exibirTermo, type TermoExibido } from '../glossario/exibirTermo'
import { useFormasDoPacote } from '../glossario/formasDoPacote'
import { useTextoNaTela } from '../hipoteses/textosNaTela'
import { MarcadorDeNivel } from '../ui/MarcadorDeNivel'
import { usePodePassarOMouse } from '../ui/usePodePassarOMouse'
import { posicaoDaPrevia, type Retangulo } from './posicaoDaPrevia'
import { LerTudo } from '../ui/LerTudo'
import { temQuadro } from '../ui/quadro'
import { comLinhasDoLivro } from '../ui/linhasDoLivro'
import { TextoComQuadro } from '../ui/Quadro'
import { useBreakpoint } from '../ui/useBreakpoint'
import { semQuebraNoNumero } from '../leitura/rotulos'
import { partesDaFonte, ROTULO_DA_MODALIDADE, ROTULO_DO_NIVEL, type ResumoDaHipotese } from './rotulos'
import { Pedaco, TextoEmItalico } from '../texto/Italico'
import { LegendaDaLetra } from '../texto/LegendaDaLetra'
import { useLetraDoLivro } from '../texto/letraDoLivro'
import { chaveDoTermo, chavesDosTermos, montarTrechos, type ItemDaAncora, type LinkNoTexto, type ParteDaAncora, type Peca } from './trechos'
import { linguaDaObra, nomeDaLingua } from '../banco/linguas'
import './Leitura.css'

export type Idioma = 'pt' | 'de'

const SEM_LINKS: readonly LinkNoTexto[] = []
const SEM_ANCORAS: readonly Ancora[] = []

interface Props {
  /** "TESTE I: 2". */
  fonte: string
  publicacao: string
  /** Português; null quando ainda não há tradução. */
  texto: string | null
  /** O original, como impresso (na língua da obra: o alemão, o francês da MAQ, o inglês da KATZ). */
  original: string
  /** A língua do original (`passage.language`); sem ela, a da obra (`publicacao`; src/banco/linguas.ts). */
  lingua?: string
  termos: readonly Termo[]
  ancoras: readonly Ancora[]
  /** Links achados no texto português (citação → obra, número → item), em UTF-16. */
  links?: readonly LinkNoTexto[]
  idioma?: Idioma
  /** A hipótese aberta no painel: a âncora dela fica destacada. */
  hipoteseAtiva?: string | null
  /** Quem abre uma hipótese (para devolver o foco a ela ao fechar o painel). */
  aoAbrirHipotese?: (id: string, gatilho: HTMLElement) => void
  /**
   * O id do trecho (`PA-…`): o texto ganha `data-trecho-fonte` e `data-trecho-lingua`, e uma seleção nele pode virar
   * hipótese SKC (Tarefa 10, src/hipoteses/selecao.ts).
   */
  trechoId?: string
  /**
   * Do que cada hipótese fala (o termo em uso e o alvo): a prévia ao passar o mouse diz «Termo: … · sobre …». Sem ela, a
   * prévia fica sem essa linha.
   */
  resumoDaHipotese?: (id: string) => ResumoDaHipotese | null
  /** Outro parágrafo da mesma leitura (a peça lida em vários parágrafos do texto): a fonte já está no primeiro, e não se repete. */
  continua?: boolean
  /** Quem a põe já corta o texto comprido (as leituras de vários parágrafos, no celular). */
  semCorte?: boolean
  /** Embaixo do texto, na mesma leitura («Discutida em N seções» do mesmo livro, no celular). */
  depois?: ReactNode
  /** As âncoras das hipóteses SKC no ORIGINAL (`lingua: "de"`), desenhadas quando o original está à vista. */
  ancorasDoOriginal?: readonly Ancora[]
}

/**
 * A leitura de uma fonte (Item.dc.html): o rótulo da fonte na coluna da esquerda e o texto.
 * Em português, os termos são links finos ao verbete, os trechos de hipótese são pontilhados e
 * abrem o painel (`?hipotese=<id>`, trocando a entrada do histórico), e citações e números
 * levam à obra e ao item. Em alemão (`idioma="de"`), só o original, sem marcas.
 */
export function Leitura({ fonte, publicacao, texto, original, lingua: linguaDoTrecho, termos, ancoras, links = SEM_LINKS, idioma = 'pt', hipoteseAtiva = null, aoAbrirHipotese, trechoId, ancorasDoOriginal = SEM_ANCORAS, resumoDaHipotese, depois, continua = false, semCorte = false }: Props) {
  const { sigla, resto } = partesDaFonte(fonte, publicacao)
  const celular = useBreakpoint() === 'celular'
  const lingua = linguaDoTrecho ?? linguaDaObra(publicacao)
  const emPortugues = idioma === 'pt' && texto !== null
  // a citação inteira da hipótese aberta fica acesa em volta da palavra marcada (plano 5)
  const frase = useMemo(() => fraseAcesa(ancoras, hipoteseAtiva), [ancoras, hipoteseAtiva])
  const pecas = useMemo(() => (texto === null ? [] : montarTrechos(texto, { termos, ancoras, links, frase })), [texto, termos, ancoras, links, frase])
  // A forma em uso do usuário (Tarefa 11) aparece no lugar do termo só quando o trecho é o termo INTEIRO e está como o pacote
  // o escreve (`exibirTermo`: nada de flexões, nada de verbete com `pt_text`); senão o texto fica e a forma vai na dica. É só o
  // que se vê: o texto guardado, as posições (`data-b`, `data-b-fim`) e o registro do texto não mudam.
  const formas = useFormasEmUso()
  const doPacote = useFormasDoPacote()
  const inteiros = useMemo(() => (texto === null ? new Set<string>() : chavesDosTermos(texto, termos)), [texto, termos])
  const exibir = (glId: string, guardado: string, b: number): TermoExibido => {
    const forma = formas.get(glId)
    return forma !== undefined && inteiros.has(chaveDoTermo(b, b + guardado.length, glId)) ? exibirTermo(guardado, forma, doPacote?.get(glId)) : { texto: guardado, dica: null, nome: null, apoio: null }
  }
  const pecasDoOriginal = useMemo(() => (ancorasDoOriginal.length === 0 ? null : montarTrechos(original, { ancoras: ancorasDoOriginal })), [original, ancorasDoOriginal])
  // O texto guardado fica registrado: a âncora de uma hipótese SKC é calculada sobre ele (revisão 1, I7).
  useTextoNaTela(trechoId, 'pt', texto)
  useTextoNaTela(trechoId, 'de', original)
  // o negrito e o itálico do livro (passo 3b, nos números do quadro; desde 27/12/2026 também no texto, como na leitura do livro), nas duas línguas
  // o texto escrito em português (os artigos do usuário) leva só a letra do artigo, e não a lista de palavras estrangeiras
  const doArtigo = lingua === 'pt'
  const letra = useLetraDoLivro(trechoId, true)
  const comLetra = !doArtigo && temQuadro(original) && (emPortugues ? letra.pt : letra.original).length > 0

  return (
    <div className={continua ? 'leitura leitura-continua' : 'leitura'}>
      <div className={continua ? 'leitura-fonte so-leitor' : 'leitura-fonte'} data-testid="leitura-fonte">
        <span className={`leitura-sigla${sigla.length > 7 ? ' leitura-sigla-longa' : ''}`}>{sigla}</span>
        {resto && <span className="leitura-numero">{semQuebraNoNumero(resto)}</span>}
      </div>
      <div className="leitura-corpo">
        {idioma === 'pt' && texto === null && <p className="leitura-aviso">Sem tradução ainda; o original, em {nomeDaLingua(lingua)}.</p>}
        {/* No celular, um texto comprido começa cortado (22/12/2026); uma hipótese aberta que está nele o abre inteiro. */}
        <LerTudo
          altura={ALTURA_DO_COMECO}
          ativo={celular && !semCorte}
          mostra="[data-hipoteses]"
          aberto={hipoteseAtiva !== null && [...ancoras, ...ancorasDoOriginal].some((x) => x.hipoteseId === hipoteseAtiva)}
        >
          {emPortugues ? (
            <p className={comLinhasDoLivro('leitura-texto', trechoId)} lang="pt-BR" data-trecho-fonte={trechoId} data-trecho-lingua={trechoId ? 'pt' : undefined}>
              <TextoEmItalico texto={doArtigo ? null : texto} doLivro={letra.pt}>
              {temQuadro(texto) ? (
                <TextoComQuadro
                  pecas={comInicios(pecas)}
                  desenhar={(p, b) => <PecaDoTexto peca={p} b={b} ativa={hipoteseAtiva} aoAbrir={aoAbrirHipotese} exibir={exibir} resumoDaHipotese={resumoDaHipotese} />}
                />
              ) : (
                comInicios(pecas).map(([p, b], i) => (
                  <PecaDoTexto key={i} peca={p} b={b} ativa={hipoteseAtiva} aoAbrir={aoAbrirHipotese} exibir={exibir} resumoDaHipotese={resumoDaHipotese} />
                ))
              )}
              </TextoEmItalico>
            </p>
          ) : (
            // Sem âncoras, o original é um texto só: o próprio parágrafo diz que ele começa em 0 do texto guardado.
            <p className={comLinhasDoLivro('leitura-texto', trechoId)} lang={lingua} data-trecho-fonte={trechoId} data-trecho-lingua={trechoId ? 'de' : undefined} data-b={pecasDoOriginal || letra.original.length > 0 || temQuadro(original) ? undefined : 0}>
              {temQuadro(original) ? (
                <TextoEmItalico texto={null} doLivro={letra.original}>
                  <TextoComQuadro
                    pecas={comInicios(pecasDoOriginal ?? [{ tipo: 'texto', texto: original }])}
                    desenhar={(p, b) => <PecaDoTexto peca={p} b={b} ativa={hipoteseAtiva} aoAbrir={aoAbrirHipotese} />}
                  />
                </TextoEmItalico>
              ) : pecasDoOriginal || letra.original.length > 0 ? (
                <TextoEmItalico texto={null} doLivro={letra.original}>
                  {comInicios(pecasDoOriginal ?? [{ tipo: 'texto' as const, texto: original }]).map(([p, b], i) => (
                    <PecaDoTexto key={i} peca={p} b={b} ativa={hipoteseAtiva} aoAbrir={aoAbrirHipotese} />
                  ))}
                </TextoEmItalico>
              ) : (
                original
              )}
            </p>
          )}
          {comLetra && <LegendaDaLetra />}
        </LerTudo>
        {depois}
      </div>
    </div>
  )
}

/** O começo de uma leitura comprida no celular: umas dez linhas (16 px × 1,55). */
export const ALTURA_DO_COMECO = 248

/** O tamanho da peça no texto guardado (as peças, juntas, recompõem o texto). */
const tamanho = (p: Peca) => (p.tipo === 'ancora' ? p.partes.reduce((n, x) => n + x.texto.length, 0) : p.texto.length)

/** Cada peça com onde ela começa no texto guardado (UTF-16). */
export function comInicios(pecas: readonly Peca[]): [Peca, number][] {
  let b = 0
  return pecas.map((p) => {
    const inicio = b
    b += tamanho(p)
    return [p, inicio]
  })
}

/**
 * Uma peça do texto. Cada uma leva `data-b` (onde começa no texto GUARDADO) e os termos e links também `data-b-fim`
 * (indivisíveis): a seleção vira posições do texto guardado mesmo que o que aparece numa peça seja outro (a forma em uso
 * de um termo, Tarefa 11; revisão 1 da Tarefa 10, I7). Ver src/hipoteses/selecao.ts.
 */
export function PecaDoTexto(props: Parameters<typeof PecaSemRealce>[0]) {
  return props.peca.acesa ? (
    <span className="frase-acesa">
      <PecaSemRealce {...props} />
    </span>
  ) : (
    <PecaSemRealce {...props} />
  )
}

/** A citação inteira da hipótese aberta, quando ela está neste texto. */
export const fraseAcesa = (ancoras: readonly Ancora[], ativa: string | null) => (ativa === null ? null : (ancoras.find((a) => a.hipoteseId === ativa)?.frase ?? null))

function PecaSemRealce({
  peca,
  b,
  ativa,
  aoAbrir,
  exibir = (_glId, guardado) => ({ texto: guardado, dica: null, nome: null, apoio: null }),
  resumoDaHipotese,
}: {
  peca: Peca
  b: number
  ativa: string | null
  aoAbrir?: Props['aoAbrirHipotese']
  /** O que a peça de um termo mostra (a forma em uso, se há); a posição é sempre a do texto guardado. */
  exibir?: (glId: string, guardado: string, b: number) => TermoExibido
  resumoDaHipotese?: Props['resumoDaHipotese']
}) {
  switch (peca.tipo) {
    case 'texto':
      return (
        <span data-b={b}>
          <Pedaco texto={peca.texto} b={b} chamadas />
        </span>
      )
    case 'termo':
      return (
        <TermoNoTexto glId={peca.glId} guardado={peca.texto} b={b} exibir={exibir} />
      )
    case 'link':
      if (peca.intervalo) return <LinkDoIntervalo className="link-texto" texto={peca.texto} rotulo={peca.rotulo} intervalo={peca.intervalo} b={b} />
      return (
        <Link className="link-texto" to={peca.destino} aria-label={peca.rotulo} data-b={b} data-b-fim={b + peca.texto.length}>
          <Pedaco texto={peca.texto} b={b} />
        </Link>
      )
    case 'ancora':
      return <AncoraNoTexto peca={peca} b={b} ativa={ativa} aoAbrir={aoAbrir} exibir={exibir} resumoDaHipotese={resumoDaHipotese} />
  }
}

/** O foco veio do teclado (e não de um clique)? Onde o navegador não sabe responder, vale como sim. */
function focoVisivel(el: HTMLElement): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

const SEM_FORMA = (_glId: string, guardado: string): TermoExibido => ({ texto: guardado, dica: null, nome: null, apoio: null })

type PropsDaAncora = {
  peca: Extract<Peca, { tipo: 'ancora' }>
  b: number
  ativa: string | null
  aoAbrir?: Props['aoAbrirHipotese']
  exibir?: (glId: string, guardado: string, b: number) => TermoExibido
  resumoDaHipotese?: Props['resumoDaHipotese']
  /** Aonde o trecho leva (a figura da hipótese); sem ele, abre o painel nesta tela. */
  destino?: (id: string) => string
}

/**
 * O trecho de uma ou mais hipóteses no texto. As citações que se cruzam ou se tocam são um trecho só (decisão 116, a9;
 * `unirAncoras`, ./trechos.ts): com uma hipótese, `AncoraDeUma` (o link que abre a hipótese); com várias, `AncoraDeVarias`
 * (o trecho abre a prévia, que lista todas, cada uma com o seu link).
 *
 * Com `destino` (a página do §, segunda passada do GGG, q8), o trecho não abre painel nesta tela: leva à página da figura
 * com a hipótese aberta (`/item/<objeto>?hipotese=<id>`), com a origem (decisão 85), e entra no histórico. A prévia é a
 * mesma; a dica de clique diz aonde ele leva. O texto em volta precisa da classe `com-hipoteses` (a prévia se posiciona
 * em relação a ele).
 */
export function AncoraNoTexto(props: PropsDaAncora) {
  return props.peca.itens.length > 1 ? <AncoraDeVarias {...props} /> : <AncoraDeUma {...props} />
}

/** «pré-iconográfico, afirmada»: o nível e a certeza, para o leitor de tela. */
const notaDoNivel = (nivel: Nivel | null, modalidade: Modalidade | null) =>
  [nivel ? ROTULO_DO_NIVEL[nivel].toLowerCase() : 'sem nível', modalidade ? ROTULO_DA_MODALIDADE[modalidade] : null].filter(Boolean).join(', ')

/** As dicas dos termos marcados no trecho (a forma em uso, o texto do tradutor), cada uma uma vez. */
const dicasDasPartes = (partes: readonly [ParteDaAncora, number][], exibir: NonNullable<PropsDaAncora['exibir']>) => [
  ...new Set(partes.flatMap(([parte, pb]) => (parte.tipo === 'termo' ? [exibir(parte.glId, parte.texto, pb).dica] : [])).filter((d): d is string => d !== null)),
]

/** O texto do trecho: as partes (o termo, só marcado) com as posições no texto guardado. */
function PartesDoTrecho({ partes, exibir }: { partes: readonly [ParteDaAncora, number][]; exibir: NonNullable<PropsDaAncora['exibir']> }) {
  return (
    <>
      {partes.map(([parte, pb], i) =>
        parte.tipo === 'termo' ? (
          <TermoMarcado key={i} glId={parte.glId} guardado={parte.texto} b={pb} exibir={exibir} />
        ) : (
          <span key={i} data-b={pb}>
            <Pedaco texto={parte.texto} b={pb} chamadas />
          </span>
        ),
      )}
    </>
  )
}

/**
 * A Esc é da prévia enquanto ela está aberta: não fecha o painel nem chega às outras teclas (WCAG 1.4.13, dispensável).
 */
function useEscDaPrevia(aberta: boolean, aoDispensar: () => void) {
  const dispensar = useRef(aoDispensar)
  dispensar.current = aoDispensar
  useEffect(() => {
    if (!aberta) return
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      dispensar.current()
    }
    document.addEventListener('keydown', aoTeclar, true)
    return () => document.removeEventListener('keydown', aoTeclar, true)
  }, [aberta])
}

/**
 * O trecho de uma hipótese só (um link pontilhado que abre o painel). Em aparelhos com mouse, ao passar ou focar, abre a
 * prévia (decisão 35, PC-ItemNiveis.dc.html): uma caixa só, que também traz a dica do termo (forma em uso, texto do
 * tradutor), logo abaixo da linha do trecho. WCAG 1.4.13: dispensável com Esc (sem chegar ao painel), pairável (a caixa
 * é filha do link: o mouse pode ir até ela) e persistente enquanto o mouse ou o foco ficam. No toque nunca abre.
 */
function AncoraDeUma({ peca, b, ativa, aoAbrir, exibir = SEM_FORMA, resumoDaHipotese, destino }: PropsDaAncora) {
  const { pathname, state } = useLocation()
  const comMouse = usePodePassarOMouse()
  // Três coisas separadas (T17-C-22): o mouse em cima (com a altura em que entrou), o foco visível no trecho e a dispensa por Esc. A
  // prévia fica aberta enquanto UM dos dois ficar (WCAG 1.4.13, persistente): tirar o mouse com o foco ali não a fecha.
  const [pairando, setPairando] = useState<{ y: number } | null>(null)
  const [focado, setFocado] = useState(false)
  const [dispensada, setDispensada] = useState(false)
  const aberta = comMouse && (pairando !== null || focado) && !dispensada
  useEscDaPrevia(aberta, () => setDispensada(true))

  const sairDoMouse = () => {
    setPairando(null)
    if (!focado) setDispensada(false)
  }
  const sairDoFoco = () => {
    setFocado(false)
    if (pairando === null) setDispensada(false)
  }
  const id = peca.hipoteses[0]!
  const aberto = ativa !== null && peca.hipoteses.includes(ativa)
  const skc = eHipoteseSkc(id)
  const partes = partesComInicios(peca.partes, b)
  // na página do §: um link comum à figura (com a origem); na leitura: o painel desta tela, trocando a entrada do histórico
  const comoLink =
    destino === undefined
      ? { to: { pathname, search: `?hipotese=${encodeURIComponent(id)}` }, state, replace: true, 'aria-haspopup': 'dialog' as const, 'aria-expanded': aberto }
      : { to: destino(id) }
  const Elo = destino === undefined ? Link : LinkComOrigem
  return (
    <Elo
      className={`ancora${skc ? ' ancora-skc' : ''}${aberto ? ' ancora-ativa' : ''}`}
      {...comoLink}
      data-hipotese={id}
      data-hipoteses={peca.hipoteses.join(' ')}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => aoAbrir?.(id, e.currentTarget)}
      onMouseEnter={(e: MouseEvent<HTMLAnchorElement>) => {
        if (!comMouse) return
        // Entrar de novo rearma a prévia dispensada com Esc (o navegador não avisa a saída quando a caixa some debaixo do mouse).
        setDispensada(false)
        setPairando({ y: e.clientY })
      }}
      onMouseLeave={sairDoMouse}
      onFocus={(e: FocusEvent<HTMLAnchorElement>) => {
        e.currentTarget.querySelectorAll<HTMLElement>('.termo-marcado[data-tip]').forEach(ajustarDica)
        if (comMouse && focoVisivel(e.currentTarget)) setFocado(true)
      }}
      onBlur={sairDoFoco}
    >
      <PartesDoTrecho partes={partes} exibir={exibir} />
      <span className="so-leitor">{`, hipótese${skc ? ' SKC' : ''}: ${notaDoNivel(peca.nivel, peca.modalidade)}`}</span>
      {aberta && (
        <PreviaDaHipotese
          itens={peca.itens}
          resumo={(h) => resumoDaHipotese?.(h) ?? null}
          dicas={dicasDasPartes(partes, exibir)}
          y={pairando?.y ?? null}
          dica={destino === undefined ? 'Clique no trecho para fixar o painel' : 'Clique no trecho para abrir a figura'}
        />
      )}
    </Elo>
  )
}

/**
 * O trecho de várias hipóteses (citações que se cruzam ou se tocam; decisão 116, a9): uma marca só, que não leva a uma
 * hipótese, mas abre a prévia com TODAS, na ordem do texto, cada uma com o seu link (na página do §, a figura com aquela
 * hipótese aberta; na leitura, o painel dela). É um botão (não um link: a prévia tem links, e não se aninha um elemento
 * interativo em outro); a prévia vem logo depois dele, no mesmo grupo, e o Tab entra nela.
 *
 * O clique (ou o toque, ou Enter e espaço) abre a prévia e a deixa fixa; com mouse, passar por cima ou focar pelo teclado
 * também a mostra, como na hipótese só. Fecha com Esc (o foco volta ao trecho), com um toque fora ou quando o foco sai do
 * grupo; a caixa é pairável (filha do grupo).
 */
function AncoraDeVarias({ peca, b, ativa, aoAbrir, exibir = SEM_FORMA, resumoDaHipotese, destino }: PropsDaAncora) {
  const { pathname, state } = useLocation()
  const comMouse = usePodePassarOMouse()
  const idDaPrevia = useId()
  const grupo = useRef<HTMLSpanElement>(null)
  const gatilho = useRef<HTMLSpanElement>(null)
  const [pairando, setPairando] = useState<{ y: number } | null>(null)
  const [focado, setFocado] = useState(false)
  const [fixada, setFixada] = useState(false)
  const [dispensada, setDispensada] = useState(false)
  const aberta = (fixada || (comMouse && (pairando !== null || focado))) && !dispensada
  useEscDaPrevia(aberta, () => {
    setFixada(false)
    setDispensada(true)
    if (grupo.current?.contains(document.activeElement)) gatilho.current?.focus()
  })
  // fixa, um toque ou clique fora a fecha
  useEffect(() => {
    if (!fixada) return
    const aoTocar = (e: PointerEvent) => {
      if (!grupo.current?.contains(e.target as Node | null)) setFixada(false)
    }
    document.addEventListener('pointerdown', aoTocar)
    return () => document.removeEventListener('pointerdown', aoTocar)
  }, [fixada])

  const abrir = () => {
    setDispensada(false)
    setFixada(true)
  }
  // no toque e pelo teclado, o trecho abre e fecha a prévia fixa
  const alternar = () => {
    if (fixada) {
      setFixada(false)
      setDispensada(true)
    } else abrir()
  }
  const sairDoMouse = () => {
    setPairando(null)
    if (!focado && !fixada) setDispensada(false)
  }
  const aberto = ativa !== null && peca.hipoteses.includes(ativa)
  const skc = peca.hipoteses.some(eHipoteseSkc)
  const partes = partesComInicios(peca.partes, b)
  const notas = peca.itens.map((h) => `${eHipoteseSkc(h.hipoteseId) ? 'SKC, ' : ''}${notaDoNivel(h.nivel, h.modalidade)}`).join('; ')
  const Elo = destino === undefined ? Link : LinkComOrigem
  const linkDa = (h: string) =>
    destino === undefined
      ? { to: { pathname, search: `?hipotese=${encodeURIComponent(h)}` }, state, replace: true, 'aria-haspopup': 'dialog' as const }
      : { to: destino(h) }
  return (
    <span
      ref={grupo}
      className="ancora-grupo"
      onMouseEnter={(e: MouseEvent<HTMLSpanElement>) => {
        if (!comMouse) return
        setDispensada(false)
        setPairando({ y: e.clientY })
      }}
      onMouseLeave={sairDoMouse}
      onFocus={(e: FocusEvent<HTMLSpanElement>) => {
        if (e.target === gatilho.current) e.currentTarget.querySelectorAll<HTMLElement>('.termo-marcado[data-tip]').forEach(ajustarDica)
        if (comMouse && focoVisivel(e.target)) setFocado(true)
      }}
      onBlur={(e: FocusEvent<HTMLSpanElement>) => {
        if (grupo.current?.contains(e.relatedTarget as Node | null)) return
        setFocado(false)
        setFixada(false)
        if (pairando === null) setDispensada(false)
      }}
    >
      <span
        ref={gatilho}
        role="button"
        tabIndex={0}
        className={`ancora ancora-varias${skc ? ' ancora-skc' : ''}${aberto ? ' ancora-ativa' : ''}`}
        aria-expanded={aberta}
        aria-controls={aberta ? idDaPrevia : undefined}
        data-hipotese={peca.hipoteses[0]}
        data-hipoteses={peca.hipoteses.join(' ')}
        onClick={() => (comMouse ? abrir() : alternar())}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          alternar()
        }}
      >
        <PartesDoTrecho partes={partes} exibir={exibir} />
        <span className="so-leitor">{`, ${peca.itens.length} hipóteses: ${notas}`}</span>
      </span>
      {aberta && (
        <PreviaDaHipotese
          id={idDaPrevia}
          gatilho={gatilho}
          itens={peca.itens}
          resumo={(h) => resumoDaHipotese?.(h) ?? null}
          dicas={dicasDasPartes(partes, exibir)}
          y={pairando?.y ?? null}
          dica={destino === undefined ? 'Escolha a hipótese para abrir o painel' : 'Escolha a hipótese para abrir a figura'}
          linha={(h, conteudo) => (
            <Elo
              key={h}
              className={`ancora-previa-hipotese${ativa === h ? ' ancora-previa-hipotese-ativa' : ''}`}
              {...linkDa(h)}
              data-hipotese-da-previa={h}
              onClick={() => {
                if (gatilho.current) aoAbrir?.(h, gatilho.current)
                setFixada(false)
                setDispensada(true)
              }}
            >
              {conteudo}
            </Elo>
          )}
        />
      )}
    </span>
  )
}

/**
 * A caixa da prévia: para cada hipótese do trecho, na ordem do texto, o marcador do nível, «Nível · certeza» e «Termo: … ·
 * sobre …»; depois a dica do termo (se há) e a dica de clique. Fica logo abaixo da linha do trecho em que o mouse está (ou
 * acima, se embaixo não cabe na janela), dentro da coluna do parágrafo. Com uma hipótese é só visual (aria-hidden): o
 * leitor de tela já ouve o nível e a certeza na nota do link e a forma em uso no nome do termo. Com várias (`linha`), cada
 * hipótese é um link (`linha` o monta), e a caixa é um grupo que o leitor de tela e o Tab alcançam.
 */
function PreviaDaHipotese({
  id,
  gatilho,
  itens,
  resumo,
  dicas,
  y,
  dica,
  linha,
}: {
  id?: string
  /** O trecho, se não é o pai da caixa (o de várias hipóteses): a caixa fica junto da linha dele. */
  gatilho?: RefObject<HTMLElement | null>
  itens: readonly ItemDaAncora[]
  resumo: (id: string) => ResumoDaHipotese | null
  dicas: readonly string[]
  y: number | null
  /** A última linha: o que o clique faz. */
  dica: string
  /** Com várias hipóteses: o link de cada uma, em volta do conteúdo dela. */
  linha?: (id: string, conteudo: ReactNode) => ReactNode
}) {
  const caixa = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = caixa.current
    // o trecho de uma hipótese só é o pai da caixa (o link do react-router troca o ref a cada desenho: aqui ele ainda é null)
    const trecho = gatilho ? gatilho.current : el?.parentElement
    const pai = el?.closest<HTMLElement>('.leitura-texto, .com-hipoteses')
    if (!el || !trecho || !pai) return
    const posicionar = () => {
      const linhas = [...trecho.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
      const linhaDoTrecho: Retangulo | undefined = (y === null ? undefined : linhas.find((r) => y >= r.top - 1 && y <= r.bottom + 1)) ?? linhas[0]
      if (!linhaDoTrecho) return
      const { top, left } = posicaoDaPrevia({ linha: linhaDoTrecho, pai: pai.getBoundingClientRect(), caixa: { largura: el.offsetWidth, altura: el.offsetHeight }, alturaDaJanela: window.innerHeight })
      el.style.top = `${top}px`
      el.style.left = `${left}px`
    }
    posicionar()
    // Com a prévia aberta o parágrafo pode se reajustar (uma imagem ou a fonte carrega, a janela muda de tamanho, o mouse parado): a
    // caixa acompanha a linha do trecho (T17-C-21). Sem ResizeObserver (testes antigos), só a janela.
    window.addEventListener('resize', posicionar)
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(posicionar)
    observador?.observe(pai)
    return () => {
      window.removeEventListener('resize', posicionar)
      observador?.disconnect()
    }
  }, [y, gatilho])
  const conteudo = (h: ItemDaAncora) => {
    const r = resumo(h.hipoteseId)
    return (
      <>
        <span className="ancora-previa-nivel">
          <MarcadorDeNivel nivel={h.nivel} comTexto={false} />
          {[h.nivel ? ROTULO_DO_NIVEL[h.nivel] : 'Sem nível', h.modalidade ? ROTULO_DA_MODALIDADE[h.modalidade] : null].filter(Boolean).join(' · ')}
        </span>
        {r && (
          <span className="ancora-previa-sobre">
            {r.termo ? (
              <>
                Termo: <strong>{r.termo}</strong> · sobre {r.sobre}
              </>
            ) : (
              <>Sobre {r.sobre}</>
            )}
          </span>
        )}
      </>
    )
  }
  return (
    <span
      ref={caixa}
      id={id}
      className={`ancora-previa${linha ? ' ancora-previa-varias' : ''}`}
      aria-hidden={linha ? undefined : 'true'}
      role={linha ? 'group' : undefined}
      aria-label={linha ? `As ${itens.length} hipóteses deste trecho` : undefined}
      data-fora-do-texto=""
    >
      <span className="ancora-previa-caixa">
        {linha ? (
          <span className="ancora-previa-lista" role="list">
            {itens.map((h) => (
              <span key={h.hipoteseId} role="listitem" className="ancora-previa-item">
                {linha(h.hipoteseId, conteudo(h))}
              </span>
            ))}
          </span>
        ) : (
          itens.map((h) => <Fragment key={h.hipoteseId}>{conteudo(h)}</Fragment>)
        )}
        {dicas.map((d) => (
          <span key={d} className="ancora-previa-termo">
            {d}
          </span>
        ))}
        <span className="ancora-previa-dica">{dica}</span>
      </span>
    </span>
  )
}

interface PropsDoTermo {
  glId: string
  guardado: string
  b: number
  exibir: (glId: string, guardado: string, b: number) => TermoExibido
}

/** O link de um termo. A dica e o nome acessível dizem a forma em uso quando o texto não a mostra. */
function TermoNoTexto({ glId, guardado, b, exibir }: PropsDoTermo) {
  const { texto, dica, nome } = exibir(glId, guardado, b)
  return (
    <Link
      className={`termo${dica ? ' tip-start' : ''}`}
      to={`/verbete/${encodeURIComponent(glId)}`}
      aria-label={nome ?? undefined}
      data-tip={dica ?? undefined}
      onPointerEnter={dica ? (e) => ajustarDica(e.currentTarget) : undefined}
      onFocus={dica ? (e) => ajustarDica(e.currentTarget) : undefined}
      data-b={b}
      data-b-fim={b + guardado.length}
    >
      <Pedaco texto={guardado} b={b} mostrado={texto} />
    </Link>
  )
}

/** O termo dentro de uma âncora (não é um link à parte); a forma em uso vai para o leitor de tela (fora das posições) e a dica. */
function TermoMarcado({ glId, guardado, b, exibir }: PropsDoTermo) {
  const { texto, dica, apoio } = exibir(glId, guardado, b)
  return (
    <span className={`termo-marcado${dica ? ' tip-start' : ''}`} data-verbete={glId} data-tip={dica ?? undefined} data-b={b} data-b-fim={b + guardado.length} onPointerEnter={dica ? (e) => ajustarDica(e.currentTarget) : undefined}>
      <Pedaco texto={guardado} b={b} mostrado={texto} />
      {apoio && <span className="so-leitor">{`, ${apoio}`}</span>}
    </span>
  )
}

function partesComInicios<T extends { texto: string }>(partes: readonly T[], b: number): [T, number][] {
  let pos = b
  return partes.map((p) => {
    const inicio = pos
    pos += p.texto.length
    return [p, inicio]
  })
}
