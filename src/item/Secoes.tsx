import { abreviarComLinks } from '../leitura/abreviaturas'
import { Fragment, useId, type MouseEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { Ancora, CampoDoCatalogo, Hipotese, ItemDetalhe, Nivel } from '../banco/tipos'
import { formatarLocalizador } from '../banco/referencias'
import { NIVEIS } from '../banco/tipos'
import { Icon } from '../ui/Icon'
import { MarcadorDeNivel, TEXTO_DO_NIVEL } from '../ui/MarcadorDeNivel'
import { useSanfona } from '../ui/sanfonas'
import { SinalDeCerteza } from '../ui/SinalDeCerteza'
import { useFormasEmUso, useNomeVivo } from '../glossario/doUsuario'
import { exibirTermo } from '../glossario/exibirTermo'
import { useFormasDoPacote } from '../glossario/formasDoPacote'
import { ROTULO_DO_CAMPO } from '../leitura/rotulos'
import { useMarcaDoLivro } from './MarcasDosLivros'
import type { PorNivel } from '../hipoteses/doUsuario'
import { nomeDaHipoteseSkc, type HipoteseSkc } from '../hipoteses/modelo'
import { Pedaco, TextoEmItalico } from '../texto/Italico'
import type { Idioma } from './Leitura'
import { useComCitacoes, useComTodasAsCitacoes } from './CitacoesNoTexto'
import { LinkDoIntervalo } from './LinkDoIntervalo'
import { ajustarDica } from './posicaoDaDica'
import { complementoDaHipotese, LEGENDA_CURTA, LINHA_DO_NIVEL, nomeDaHipotese, ROTULO_DA_MODALIDADE, ROTULO_DO_NIVEL, sobreDaHipotese, temAncora, trechoDaHipotese } from './rotulos'
import { chaveDoTermo, chavesDosTermos, montarTrechos, type LinkNoTexto, type Peca, type PecaDeAncora } from './trechos'
import { LINGUA_PADRAO } from '../banco/linguas'
import './Secoes.css'

interface PropsDaSecao {
  id: string
  titulo: string
  contagem?: string | number | null
  aberta: boolean
  aoAlternar: () => void
  children: ReactNode
}

/** Uma seção recolhível (Item.dc.html): o título é um botão com aria-expanded; aberta, vira uma região. */
export function Secao({ id, titulo, contagem, aberta, aoAlternar, children }: PropsDaSecao) {
  return (
    <section className="secao" id={`secao-${id}`}>
      <h2 className="secao-titulo">
        <button type="button" aria-expanded={aberta} aria-controls={aberta ? `secao-${id}-corpo` : undefined} onClick={aoAlternar}>
          <span>{titulo}</span>
          <span className="secao-meta">
            {contagem !== null && contagem !== undefined && contagem !== '' && <span className="codigo">{contagem}</span>}
            <Icon name={aberta ? 'recolher' : 'expandir'} size={18} />
          </span>
        </button>
      </h2>
      {aberta && (
        <div className="secao-corpo" id={`secao-${id}-corpo`} role="region" aria-label={titulo}>
          {children}
        </div>
      )}
    </section>
  )
}

const SEM_SKC: PorNivel = { pre_iconographic: [], iconographic: [], iconological: [], semNivel: [] }

/**
 * As hipóteses iguais numa linha só (auditoria de UI de 04/12/2026, O-1; 28/12/2026: também quando o mesmo livro a diz em vários trechos, quando a diz
 * da peça e do tipo dela, e quando um livro a põe num elemento e o outro na peça inteira). Iguais: o mesmo termo (o verbete; sem ele, o nome) e o mesmo
 * elemento. A certeza da linha é a da principal; a fonte que a diz com outra certeza leva o seu sinal ao lado da marca, e o painel, em cada trecho.
 */
export interface GrupoDeHipoteses {
  /** A que a linha abre: a da própria peça antes da do tipo; entre essas, a mais certa e, então, a que tem trecho no texto em português. */
  principal: Hipotese
  todas: Hipotese[]
  /** As fontes, sem repetir, na ordem em que aparecem («IPIAO», «GGG», «CSSL»). */
  fontes: string[]
}
const termoDaHipotese = (h: Hipotese) =>
  [h.termos[0]?.glId ?? nomeDaHipotese(h).toLocaleLowerCase('pt'), complementoDaHipotese(h)?.glId ?? '', questionada(h) ? 'questionada' : ''].join('|')
const elementoDaHipotese = (h: Hipotese) => (h.alvo.rotulo ?? '').toLocaleLowerCase('pt')
const CERTEZA: Record<Hipotese['modalidade'], number> = { asserted: 3, probable: 2, possible: 1, questioned: 0 }
const pesoDaHipotese = (h: Hipotese) => (h.doTipo ? 0 : 10) + CERTEZA[h.modalidade] * 2 + (temAncora(h) ? 1 : 0)
const maisForte = (a: Hipotese, b: Hipotese) => (pesoDaHipotese(b) > pesoDaHipotese(a) ? b : a)
const juntarNoGrupo = (g: GrupoDeHipoteses, hs: readonly Hipotese[]) => {
  for (const h of hs) {
    g.todas.push(h)
    if (h.publicacao && !g.fontes.includes(h.publicacao)) g.fontes.push(h.publicacao)
    g.principal = maisForte(g.principal, h)
  }
}
export function agruparHipoteses(hs: readonly Hipotese[]): GrupoDeHipoteses[] {
  // termo → elemento → grupo; o Map guarda a ordem do texto
  const porTermo = new Map<string, Map<string, GrupoDeHipoteses>>()
  const ordem: GrupoDeHipoteses[] = []
  for (const h of hs) {
    const termo = termoDaHipotese(h)
    const elemento = elementoDaHipotese(h)
    let elementos = porTermo.get(termo)
    if (!elementos) porTermo.set(termo, (elementos = new Map()))
    const g = elementos.get(elemento)
    if (g) juntarNoGrupo(g, [h])
    else {
      const novo: GrupoDeHipoteses = { principal: h, todas: [h], fontes: h.publicacao ? [h.publicacao] : [] }
      elementos.set(elemento, novo)
      ordem.push(novo)
    }
  }
  // A da peça inteira é a mesma da do único elemento que a tem; com dois elementos («Hathor» à esquerda e à direita), cada uma fica na sua linha.
  const saem = new Set<GrupoDeHipoteses>()
  for (const elementos of porTermo.values()) {
    const inteira = elementos.get('')
    if (!inteira || elementos.size !== 2) continue
    const doElemento = [...elementos.values()].find((g) => g !== inteira)!
    const [fica, sai] = ordem.indexOf(inteira) < ordem.indexOf(doElemento) ? [inteira, doElemento] : [doElemento, inteira]
    juntarNoGrupo(fica, sai.todas)
    saem.add(sai)
  }
  return ordem.filter((g) => !saem.has(g))
}
/** A certeza com que a fonte `f` diz a hipótese da linha (a da mais forte dela). */
const certezaDaFonte = (g: GrupoDeHipoteses, f: string): Hipotese['modalidade'] => g.todas.filter((h) => h.publicacao === f).reduce(maisForte).modalidade
/** As fontes que dizem a hipótese com outra certeza que a da linha: o sinal vai para junto de cada marca. */
const certezasDasFontes = (g: GrupoDeHipoteses): Record<string, Hipotese['modalidade']> | null => {
  const c = Object.fromEntries(g.fontes.map((f) => [f, certezaDaFonte(g, f)]))
  return new Set(Object.values(c)).size > 1 ? c : null
}
/** O alvo da linha: o elemento, quando algum livro o diz. */
const alvoDoGrupo = (g: GrupoDeHipoteses): string => sobreDaHipotese(g.todas.find((h) => h.alvo.rotulo) ?? g.principal)
/**
 * As hipóteses que o texto desta peça diz de outras («wie Nr. 3–5»), uma linha para cada termo e nível, com todas as peças dela (28/12/2026): antes o
 * mesmo termo vinha uma vez para cada peça.
 */
export function agruparOutras(hs: readonly Hipotese[]): GrupoDeHipoteses[] {
  const porChave = new Map<string, GrupoDeHipoteses>()
  for (const h of hs) {
    const chave = [h.nivel, termoDaHipotese(h), elementoDaHipotese(h), h.modalidade].join('|')
    const g = porChave.get(chave)
    if (g) g.todas.push(h)
    else porChave.set(chave, { principal: h, todas: [h], fontes: h.publicacao ? [h.publicacao] : [] })
  }
  return [...porChave.values()]
}
/** As outras hipóteses da linha de `id` (as iguais, de outros trechos, de outras fontes ou de outras peças), para o painel. */
export function irmasDaHipotese(item: Pick<ItemDetalhe, 'hipotesesPorNivel'> & Partial<Pick<ItemDetalhe, 'outrasHipoteses'>>, id: string): Hipotese[] {
  const grupos = [...NIVEIS.flatMap((n) => agruparHipoteses(item.hipotesesPorNivel[n])), ...agruparOutras(item.outrasHipoteses ?? [])]
  return grupos.find((g) => g.todas.some((h) => h.id === id))?.todas.filter((h) => h.id !== id) ?? []
}

/** Quantos trechos diferentes dizem o que a linha diz; 1 (nada a mostrar) quando é um por fonte: as marcas já o dizem. */
const trechosDoGrupo = (g: GrupoDeHipoteses) => {
  const n = new Set(g.todas.map(trechoDaHipotese)).size
  return n > Math.max(1, g.fontes.length) ? n : 1
}

type HipotesesDoObjeto = Pick<ItemDetalhe, 'hipotesesPorNivel'>
/**
 * As questionadas pela fonte (22/12/2026) ficam fora dos níveis e das contagens, num grupo próprio no fim: a fonte cita a
 * leitura para dizer que ela não se sustenta.
 */
const questionada = (h: { modalidade: Hipotese['modalidade'] | HipoteseSkc['modalidade'] }) => h.modalidade === 'questioned'

/** Quantas linhas (do livro, já juntas as iguais, e SKC) há em cada nível, sem as questionadas pela fonte. */
export const contarPorNivel = (item: HipotesesDoObjeto | null | undefined, skc: PorNivel = SEM_SKC): Record<Nivel | 'semNivel', number> => {
  const no = (n: Nivel) => (item ? agruparHipoteses(item.hipotesesPorNivel[n].filter((h) => !questionada(h))).length : 0) + skc[n].filter((h) => !questionada(h)).length
  return { pre_iconographic: no('pre_iconographic'), iconographic: no('iconographic'), iconological: no('iconological'), semNivel: skc.semNivel.filter((h) => !questionada(h)).length }
}

const haQuestionadas = (item: HipotesesDoObjeto, skc: PorNivel) => [...NIVEIS.flatMap((n) => [...item.hipotesesPorNivel[n], ...skc[n]]), ...skc.semNivel].some(questionada)

/** A contagem da seção: as linhas dos níveis; null (nenhum número, a seção continua) quando só há questionadas. */
export const contarHipoteses = (item: HipotesesDoObjeto, skc: PorNivel = SEM_SKC): number | null => {
  const n = Object.values(contarPorNivel(item, skc)).reduce((a, b) => a + b, 0)
  return n === 0 && haQuestionadas(item, skc) ? null : n
}

/**
 * Uma parte de "Hipóteses por nível": o nível (com marcador e linha explicativa), ou um grupo sem nível. A coluna do
 * marcador existe sempre (vazia, sem nível), para os títulos ficarem na mesma vertical. O marcador do título não diz o nível
 * ao leitor de tela: o nome está escrito ao lado, e a região e o título já o dizem.
 */
function BlocoDoNivel({ titulo, nivel, quantas, children }: { titulo: string; nivel?: Nivel; quantas: number; children: ReactNode }) {
  const id = useId()
  return (
    <section className="hipoteses-nivel" aria-labelledby={id}>
      <div className="nivel-cabeca">
        {nivel ? <MarcadorDeNivel nivel={nivel} tamanho="titulo" comTexto={false} /> : <span aria-hidden="true" />}
        <div className="nivel-titulos">
          <h3 id={id}>{titulo}</h3>
          {nivel && <p className="nivel-explica">{LINHA_DO_NIVEL[nivel]}</p>}
        </div>
        {/* O número é só visual; o leitor de tela ouve «2 hipóteses» (um aria-label num span não vale: o papel genérico não tem nome). */}
        <span className="nivel-contagem codigo">
          <span aria-hidden="true">{quantas}</span>
          <span className="so-leitor">{`${quantas} ${quantas === 1 ? 'hipótese' : 'hipóteses'}`}</span>
        </span>
      </div>
      <div className="nivel-linhas">{children}</div>
    </section>
  )
}

/** Os sinais da legenda, na ordem da certeza. */
const SINAIS = ['probable', 'possible', 'questioned'] as const

/**
 * A legenda, uma vez por seção, depois de «Registrar hipótese» (decisão 52): os níveis numa linha («■□□ vê · ■■□ significa · ■■■
 * cultura») e, embaixo, os sinais da dúvida (22/12/2026), igual no celular e no computador. O nome inteiro de cada nível está no
 * título do bloco dele; aqui, só o leitor de tela o ouve.
 */
function LegendaDosNiveis() {
  return (
    <div className="nivel-legenda" role="group" aria-label="Legenda dos níveis e dos sinais">
      <div className="nivel-legenda-linha">
        {NIVEIS.map((n) => (
          <span key={n} className="nivel-legenda-item">
            <MarcadorDeNivel nivel={n} tamanho="linha" comTexto={false} />
            <span aria-hidden="true">{LEGENDA_CURTA[n]}</span>
            <span className="so-leitor">{`${ROTULO_DO_NIVEL[n]}, ${LINHA_DO_NIVEL[n].toLowerCase()}`}</span>
          </span>
        ))}
      </div>
      <div className="nivel-legenda-linha">
        {SINAIS.map((c) => (
          <span key={c} className="nivel-legenda-item">
            <SinalDeCerteza certeza={c} comTexto={false} />
            {ROTULO_DA_MODALIDADE[c]}
          </span>
        ))}
      </div>
      <p>Linha sem sinal: hipótese afirmada pela fonte.</p>
    </div>
  )
}

/** As questionadas pela fonte, embaixo dos níveis (22/12/2026): uma linha que abre e fecha, com a contagem delas. */
function Questionadas({ quantas, children }: { quantas: number; children: ReactNode }) {
  const [aberta, alternar] = useSanfona('item:questionadas', true)
  const corpo = useId()
  return (
    <section className="hipoteses-questionadas" aria-label="Hipóteses questionadas pela fonte">
      <h3>
        <button type="button" aria-expanded={aberta} aria-controls={corpo} onClick={alternar}>
          <SinalDeCerteza certeza="questioned" comTexto={false} />
          <span>Questionadas pela fonte</span>
          <span className="codigo">{quantas}</span>
          <Icon name={aberta ? 'recolher' : 'expandir'} size={16} />
        </button>
      </h3>
      <div id={corpo} hidden={!aberta}>
        {children}
      </div>
    </section>
  )
}

/**
 * As linhas de "Hipóteses por nível" (decisão 35): cada nível é um bloco, com o marcador ■□□ / ■■□ / ■■■, o nome, a linha
 * "O que se vê / O que significa / O que revela da cultura" e a contagem. Cada linha abre o painel da hipótese
 * (`?hipotese=<id>`) e leva o marcador do nível dela. As hipóteses SKC (Tarefa 10) entram no nível delas, depois das do
 * livro, com a marca SKC. Nível sem hipótese não aparece; uma SKC sem nível fica em "Sem nível", sem marcador. `acoes` (o botão
 * «Registrar hipótese») vem logo depois dos blocos, e a legenda depois dele (decisão 52).
 */
export function HipotesesPorNivel({
  item,
  aoAbrir,
  skc = SEM_SKC,
  acoes,
}: {
  item: Pick<ItemDetalhe, 'hipotesesPorNivel' | 'outrasHipoteses'>
  aoAbrir?: (id: string, gatilho: HTMLElement) => void
  skc?: PorNivel
  acoes?: ReactNode
}) {
  const linhas = Object.fromEntries(NIVEIS.map((n) => [n, agruparHipoteses(item.hipotesesPorNivel[n])])) as Record<Nivel, GrupoDeHipoteses[]>
  const quantas = contarPorNivel(item, skc)
  const niveis = NIVEIS.filter((n) => quantas[n] > 0)
  const questionadas = {
    doLivro: NIVEIS.flatMap((n) => linhas[n].filter((g) => questionada(g.principal))),
    skc: [...NIVEIS.flatMap((n) => skc[n]), ...skc.semNivel].filter(questionada),
  }
  const nQuestionadas = questionadas.doLivro.length + questionadas.skc.length
  // As marcas das fontes só quando o objeto tem hipóteses de mais de uma (O-8: a fonte única já está na cabeça).
  const fontesDoObjeto = new Set(NIVEIS.flatMap((n) => item.hipotesesPorNivel[n].map((h) => h.publicacao)).filter(Boolean))
  const comMarcas = fontesDoObjeto.size > 1
  const outras = agruparOutras(item.outrasHipoteses)
  if (niveis.length === 0 && item.outrasHipoteses.length === 0 && quantas.semNivel === 0 && nQuestionadas === 0)
    return (
      <>
        <p className="secao-vazia">Nenhuma hipótese registrada para este objeto.</p>
        {acoes}
      </>
    )
  return (
    <>
      {niveis.map((n: Nivel) => (
        <BlocoDoNivel key={n} titulo={ROTULO_DO_NIVEL[n]} nivel={n} quantas={quantas[n]}>
          {linhas[n]
            .filter((g) => !questionada(g.principal))
            .map((g) => (
              <LinhaDeHipotese key={g.principal.id} h={g.principal} alvo={alvoDoGrupo(g)} trechos={trechosDoGrupo(g)} fontes={comMarcas ? g.fontes : []} certezas={comMarcas ? certezasDasFontes(g) : null} aoAbrir={aoAbrir} />
            ))}
          {skc[n]
            .filter((h) => !questionada(h))
            .map((h) => (
              <LinhaSkc key={h.id} h={h} aoAbrir={aoAbrir} />
            ))}
        </BlocoDoNivel>
      ))}
      {quantas.semNivel > 0 && (
        <BlocoDoNivel titulo="Sem nível" quantas={quantas.semNivel}>
          {skc.semNivel
            .filter((h) => !questionada(h))
            .map((h) => (
              <LinhaSkc key={h.id} h={h} aoAbrir={aoAbrir} />
            ))}
        </BlocoDoNivel>
      )}
      {nQuestionadas > 0 && (
        <Questionadas quantas={nQuestionadas}>
          {questionadas.doLivro.map((g) => (
            <LinhaDeHipotese key={g.principal.id} h={g.principal} trechos={trechosDoGrupo(g)} fontes={comMarcas ? g.fontes : []} aoAbrir={aoAbrir} semSinal />
          ))}
          {questionadas.skc.map((h) => (
            <LinhaSkc key={h.id} h={h} aoAbrir={aoAbrir} semSinal />
          ))}
        </Questionadas>
      )}
      {item.outrasHipoteses.length > 0 && (
        <BlocoDoNivel titulo="Sobre outros objetos" quantas={outras.length}>
          {outras.map((g) => (
            <LinhaDeHipotese key={g.principal.id} h={g.principal} aoAbrir={aoAbrir} outros={g.todas} />
          ))}
        </BlocoDoNivel>
      )}
      {acoes}
      {(niveis.length > 0 || nQuestionadas > 0 || item.outrasHipoteses.length > 0) && <LegendaDosNiveis />}
    </>
  )
}

/** «nome · alvo · sem trecho»: no celular o alvo e o aviso descem para uma segunda linha; no computador ficam na mesma (CSS). */
/** O sinal «◌» da hipótese sem trecho no texto em português (O-1): pequeno, com a dica e o texto para o leitor de tela. */
function SemTrecho({ texto = 'sem trecho no texto em português' }: { texto?: string }) {
  return (
    <span className="item-hipotese-sem-trecho tip-start" data-tip={texto}>
      <span aria-hidden="true">◌</span>
      <span className="so-leitor">{texto}</span>
    </span>
  )
}

function TextoDaLinha({ nome, aposONome, sobre, aviso }: { nome: string; aposONome?: ReactNode; sobre: string; aviso: ReactNode | null }) {
  return (
    <span className="item-hipotese-linha-texto">
      <span className="item-hipotese-linha-nome">{nome}</span>
      {aposONome}{' '}
      <span className="item-hipotese-linha-sep" aria-hidden="true">
        ·{' '}
      </span>
      <span className="item-hipotese-linha-sobre">
        {sobre}
        {aviso && (
          <>
            {' '}
            <span className="item-hipotese-linha-aviso">
              {/* espaço que não quebra: o «·» fica colado à primeira palavra do aviso (T17-C-23); o sinal «◌» vem sem ele */}
              {typeof aviso === 'string' && <span aria-hidden="true">·{'\u00a0'}</span>}
              {aviso}
            </span>
          </>
        )}
      </span>
    </span>
  )
}

/** «F100987, F100988, F100989»; depois de três, «e mais 4». */
const pecasDaLinha = (hs: readonly Hipotese[]) => {
  const numeros = [...new Set(hs.map((h) => h.alvo.numero ?? h.alvo.id))]
  return numeros.length > 4 ? `${numeros.slice(0, 3).join(', ')} e mais ${numeros.length - 3}` : numeros.join(', ')
}

function LinhaDeHipotese({
  h,
  aoAbrir,
  outros = null,
  fontes = [],
  certezas = null,
  alvo: alvoDaLinha = null,
  trechos = 1,
  semSinal = false,
}: {
  h: Hipotese
  aoAbrir?: (id: string, gatilho: HTMLElement) => void
  /** Em «Sobre outros objetos»: as hipóteses da linha, uma para cada peça de que o texto fala. */
  outros?: readonly Hipotese[] | null
  /** As marcas das fontes da linha (as hipóteses iguais juntas, O-1); vazio no objeto de uma fonte só. */
  fontes?: readonly string[]
  /** A certeza de cada fonte, quando não é a mesma em todas: o sinal vai junto de cada marca, e não no fim. */
  certezas?: Readonly<Record<string, Hipotese['modalidade']>> | null
  /** O alvo da linha (o elemento que algum dos livros diz); sem ele, o da hipótese. */
  alvo?: string | null
  /** Os trechos da linha, quando são mais que as fontes («3 trechos»). */
  trechos?: number
  /** No grupo «Questionadas pela fonte» o sinal está no título. */
  semSinal?: boolean
}) {
  const { pathname, state } = useLocation()
  const formas = useFormasEmUso()
  const marcaDoLivro = useMarcaDoLivro()
  const outro = outros !== null
  const alvo = outros ? [pecasDaLinha(outros), h.alvo.rotulo].filter(Boolean).join(', ') : (alvoDaLinha ?? sobreDaHipotese(h))
  const sobre = trechos > 1 ? `${alvo} · ${trechos} trechos` : alvo
  return (
    <Link
      className="item-hipotese-linha"
      to={{ pathname, search: `?hipotese=${encodeURIComponent(h.id)}` }}
      state={state}
      replace
      aria-haspopup="dialog"
      data-hipotese-linha={h.id}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => aoAbrir?.(h.id, e.currentTarget)}
    >
      <span className="item-hipotese-linha-marcador">
        <MarcadorDeNivel nivel={h.nivel} comTexto={false} />
      </span>
      {/* Num bloco de nível o nível já está no nome da região; em «Sobre outros objetos» os níveis se misturam, e o nível vem DEPOIS do termo. */}
      <TextoDaLinha
        nome={nomeDaHipotese(h, formas)}
        aposONome={outro && <span className="so-leitor">{`, ${TEXTO_DO_NIVEL[h.nivel]}`}</span>}
        sobre={sobre}
        aviso={temAncora(h) ? null : <SemTrecho />}
      />{' '}
      <span className="item-hipotese-linha-certeza codigo">
        {fontes.length > 0 && (
          <span className="item-hipotese-linha-fontes">
            {fontes.map((f, i) => (
              <Fragment key={f}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                <span className="marca-skc">{marcaDoLivro(f)}</span>
                {certezas?.[f] && certezas[f] !== 'asserted' && (
                  <>
                    {' '}
                    <SinalDeCerteza certeza={certezas[f]} tamanho={16} />
                  </>
                )}
              </Fragment>
            ))}{' '}
          </span>
        )}
        {!semSinal && !certezas && (h.modalidade === 'asserted' ? <span className="so-leitor">{ROTULO_DA_MODALIDADE.asserted}</span> : <SinalDeCerteza certeza={h.modalidade} />)}
      </span>
    </Link>
  )
}

function LinhaSkc({ h, aoAbrir, semSinal = false }: { h: HipoteseSkc; aoAbrir?: (id: string, gatilho: HTMLElement) => void; semSinal?: boolean }) {
  const { pathname, state } = useLocation()
  const nomeDe = useNomeVivo()
  const nome = nomeDaHipoteseSkc(h, nomeDe)
  const sobre = h.sobre.tipo === 'elemento' ? h.sobre.rotulo || 'região' : 'objeto inteiro'
  return (
    <Link
      className="item-hipotese-linha"
      to={{ pathname, search: `?hipotese=${encodeURIComponent(h.id)}` }}
      state={state}
      replace
      aria-haspopup="dialog"
      data-hipotese-linha={h.id}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => aoAbrir?.(h.id, e.currentTarget)}
    >
      <span className="item-hipotese-linha-marcador">
        <MarcadorDeNivel nivel={h.nivel} comTexto={false} />
      </span>
      <TextoDaLinha nome={nome} sobre={sobre} aviso={h.ancora ? null : <SemTrecho texto="sem trecho no texto" />} />{' '}
      <span className="item-hipotese-linha-certeza codigo">
        <span className="marca-skc">SKC</span> {!semSinal && <SinalDeCerteza certeza={h.modalidade} />}
      </span>
    </Link>
  )
}

/**
 * Os campos do catálogo que a seção Catálogo mostra: os dos itens de catálogo. A figura de um livro em parágrafos
 * (`tipo === 'figura'`, o GGG; Tarefa 24) não tem ficha de catálogo: o crédito dela (o campo 7) vai à ficha ou à voz dela.
 */
export function camposDoCatalogo(d: Pick<ItemDetalhe, 'catalogo' | 'itens'>): CampoDoCatalogo[] {
  const figuras = new Set(d.itens.filter((i) => i.tipo === 'figura').map((i) => i.id))
  return figuras.size === 0 ? d.catalogo : d.catalogo.filter((c) => !figuras.has(c.itemId))
}

/** Os campos 3–8 (e 0) do catálogo, cada um em português quando há, senão como impresso. */
export function Catalogo({ campos, idioma }: { campos: readonly CampoDoCatalogo[]; idioma: Idioma }) {
  const comCitacoes = useComCitacoes()
  if (campos.length === 0) return <p className="secao-vazia">Sem campos de catálogo.</p>
  return (
    <dl className="catalogo">
      {campos.map((c) => {
        const pt = idioma === 'pt' && c.texto !== null
        // a literatura não se traduz; em português, leva as abreviaturas da casa
        const impresso = { texto: c.literal, links: comCitacoes(c.unidade, c.literal, []) }
        const semTraducao = idioma === 'pt' && (c.categoria === 7 || c.categoria === 8) ? abreviarComLinks(impresso.texto, impresso.links) : impresso
        return (
          <Fragment key={c.unidade}>
            <dt>
              <span className="codigo">{c.categoria}</span> {ROTULO_DO_CAMPO[c.categoria] ?? 'Campo'}
            </dt>
            <dd lang={pt ? 'pt-BR' : (c.lingua ?? LINGUA_PADRAO)}>{pt ? <TextoComTermos texto={c.texto!} termos={c.termos} links={comCitacoes(c.unidade, c.texto!, [])} portugues /> : <TextoComTermos texto={semTraducao.texto} termos={[]} links={semTraducao.links} />}</dd>
          </Fragment>
        )
      })}
    </dl>
  )
}

/**
 * O texto com as marcas dos verbetes e, quando há, os links das remissões (`links`, em UTF-16; a CSSL): a rota do app
 * abre no app, a URL externa (o DOI) numa aba nova.
 */
/** Uma citação bibliográfica entre parênteses: «(Keel 1995: § 574-576)», «(cf. Keel u.a. 1989: 99 No 41)», «(Tufnell 1958)». */
const CITACAO_ENTRE_PARENTESES = /\((?:cf\.\s*|p\. ex\.\s*|vgl\.\s*)?[A-ZÀ-ÖØ-Þ][\p{L}\-'’.&/ ]*?(?:\s(?:et al\.|u\.a\.|e))?\s²?\d{4}[a-z]?(?:\s*[:,;][^()]*)?\)/gu

/** O texto com as citações entre parênteses num tom mais claro (`.texto-citacao`); o resto como está. */
function comCitacoesClaras(texto: string, b: number): ReactNode {
  const partes: ReactNode[] = []
  let ultimo = 0
  for (const m of texto.matchAll(CITACAO_ENTRE_PARENTESES)) {
    if (m.index > ultimo) partes.push(<Pedaco key={`t${ultimo}`} texto={texto.slice(ultimo, m.index)} b={b + ultimo} />)
    partes.push(
      <span key={m.index} className="texto-citacao">
        <Pedaco texto={m[0]} b={b + m.index} />
      </span>,
    )
    ultimo = m.index + m[0].length
  }
  if (partes.length === 0) return <Pedaco texto={texto} b={b} />
  if (ultimo < texto.length) partes.push(<Pedaco key={`t${ultimo}`} texto={texto.slice(ultimo)} b={b + ultimo} />)
  return partes
}

export function TextoComTermos({
  texto,
  termos,
  links = [],
  citacoesClaras = false,
  destaque,
  portugues = false,
  marcas,
}: {
  texto: string
  termos: CampoDoCatalogo['termos']
  links?: readonly LinkNoTexto[]
  /** As citações bibliográficas entre parênteses num tom mais claro (a descrição da CSSL; O-5 de 04/12/2026). */
  citacoesClaras?: boolean
  /** Os verbetes em destaque (o termo da hipótese, no painel dela). */
  destaque?: ReadonlySet<string>
  /** O texto é português: as palavras estrangeiras vão em itálico (src/texto/italico.ts). */
  portugues?: boolean
  /** As hipóteses marcadas no texto (a descrição da CSSL; plano 5): `frase` é a citação inteira da que está aberta. */
  marcas?: { ancoras: readonly Ancora[]; frase: { inicio: number; fim: number } | null; desenhar: (peca: PecaDeAncora, b: number) => ReactNode }
}) {
  // Como na Leitura: o termo inteiro aparece com a forma em uso do usuário (Tarefa 11); aqui não há posições a guardar.
  const formas = useFormasEmUso()
  const doPacote = useFormasDoPacote()
  const inteiros = chavesDosTermos(texto, termos)
  let b = 0
  return (
    <TextoEmItalico texto={portugues ? texto : null}>
      {montarTrechos(texto, { termos, links, ancoras: marcas?.ancoras, frase: marcas?.frase }).map((p, i) => {
        const inicio = b
        b += p.tipo === 'ancora' ? p.partes.reduce((n, x) => n + x.texto.length, 0) : p.texto.length
        const no = desenharPeca(p, i, inicio)
        return p.acesa ? <span key={i} className="frase-acesa">{no}</span> : no
      })}
    </TextoEmItalico>
  )

  function desenharPeca(p: Peca, i: number, inicio: number): ReactNode {
        if (p.tipo === 'ancora' && marcas) return <Fragment key={i}>{marcas.desenhar(p as PecaDeAncora, inicio)}</Fragment>
        if (p.tipo === 'link' && p.intervalo) return <LinkDoIntervalo key={i} className="item-ficha-link" texto={p.texto} rotulo={p.rotulo} intervalo={p.intervalo} />
        if (p.tipo === 'link')
          return p.destino.startsWith('/') ? (
            <Link key={i} className="item-ficha-link" to={p.destino} aria-label={p.rotulo}>
              <Pedaco texto={p.texto} b={inicio} />
            </Link>
          ) : (
            <a key={i} className="item-ficha-link" href={p.destino} target="_blank" rel="noopener noreferrer" aria-label={`${p.rotulo} (abre a CSSL)`}>
              {p.texto}
            </a>
          )
        if (p.tipo !== 'termo') {
          const simples = p.tipo === 'ancora' ? p.partes.map((x) => x.texto).join('') : p.texto
          return <Fragment key={i}>{citacoesClaras ? comCitacoesClaras(simples, inicio) : <Pedaco texto={simples} b={inicio} />}</Fragment>
        }
        const forma = formas.get(p.glId)
        const { texto: mostrado, dica, nome } = forma !== undefined && inteiros.has(chaveDoTermo(inicio, inicio + p.texto.length, p.glId)) ? exibirTermo(p.texto, forma, doPacote?.get(p.glId)) : { texto: p.texto, dica: null, nome: null }
        return (
          <Link
            key={i}
            className={`termo${destaque?.has(p.glId) ? ' termo-destaque' : ''}${dica ? ' tip-start' : ''}`}
            to={`/verbete/${encodeURIComponent(p.glId)}`}
            aria-label={nome ?? undefined}
            data-tip={dica ?? undefined}
            onPointerEnter={dica ? (e) => ajustarDica(e.currentTarget) : undefined}
            onFocus={dica ? (e) => ajustarDica(e.currentTarget) : undefined}
          >
            <Pedaco texto={p.texto} b={inicio} mostrado={mostrado} />
          </Link>
        )
  }
}

const GRAU = { strict: 'estrito', comparable: 'comparável' } as const

/** Paralelos (comparison) e remissões do texto (passage_item `mentions`). */
export function Relacoes({ relacoes }: { relacoes: ItemDetalhe['relacoes'] }) {
  const { paralelos, remissoes } = relacoes
  const comCitacoes = useComTodasAsCitacoes()
  if (paralelos.length === 0 && remissoes.length === 0) return <p className="secao-vazia">Sem paralelos nem remissões.</p>
  return (
    <>
      {paralelos.length > 0 && (
        <div className="relacoes-grupo">
          <h3>Paralelos</h3>
          <ul>
            {paralelos.map((p, i) => (
              <li key={i}>
                <span className="relacoes-grau">{GRAU[p.grau]}</span>
                {p.numero ? (
                  <Link className="codigo" to={`/item/${encodeURIComponent(p.numero)}`}>
                    {p.numero}
                  </Link>
                ) : (
                  <span>{p.externo ? <TextoComTermos texto={p.externo} termos={[]} links={comCitacoes(p.externo)} /> : (p.itemId ?? '—')}</span>
                )}
                {p.semelhanca && <span className="relacoes-nota">{p.semelhanca}</span>}
                {p.locator && <span className="relacoes-nota">{formatarLocalizador(p.locator)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {remissoes.length > 0 && (
        <div className="relacoes-grupo">
          <h3>Citados no texto</h3>
          <ul>
            {remissoes.map((r) => (
              <li key={r.itemId}>
                {r.numero ? (
                  <Link className="codigo" to={`/item/${encodeURIComponent(r.numero)}`}>
                    {r.numero}
                  </Link>
                ) : (
                  <span className="codigo">{r.itemId}</span>
                )}
                <span className="relacoes-nota">{r.origem ?? 'fora do pacote'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/** Uma referência com o que a camada do usuário diz dela (src/revisao/referencias.ts): ligada ou desligada por você. */
type ReferenciaDaSecao = ItemDetalhe['bibliografia'][number] & {
  ligadaPorVoce?: boolean
  ocorrencia?: string | null
  desligadaPorVoce?: string | null
  religavel?: boolean
}

/**
 * As referências do objeto: a citação como impressa (link à obra quando resolvida) e a forma Chicago. A citação que você ligou
 * (Parte 2C, bloco 3) abre a obra com a marca «ligada por você» e «Desligar esta citação» (a exceção nula, só esta
 * ocorrência); a que você desligou diz «desligada por você» e, quando a chave ainda a liga, «Religar». Cada linha leva
 * `data-ref` (`<sigla>:<id>`), para quem grava devolver o foco a ela.
 */
export function Bibliografia({
  referencias,
  aoDesligar,
  aoReligar,
  outras = [],
  fonteDe,
}: {
  referencias: readonly ReferenciaDaSecao[]
  aoDesligar?: (ocorrencia: string, r: ReferenciaDaSecao) => void
  aoReligar?: (excecao: string, r: ReferenciaDaSecao) => void
  /**
   * As citações de outra fonte da peça (a CSSL; auditoria de 29/11/2026, C-6): a da mesma obra de uma citação do livro fica
   * embaixo dela (sem repetir a forma Chicago); as outras vêm depois das do livro, na ordem dada.
   */
  outras?: readonly CitacaoDeOutraFonte[]
  /** A marca da fonte de cada citação do livro («TESTE II: 23»), quando a peça tem mais de uma fonte; null sem marca. */
  fonteDe?: (r: ReferenciaDaSecao) => string | null
}) {
  const comCitacoes = useComTodasAsCitacoes()
  if (referencias.length === 0 && outras.length === 0) return <p className="secao-vazia">Sem referências.</p>
  // Agrupada por obra (auditoria de UI de 04/12/2026, O-2): a obra (a forma Chicago) uma vez; embaixo, cada citação dela, com
  // a página e a marca da fonte. A citação não resolvida fica sozinha. As citações de outra fonte (a CSSL) da mesma obra vão
  // para o grupo dela (sem repetir a forma Chicago); as outras, ao fim.
  const grupos: { chave: string; obraId: string | null; refs: ReferenciaDaSecao[] }[] = []
  const porObra = new Map<string, (typeof grupos)[number]>()
  for (const r of referencias) {
    const obra = r.resolvida && r.obraId ? r.obraId : null
    const g = obra ? porObra.get(obra) : undefined
    if (g) {
      g.refs.push(r)
      continue
    }
    const novo = { chave: obra ?? `${r.sigla}:${r.id}`, obraId: obra, refs: [r] }
    grupos.push(novo)
    if (obra) porObra.set(obra, novo)
  }
  const embaixo = new Map<string, CitacaoDeOutraFonte[]>()
  const aoFim: CitacaoDeOutraFonte[] = []
  for (const o of outras) {
    const g = o.obraId ? porObra.get(o.obraId) : undefined
    if (g) embaixo.set(g.chave, [...(embaixo.get(g.chave) ?? []), o])
    else aoFim.push(o)
  }
  const citacao = (r: ReferenciaDaSecao) => {
    const fonte = fonteDe?.(r) ?? null
    const daObra = r.resolvida && r.obraId ? [{ inicio: 0, fim: r.bruto.length, destino: `/obra/${encodeURIComponent(r.obraId)}`, rotulo: r.bruto }] : []
    // «Muller 2002: II 176 fig. 168»: a obra leva à obra, e o número, à peça dela (passo 2 do plano geral, 23/12/2026)
    const { texto: citado, links: comPeca } = abreviarComLinks(r.bruto, comCitacoes(r.bruto, daObra))
    return (
      <li key={`${r.sigla}:${r.id}`} data-ref={`${r.sigla}:${r.id}`}>
        <span className="bibliografia-linha">
          {comPeca.some((l) => l.deFora) ? (
            <span className="bibliografia-citacao" tabIndex={-1}>
              <TextoComTermos texto={citado} termos={[]} links={comPeca} />
            </span>
          ) : r.resolvida && r.obraId ? (
            <Link to={`/obra/${encodeURIComponent(r.obraId)}`} className="bibliografia-citacao">
              {citado}
            </Link>
          ) : (
            <span className="bibliografia-citacao" tabIndex={-1}>
              {citado}
            </span>
          )}
          {fonte && <span className="marca-skc bibliografia-fonte">{fonte}</span>}
          {/* o campo 8 do catálogo: o paralelo já está em «Paralelos e relações» */}
          {r.categoria === 8 && <span className="bibliografia-paralelo">paralelo · ver Paralelos e relações</span>}
          {r.ligadaPorVoce && <span className="bibliografia-sua">ligada por você</span>}
          {r.desligadaPorVoce && <span className="bibliografia-sua">desligada por você</span>}
        </span>
        {r.ligadaPorVoce && r.ocorrencia && aoDesligar && (
          <button type="button" className="bibliografia-acao" onClick={() => aoDesligar(r.ocorrencia!, r)} aria-label={`Desligar esta citação: ${citado}`}>
            Desligar esta citação
          </button>
        )}
        {r.desligadaPorVoce && r.religavel && aoReligar && (
          <button type="button" className="bibliografia-acao" onClick={() => aoReligar(r.desligadaPorVoce!, r)} aria-label={`Religar: ${citado}`}>
            Religar
          </button>
        )}
      </li>
    )
  }
  return (
    <ul className="bibliografia-item">
      {grupos.map((g) => {
        const comForma = g.refs.find((r) => r.chicagoHtml || r.chicago)
        const sub = embaixo.get(g.chave) ?? []
        return (
          <li key={g.chave} className="bibliografia-obra" data-obra={g.obraId ?? undefined}>
            {comForma && <span className="bibliografia-chicago">{comForma.chicagoHtml ? htmlComItalico(comForma.chicagoHtml) : comForma.chicago}</span>}
            <ul className="bibliografia-citacoes" aria-label={g.refs.length + sub.length > 1 ? 'Citações desta obra' : undefined}>
              {g.refs.map(citacao)}
              {sub.map((o) => (
                <li key={o.chave} data-ref={o.chave}>
                  {o.desenhar(false)}
                </li>
              ))}
            </ul>
          </li>
        )
      })}
      {aoFim.map((o) => (
        <li key={o.chave} data-ref={o.chave}>
          {o.desenhar(true)}
        </li>
      ))}
    </ul>
  )
}

/** Quantas obras a Bibliografia mostra (O-2): uma por obra resolvida, uma por citação não resolvida, e as de outra fonte sem par. */
export function contarObras(referencias: readonly Pick<ReferenciaDaSecao, 'obraId' | 'resolvida'>[], outras: readonly Pick<CitacaoDeOutraFonte, 'obraId'>[] = []): number {
  const obras = new Set(referencias.flatMap((r) => (r.resolvida && r.obraId ? [r.obraId] : [])))
  const soltas = referencias.filter((r) => !(r.resolvida && r.obraId)).length
  return obras.size + soltas + outras.filter((o) => !(o.obraId && obras.has(o.obraId))).length
}

/** Uma citação de outra fonte da peça na Bibliografia: a obra (para ir embaixo da mesma obra do livro) e como desenhá-la. */
export interface CitacaoDeOutraFonte {
  chave: string
  obraId: string | null
  /** `comChicago`: false quando fica embaixo da mesma obra do livro (a forma Chicago já está na linha de cima). */
  desenhar: (comChicago: boolean) => ReactNode
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' }
/** As entidades HTML que a forma Chicago usa, em texto. */
export const decodificar = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ENTIDADES[e]!)

/** As partes do HTML da forma Chicago: o texto (sem marcação, entidades decodificadas) e se é itálico. */
function partesComItalico(html: string): { texto: string; italico: boolean }[] {
  return html.split(/(<i>[\s\S]*?<\/i>)/).map((parte) => {
    const italico = /^<i>([\s\S]*)<\/i>$/.exec(parte)
    return { texto: decodificar((italico ? italico[1]! : parte).replace(/<[^>]*>/g, '')), italico: !!italico }
  })
}

/** O HTML da forma Chicago só usa <i>: desenha o itálico e descarta qualquer outra marcação (sem innerHTML). */
export function htmlComItalico(html: string): ReactNode[] {
  return partesComItalico(html).map(({ texto, italico }, i) => (italico ? <i key={i}>{texto}</i> : <Fragment key={i}>{texto}</Fragment>))
}

/** O texto que `htmlComItalico` desenha (sem o itálico). */
export const textoDeHtmlComItalico = (html: string): string =>
  partesComItalico(html)
    .map((p) => p.texto)
    .join('')
