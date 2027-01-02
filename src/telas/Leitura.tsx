import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigationType, useParams } from 'react-router'
import { LinkComOrigem, OrigemDosLinks, useAoVoltarParaOrigem } from '../app/OrigemDosLinks'
import { decidirRolagem, lerPosicoes } from '../app/rolagem'
import { comVoltar, lerVoltar, rotuloDoIconeDeVoltar, voltarDaOrigem } from '../app/voltar'
import { passoDaLeitura, rotaDaEntrada, rotaDoTrecho } from '../banco/leitura'
import type { LinhaDaLeitura, PassoDetalhe, ReferenciaDaSecao, ReferenciaDoParagrafo, SecaoDetalhe, Termo, TituloNaLingua, TrechoDoParagrafo, VizinhoDaLeitura } from '../banco/tipos'
import { comArtigo } from '../banco/linguas'
import { useFormasEmUso } from '../glossario/doUsuario'
import { exibirTermo } from '../glossario/exibirTermo'
import { useFormasDoPacote } from '../glossario/formasDoPacote'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { CitacoesNoTexto, useComCitacoes } from '../item/CitacoesNoTexto'
import { MiniaturaDoCatalogo, MiniaturasDoCatalogo, useTemMiniatura } from '../item/MiniaturaDoCatalogo'
import { LinkDoIntervalo } from '../item/LinkDoIntervalo'
import type { LinkNoTexto } from '../item/trechos'
import { VoltarDaOrigem } from '../item/VoltarDaOrigem'
import { Pedaco, TextoEmItalico } from '../texto/Italico'
import { linksDaLinha } from '../leitura/linksDaLeitura'
import { linksDaSecao } from '../leitura/linksDaSecao'
import { comObras, linksDasObras } from '../leitura/listaDeLiteratura'
import { FIGURAS_MARCADAS, rotuloDoLivro, semORotulo } from '../leitura/rotulos'
import { paragrafosDaLeitura } from '../leitura/viradaDePagina'
import { comLinhasDoLivro, comVersos } from '../ui/linhasDoLivro'
import { MapaDaLegenda } from '../leitura/MapaDaLegenda'
import { OutraVersao } from '../leitura/OutraVersao'
import type { TipoDeTexto } from '../leitura/ordem'
import { ROTULO_DO_TIPO } from '../leitura/rotulos'
import { gravarColunasDaLeitura, gravarPosicao, lerColunasDaLeitura, type ColunasDaLeitura } from '../leitura/preferencias'
import {
  AbasDasLinguas,
  FigurasCitadas,
  GradeDasLinguas,
  langDaColuna,
  nomeDaColuna,
  PeDosVizinhos,
  SetasDosVizinhos,
  Trilha,
  Trilho,
  type Lingua,
  type VizinhoNoPe,
} from '../paragrafo/pecas'
import { CartaoDoLido, correcoesDe, hipotesesNoTexto, saltosDasNotas, Salto, SinalDaDiferenca, TextoNaLingua, useCartaoDoLido, type CartaoDoLido as Cartao, type HipotesesNoTexto } from './Paragrafo'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { temQuadro } from '../ui/quadro'
import { TextoComQuadro } from '../ui/Quadro'
import { useCarregar } from '../ui/useCarregar'
import { chamadasDeNota, pecasDoParagrafo } from './textoDoParagrafo'
import './Leitura.css'

export const ROTA_DA_LEITURA_DO_TRECHO = '/ler/:sigla/trecho/:id'
export const ROTA_DA_LEITURA_DA_ENTRADA = '/ler/:sigla/entrada/:chave'

/** A etiqueta do tipo do passo (junto do título e, quando muda, no pé): src/leitura/rotulos.ts, que a busca também usa. */
export { ROTULO_DO_TIPO }

/** «da introdução do grupo», na meta do passo de texto. */
const DO_BLOCO: Record<TipoDeTexto, string> = {
  'introducao-geral': 'da introdução geral',
  panorama: 'do panorama do período',
  grupo: 'da introdução do grupo',
  subcolecao: 'da introdução da subcoleção',
  capitulo: 'do capítulo',
  secao: 'da seção',
  apendice: 'do apêndice',
}

/** No computador, a faixa das figuras mostra uma linha (8) e «Mostrar todas (N)»; no celular ela rola, sem o botão. */
const FIGURAS_NUMA_LINHA = 8

/**
 * A página de leitura de uma obra de catálogo (o IPIAO no formato do §; plano «O IPIAO lido no formato do §», Tarefa 4;
 * desenhos 1 e 2 aprovados), rotas `/ler/:sigla/trecho/:id` (o passo de texto que contém o trecho, rolado até ele) e
 * `/ler/:sigla/entrada/:chave` (o passo da entrada). As mesmas peças da página do § (src/paragrafo/pecas.tsx):
 * - o caminho, o título com a etiqueta do tipo, ‹ › com os rótulos dos vizinhos e a meta com «ler do começo»;
 * - no texto, a faixa das figuras citadas; na entrada, a peça grande, «Abrir a ficha completa» e as citadas na descrição;
 * - DE | PT no computador, com o alemão aberto por padrão (q2 A), lembrado à parte do §; as abas PT · DE no celular;
 * - o pé com a frase dos vizinhos e a etiqueta do tipo quando ele muda.
 * Cada passo aberto fica guardado como a posição da obra neste aparelho (o «Continuar» das Coleções).
 */
export function Leitura() {
  const { sigla = '', id, chave } = useParams()
  const rota = id !== undefined ? rotaDoTrecho(sigla, id) : rotaDaEntrada(sigla, chave ?? '')
  // `manter`: andar de um passo ao outro não esvazia a tela enquanto o novo chega; a rota vem junto do passo dela.
  const carga = useCarregar(
    () => passoDaLeitura(sigla, id !== undefined ? { trecho: id } : { entrada: chave ?? '' }).then((passo) => ({ passo, rota })),
    rota,
    { manter: true },
  )
  const location = useLocation()
  const deOnde = voltarDaOrigem(location.state)
  const aoVoltarParaOrigem = useAoVoltarParaOrigem(deOnde)

  if (carga.fase === 'carregando') return <main className="paragrafo ler-pagina" aria-busy="true" />
  const daOrigem = deOnde && { href: `#${deOnde.caminho}`, rotulo: rotuloDoIconeDeVoltar(deOnde), aoClicar: aoVoltarParaOrigem }
  // no erro, o «‹ origem» também (fix final, m5), como no passo que não existe
  if (carga.fase === 'erro')
    return (
      <>
        <TopoDoCelular voltar={daOrigem ?? { href: '#/colecoes', rotulo: 'Voltar às coleções' }} />
        <main className="paragrafo ler-pagina">
          {deOnde && <VoltarDaOrigem voltar={deOnde} />}
          <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />
        </main>
      </>
    )
  const p = carga.dados.passo
  const voltar =
    daOrigem ??
    (p && p.grupos.length > 0
      ? { href: `#/grupo/${encodeURIComponent(p.grupos.at(-1)!.id)}`, rotulo: p.grupos.length > 1 ? 'Voltar à subcoleção' : 'Voltar ao grupo' }
      : { href: '#/colecoes', rotulo: 'Voltar às coleções' })
  if (!p)
    return (
      <>
        <TopoDoCelular voltar={voltar} />
        <main className="paragrafo ler-pagina">
          {deOnde && <VoltarDaOrigem voltar={deOnde} />}
          <h1 className="paragrafo-vazio-titulo">{sigla ? `Leitura de ${rotuloDoLivro(sigla)}` : 'Leitura'}</h1>
          <p className="paragrafo-vazio">Este passo não está no pacote.</p>
          <p>
            <Link to="/colecoes">Ir às coleções</Link>
          </p>
        </main>
      </>
    )
  return (
    <OrigemDosLinks rotulo={p.titulo}>
      <TopoDoCelular voltar={voltar} />
      <CitacoesNoTexto unidades={trechosDoPasso(p)}>
        <MiniaturasDoCatalogo unidades={trechosDoPasso(p)}>
          <PaginaDaLeitura key={carga.dados.rota} p={p} rota={carga.dados.rota} />
        </MiniaturasDoCatalogo>
      </CitacoesNoTexto>
    </OrigemDosLinks>
  )
}

/**
 * «2025b · § 9.2» já diz o número: «9.2 Sobre universos…» fica «Sobre universos…» embaixo; e «2019 · Beitin 3», o nome da peça. Assim
 * também «§ 1.3» e «nº 22», sozinhos: «1.3. Ísis» fica «Ísis» (27/12/2026).
 */
export function semONumero(titulo: string, subtitulo: string): string {
  const numero = /^(?:\d{4}[a-z]? · (?:§ )?|§ |nº )(.+)$/.exec(titulo)?.[1]
  if (!numero || !subtitulo.startsWith(numero)) return subtitulo
  const resto = subtitulo.slice(numero.length)
  // «1.3» não é o começo de «1.30»; e o título que é só o número fica
  return /^(?:\.?\s+|$)/.test(resto) ? resto.replace(/^\.?\s+/, '') || subtitulo : subtitulo
}

/** Quantas figuras a faixa do celular mostra antes de «Mostrar todas». */
const FIGURAS_NA_FAIXA = 24

/** Os trechos (e os campos do catálogo) que o passo mostra. */
const trechosDoPasso = (p: PassoDetalhe): string[] => (p.secao ? [...p.secao.trechos, ...p.secao.legendas, ...p.secao.notas] : p.linhas).map((t) => t.id)

/** A aba do celular fica a mesma de um passo ao outro (só nesta sessão). */
let ultimaAba: Lingua = 'pt'

/** Volta a aba do celular ao PT (testes). */
export const esquecerAbaDaLeitura = (): void => {
  ultimaAba = 'pt'
}

/** «p. 47», «pp. 47–48»: as páginas da seção do livro em capítulos. */
const paginasDaSecao = ({ primeira, ultima }: SecaoDetalhe['paginas']): string | null =>
  primeira === null ? null : ultima === null || ultima === primeira ? `p. ${primeira}` : `pp. ${primeira}–${ultima}`

/**
 * A meta: «p. 11 · página 2 de 2 da introdução da subcoleção» e o link «ler do começo» (só quando há começo antes). No livro em
 * capítulos (Tarefa 23 da Nunn, telas 1 e 1b): «pp. 47–48 · seção 2 de 3 de «III. Figuras sentadas»» e «p. 118 · entrada 12
 * de 21 do bloco «A. I. 1» (Gl. 1–20)».
 */
function metaDoPasso(p: PassoDetalhe): { texto: string; comeco: string } {
  const { n, total, de } = p.posicao
  let posicao: string
  let comeco: string
  if (p.secao) {
    // a posição entre as irmãs (as seções sob o mesmo título, com as que só têm subseções); sozinha sob ele, só as páginas
    const { posicao: pos, rotulo } = p.secao
    const onde = p.conjunto && pos.total > 1 ? `${rotulo === 'apendice' ? 'sítio' : 'seção'} ${pos.n} de ${pos.total} de «${p.conjunto.texto}»` : null
    return { texto: [paginasDaSecao(p.secao.paginas), onde].filter(Boolean).join(' · '), comeco: 'ler do começo' }
  }
  if (p.tipo === 'entrada' && p.bloco) {
    posicao = `${total === 1 ? 'a única entrada' : `entrada ${n} de ${total}`} do bloco «${p.bloco.rotulo}»${p.bloco.faixa ? ` (${p.bloco.faixa})` : ''}`
    return { texto: [p.pagina !== null ? `p. ${p.pagina}` : null, posicao].filter(Boolean).join(' · '), comeco: 'ler o bloco do começo' }
  }
  if (p.tipo === 'texto') {
    const onde = DO_BLOCO[p.rotuloDoTipo as TipoDeTexto] ?? 'do bloco'
    posicao = total === 1 ? `a única página ${onde}` : `página ${n} de ${total} ${onde}`
    comeco = 'ler do começo'
  } else {
    // a entrada fora de grupo conta entre as entradas sem grupo, sem dizer «do grupo»
    const onde = p.grupos.length === 0 ? '' : de === 'subcolecao' ? ' da subcoleção' : ' do grupo'
    posicao = total === 1 ? `a única entrada${onde}` : `entrada ${n} de ${total}${onde}`
    comeco = onde === '' ? 'ler do começo' : de === 'subcolecao' ? 'ler a subcoleção do começo' : 'ler o grupo do começo'
  }
  return { texto: [p.pagina !== null ? `p. ${p.pagina}` : null, posicao].filter(Boolean).join(' · '), comeco }
}

/** «TESTE I 2020»: a obra com o ano do volume (o cabeçalho do alemão e o trilho, como o «TESTEG 2021» do §); sem ano, a obra. */
const obraComAno = (p: PassoDetalhe) => {
  // nas publicações do usuário (KLEIN), o ano é o do capítulo, com a letra («2026a · § 11.5.1»), não o do livro
  const daPublicacao = /^(\d{4}[a-z]?) · /.exec(p.titulo ?? '')?.[1]
  const ano = daPublicacao ?? p.ano
  if (ano === null || p.obra.endsWith(` ${ano}`)) return p.obra
  return /\d$/.test(p.obra) ? `${p.obra} (${ano})` : `${p.obra} ${ano}` // «Ashkelon 4 (2012)», e não «Ashkelon 4 2012»
}

/** O vizinho no pé: a etiqueta do tipo antes da frase quando ele é de outro tipo. */
const noPe = (v: VizinhoDaLeitura | null, tipo: PassoDetalhe['rotuloDoTipo']): VizinhoNoPe | null =>
  v && { para: v.rota, titulo: v.rotulo, frase: v.frase, tipo: v.tipo !== tipo ? ROTULO_DO_TIPO[v.tipo] : null }

/** O trecho pedido está no meio do passo (vindo da Busca, por exemplo)? O 1º trecho é a chegada comum (‹ ›, «ler do começo»). */
const temAlvoNoMeio = (p: PassoDetalhe) => p.alvo !== null && p.linhas[0]?.id !== p.alvo

const prefereMenosMovimento = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function PaginaDaLeitura({ p, rota }: { p: PassoDetalhe; rota: string }) {
  const computador = useBreakpoint() === 'computador'
  const location = useLocation()
  // ‹ › levam a origem adiante (decisão 85), trocando a entrada do histórico.
  const estadoAdiante = comVoltar(undefined, lerVoltar(location.state))
  const deOnde = voltarDaOrigem(location.state)
  const [abertas, setAbertas] = useState<ColunasDaLeitura>(lerColunasDaLeitura)
  const [aba, setAbaAgora] = useState<Lingua>(() => ultimaAba)
  const setAba = (l: Lingua) => {
    ultimaAba = l
    setAbaAgora(l)
  }
  const mudarAberta = (l: 'de' | 'en', aberta: boolean) => {
    // o inglês de um livro em alemão é o da edição publicada, à parte do dos artigos em português
    const novas = { ...abertas, [l === 'en' && p.lingua !== 'pt' ? 'edicao' : l]: aberta }
    setAbertas(novas)
    gravarColunasDaLeitura(novas)
    if (l === 'de' && !aberta) mostrarCorrigido(false)
  }
  const raiz = useRef<HTMLDivElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  // a seção do livro em capítulos: as correções de leitura do alemão, como no § (o cartão «Lido · Corrigido · Regra»)
  const cartao = useCartaoDoLido(raiz)
  const [corrigido, setCorrigido] = useState(false)
  // as citações das hipóteses da seção (segunda passada da Nunn, n8): no alemão, como no § do GGG; null sem nenhuma
  const formas = useFormasEmUso()
  const hipoteses = useMemo(() => (p.secao ? hipotesesDaSecao(p.secao, formas) : null), [p.secao, formas])
  const mostrarCorrigido = (sim: boolean) => {
    setCorrigido(sim)
    if (!sim && cartao.aberto) cartao.fechar()
  }
  const idAba = useId()
  const tipoDeNavegacao = useNavigationType()
  const alvoNoMeio = temAlvoNoMeio(p)

  // a posição da obra neste aparelho: o passo aberto
  useEffect(() => gravarPosicao(p.sigla, rota), [p.sigla, rota])

  // A chegada ao passo (só ao abrir: a página remonta a cada rota):
  // - o trecho pedido no meio do passo: rola até ele e põe o foco nele (o do português, ou o da coluna à vista), marcado;
  //   no Voltar do navegador (POP) com a posição guardada, quem rola é useRestaurarRolagem, e aqui só o foco;
  // - senão (o 1º trecho, ou a entrada): o foco no título, sem rolar, para o leitor de tela dizer a página nova.
  useEffect(() => {
    if (!alvoNoMeio) {
      titulo.current?.focus({ preventScroll: true })
      return
    }
    const el = [...(raiz.current?.querySelectorAll<HTMLElement>('.ler-linha-alvo') ?? [])].sort(
      (a, b) => Number(!a.closest('.paragrafo-coluna-pt')) - Number(!b.closest('.paragrafo-coluna-pt')),
    )[0]
    if (!el) return
    const restaura = decidirRolagem({ tipo: tipoDeNavegacao, pathnameAnterior: null, pathname: location.pathname, salva: lerPosicoes()[location.key] }).acao === 'restaurar'
    if (!restaura) el.scrollIntoView({ block: 'center', behavior: prefereMenosMovimento() ? 'auto' : 'smooth' })
    el.focus({ preventScroll: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // o artigo do usuário escrito em português é o original: uma coluna só, sem abas nem trilho
  const soPortugues = p.lingua === 'pt'
  // com o inglês (a tradução dos artigos em português; a edição inglesa do Keel): ele fica à direita do português, ou na outra aba
  const comIngles = [...(p.secao?.trechos ?? []), ...(p.secao?.notas ?? [])].some((t) => t.ingles !== null)
  // nos livros em alemão com edição inglesa, as três línguas já vêm abertas, como no GGG
  const enAberto = comIngles && computador && (soPortugues ? abertas.en === true : abertas.edicao !== false)
  const atual: Lingua = aba === 'de' && !soPortugues ? 'de' : aba === 'en' && comIngles ? 'en' : 'pt'
  const visiveis: Lingua[] = !computador ? [atual] : [...(abertas.de && !soPortugues ? (['de'] as const) : []), 'pt', ...(enAberto ? (['en'] as const) : [])]
  // as linhas da grade: o cabeçalho e uma por linha do passo, mais uma sob cada legenda com mapa (§ 9) e uma antes de cada linha
  // onde começa uma parte (os títulos dela; q6); na seção do livro em capítulos, as dela (`linhasDaSecao`)
  const linhas = p.secao
    ? linhasDaSecao(p.secao)
    : 1 + p.linhas.length + p.linhas.filter((l) => l.mapa).length + p.linhas.filter((l) => l.cabecalhos).length
  const meta = metaDoPasso(p)
  const entrada = p.tipo === 'entrada'
  // a faixa do celular rola de lado: um passo que cita o catálogo inteiro («CAT1–118») não carrega as 118 miniaturas de uma vez
  const limite = computador ? FIGURAS_NUMA_LINHA : FIGURAS_NA_FAIXA

  return (
    <div className="paragrafo ler-pagina" ref={raiz}>
      <main className="paragrafo-corpo">
        {/* O «‹ origem» (decisão 85): no computador, em cima; no celular, o ícone do topo diz a origem. */}
        {computador && deOnde && <VoltarDaOrigem voltar={deOnde} />}
        {/* a trilha (Tarefa 23 da Nunn): os títulos do caminho e os grupos, em português; fora de grupo e sem títulos, a obra */}
        <Trilha livro={p.obra} partes={p.trilha ?? p.grupos.map((g) => ({ rotulo: g.rotulo, grupo: g.id }))} />
        <div className="paragrafo-titulo ler-titulo">
          <div className="ler-titulo-bloco">
            <div className="ler-titulo-linha">
              <h1 ref={titulo} tabIndex={-1}>
                {p.titulo}
              </h1>
              <span className={`ler-tipo${entrada ? ' ler-tipo-entrada' : ''}`}>{ROTULO_DO_TIPO[p.rotuloDoTipo]}</span>
            </div>
            {/* o título da seção abaixo do título do passo (decisão 110, q1 A) */}
            {/* «2026a · Resumo» já diz o título da seção: não se repete embaixo */}
            {p.subtitulo && p.titulo !== p.subtitulo.texto && !p.titulo.endsWith(` · ${p.subtitulo.texto}`) && (
              <p className="ler-subtitulo" lang={p.subtitulo.lang}>
                {semONumero(p.titulo, p.subtitulo.texto)}
                {p.secao?.diferencasDoTitulo && <SinalDaDiferenca diferencas={p.secao.diferencasDoTitulo} chave="titulo" lingua="pt" cartao={cartao} />}
              </p>
            )}
          </div>
          <SetasDosVizinhos
            rotulo="Passos vizinhos"
            anterior={p.anterior && { para: p.anterior.rota, rotulo: p.anterior.rotulo }}
            seguinte={p.seguinte && { para: p.seguinte.rota, rotulo: p.seguinte.rotulo }}
            estado={estadoAdiante}
            comDirecao
          />
        </div>
        <p className="paragrafo-meta" data-testid="ler-meta">
          {meta.texto}
          {p.inicio && (
            <>
              {' · '}
              <Link to={p.inicio} replace state={estadoAdiante}>
                {meta.comeco}
              </Link>
            </>
          )}
        </p>

        <OutraVersao v={p.secao?.versao} paralelos={p.secao?.paralelos} sigla={p.sigla} />

        {entrada ? (
          <div className="ler-entrada-topo">
            {p.entrada && (
              <div className="ler-peca">
                {/* a peça sem figura no livro (tela 1c, q2 A): o painel tracejado no mesmo lugar */}
                {p.semFigura ? (
                  <div className="ler-peca-sem-figura">
                    <b>Sem figura no livro</b>
                    <span>O catálogo descreve esta peça só em texto.</span>
                  </div>
                ) : (
                  <LinkComOrigem className="ler-peca-imagem" to={`/item/${encodeURIComponent(p.entrada.numero)}`} aria-label={`A peça de ${p.titulo}, na ficha`}>
                    <MiniaturaDoObjeto numero={p.entrada.numero} caminho={p.entrada.miniatura} alt={p.entrada.tipo ?? `Objeto ${p.entrada.numero}`} />
                    <small className="codigo" aria-hidden="true">
                      {p.prancha ?? p.titulo}
                    </small>
                  </LinkComOrigem>
                )}
                <LinkComOrigem className="ler-ficha" to={`/item/${encodeURIComponent(p.entrada.numero)}`}>
                  Abrir a ficha completa
                  <Icon name="detalhe" size={18} />
                </LinkComOrigem>
              </div>
            )}
            {p.figuras.length > 0 && <FigurasCitadas figuras={p.figuras} titulo="Citadas na descrição" limite={limite} />}
          </div>
        ) : (
          p.figuras.length > 0 && <FigurasCitadas figuras={p.figuras} limite={limite} />
        )}

        {!computador && (!soPortugues || comIngles) && <AbasDasLinguas linguas={['pt', ...(soPortugues ? [] : (['de'] as const)), ...(comIngles ? (['en'] as const) : [])]} atual={atual} aoEscolher={setAba} id={idAba} original={p.lingua} />}

        <GradeDasLinguas computador={computador} linhas={linhas} deAberto={abertas.de && !soPortugues} enAberto={enAberto} classe={soPortugues ? `ler-linguas ler-so-pt${comIngles ? ' ler-com-ingles' : ''}` : comIngles ? 'ler-tres-linguas' : 'ler-linguas'} id={idAba} atual={atual}>
          {computador && !abertas.de && !soPortugues && <Trilho lingua="de" fonte={obraComAno(p)} linhas={linhas} aoAbrir={() => mudarAberta('de', true)} original={p.lingua} />}
          {computador && comIngles && !enAberto && <Trilho lingua="en" fonte={p.secao?.edicaoInglesa ? `tradução, ${p.secao.edicaoInglesa.ano}` : 'tradução'} linhas={linhas} aoAbrir={() => mudarAberta('en', true)} />}
          {visiveis.map((l) =>
            p.secao ? (
              <ColunaDaSecao
                key={l}
                lingua={l}
                p={p}
                secao={p.secao}
                computador={computador}
                linhas={linhas}
                aoFechar={l === 'pt' ? undefined : () => mudarAberta(l, false)}
                corrigido={l === 'de' && corrigido}
                aoMostrarCorrigido={mostrarCorrigido}
                cartao={cartao}
                hipoteses={l === 'de' || (soPortugues && l === 'pt') ? hipoteses : null}
              />
            ) : (
              <Coluna key={l} lingua={l} p={p} computador={computador} linhas={linhas} aoFechar={l === 'de' ? () => mudarAberta('de', false) : undefined} />
            ),
          )}
          {/* No computador, o mapa de cada legenda na linha da grade logo abaixo dela, na largura das colunas (§ 9); as colunas
              deixam essa linha vazia. No celular, ele fica na própria coluna, abaixo da linha. */}
          {computador &&
            linhasDosMapas(p).map(({ linha, fila }) => (
              <MapaDaLegenda
                key={linha.id}
                entradas={linha.mapa!.entradas}
                computador
                estilo={{ gridColumn: abertas.de ? '1 / -1' : '2 / -1', gridRow: `${fila}` }}
              />
            ))}
        </GradeDasLinguas>

        <PeDosVizinhos rotulo="Passo anterior e seguinte" anterior={noPe(p.anterior, p.rotuloDoTipo)} seguinte={noPe(p.seguinte, p.rotuloDoTipo)} estado={estadoAdiante} />
      </main>
      {p.secao && <CartaoDoLido cartao={cartao} />}
    </div>
  )
}

interface PropsDaColuna {
  lingua: Lingua
  p: PassoDetalhe
  computador: boolean
  linhas: number
  aoFechar?: () => void
}

/**
 * Uma língua: o cabeçalho e as linhas do passo. No computador ela ocupa uma coluna da grade e as suas linhas são as da grade
 * (subgrid): cada linha fica na mesma altura no alemão e no português.
 */
function Coluna({ lingua, p, computador, linhas, aoFechar }: PropsDaColuna) {
  const fonte =
    lingua === 'de'
      ? `${obraComAno(p)}${p.pagina !== null ? `, p. ${p.pagina}` : ''}`
      : p.linhas.some((l) => l.portugues !== null && l.estado === 'machine')
        ? 'tradução automática'
        : p.linhas.every((l) => l.portugues === null)
          ? 'sem tradução ainda'
          : 'tradução'
  const estilo: CSSProperties | undefined = computador ? { gridRow: `1 / span ${linhas}` } : undefined
  // no celular, a aba PT já diz a língua: sem o cabeçalho «Português · tradução automática» (o desenho aprovado, 01-texto)
  const comCabecalho = computador || lingua !== 'pt'
  return (
    <section className={`paragrafo-coluna paragrafo-coluna-${lingua}`} aria-label={nomeDaColuna(lingua, p.lingua)} lang={lingua === 'pt' ? undefined : langDaColuna(lingua, p.lingua)} style={estilo}>
      {comCabecalho && (
        <div className="paragrafo-cab">
          <div className="paragrafo-cab-linha">
            <span className="paragrafo-cab-nome">
              <b lang="pt-BR">{nomeDaColuna(lingua, p.lingua)}</b>
              <small lang="pt-BR">{fonte}</small>
            </span>
            {computador && aoFechar && <IconButton icon="fechar" label={`Fechar ${comArtigo(p.lingua)}`} size={18} onClick={aoFechar} />}
          </div>
        </div>
      )}
      {p.linhas.map((l) => (
        <Fragment key={l.id}>
          {l.cabecalhos && <CabecalhosDaLinha cabecalhos={l.cabecalhos} lingua={lingua} />}
          <LinhaNaLingua l={l} lingua={lingua} original={p.lingua} referencias={p.referencias} sigla={p.sigla} volume={p.volume} alvo={temAlvoNoMeio(p) && l.id === p.alvo} />
          {l.mapa && (computador ? <div className="ler-mapa-vaga" aria-hidden="true" /> : <MapaDaLegenda entradas={l.mapa.entradas} computador={false} />)}
        </Fragment>
      ))}
    </section>
  )
}

/**
 * As legendas com mapa e a linha da grade (subgrid, contada a partir de 1) logo abaixo de cada uma: o cabeçalho é a 1ª; cada
 * linha do passo ocupa uma, e cada mapa, mais uma.
 */
function linhasDosMapas(p: PassoDetalhe): { linha: LinhaDaLeitura; fila: number }[] {
  const saida: { linha: LinhaDaLeitura; fila: number }[] = []
  let fila = 1
  for (const l of p.linhas) {
    if (l.cabecalhos) fila++
    fila++
    if (!l.mapa) continue
    fila++
    saida.push({ linha: l, fila })
  }
  return saida
}

const NENHUM: readonly never[] = []
const NENHUM_NUMERO: number[] = []

/**
 * Uma linha numa língua: o rótulo do campo em cima (a descrição e os campos 3–5 da entrada), ou a etiqueta «Mapa» na própria
 * linha da legenda; no português, os termos ligados ao verbete; nas duas, os números do catálogo citados ligados ao objeto.
 * Sem português, o original com «sem tradução ainda; o original:»; com a tradução desatualizada, a marca.
 */
function LinhaNaLingua({
  l,
  lingua,
  original,
  referencias,
  sigla,
  volume,
  alvo,
}: {
  l: LinhaDaLeitura
  lingua: Lingua
  /** A língua do original da obra (o `lang` do original no lugar da tradução que falta). */
  original: string
  referencias: readonly ReferenciaDoParagrafo[]
  sigla: string
  volume: string
  alvo: boolean
}) {
  const semTraducao = lingua === 'pt' && l.portugues === null
  const texto = lingua === 'de' || semTraducao ? l.texto : l.portugues!
  const termos: readonly Termo[] = lingua === 'pt' && !semTraducao ? l.termos : NENHUM
  const comCitacoes = useComCitacoes()
  const links = useMemo(() => comCitacoes(l.id, texto, l.obras ? linksDasObras(texto, l.obras) : linksDaLinha(texto, termos, referencias, sigla, volume)), [comCitacoes, l.id, l.obras, texto, termos, referencias, sigla, volume])
  const pecas = useMemo(() => pecasDoParagrafo(texto, { termos, links }), [texto, termos, links])
  const mapa = l.rotulo === 'Mapa'
  let pos = 0
  const comInicio = pecas.map((peca) => {
    const inicio = pos
    pos += peca.texto.length
    return [peca, inicio] as const
  })
  const desenhar = (peca: (typeof pecas)[number], inicio: number) => <PecaNaLinha key={inicio} peca={peca} b={inicio} link={peca.tipo === 'link' ? links.find((k) => k.inicio <= inicio && inicio < k.fim) : undefined} />
  return (
    <div className={`ler-linha${mapa ? ' ler-linha-mapa' : ''}${alvo ? ' ler-linha-alvo' : ''}`} data-trecho={l.id} tabIndex={alvo ? -1 : undefined}>
      {l.rotulo && !mapa && (
        <span className="ler-rotulo" lang="pt-BR">
          {l.rotulo}
        </span>
      )}
      <p className={comLinhasDoLivro('paragrafo-trecho', l.id)} lang={semTraducao ? original : undefined}>
        {semTraducao && (
          <small className="paragrafo-sem-traducao" lang="pt-BR">
            sem tradução ainda; o original:{' '}
          </small>
        )}
        {lingua === 'pt' && !semTraducao && l.desatualizada && (
          <small className="paragrafo-sem-traducao ler-desatualizada" lang="pt-BR">
            tradução desatualizada
          </small>
        )}
        {mapa && (
          <span className="ler-etiqueta" lang="pt-BR">
            Mapa
          </span>
        )}
        {/* as tabelas do livro (KATZ, MAQ, YAV), em colunas (23/12/2026) */}
        <TextoEmItalico texto={lingua === 'pt' && !semTraducao ? texto : null}>
          {temQuadro(texto) ? <TextoComQuadro pecas={comInicio} desenhar={desenhar} /> : comInicio.map(([peca, inicio]) => desenhar(peca, inicio))}
        </TextoEmItalico>
        {/* as medidas da entrada da Nunn: a escala da prancha, à parte, no português (tela 1b) */}
        {lingua === 'pt' && l.escala && (
          <>
            {' '}
            <span className="medida-escala" lang="pt-BR">
              {l.escala}
            </span>
          </>
        )}
      </p>
    </div>
  )
}

function PecaNaLinha({ peca, b, link }: { peca: ReturnType<typeof pecasDoParagrafo>[number]; /** Onde a peça começa no texto (UTF-16). */ b: number; link: LinkNoTexto | undefined }) {
  const formas = useFormasEmUso()
  const doPacote = useFormasDoPacote()
  switch (peca.tipo) {
    case 'termo': {
      const { texto, nome } = exibirTermo(peca.texto, formas.get(peca.glId), doPacote?.get(peca.glId))
      return (
        <Link className="termo" to={`/verbete/${encodeURIComponent(peca.glId)}`} aria-label={nome ?? undefined}>
          <Pedaco texto={peca.texto} b={b} mostrado={texto} />
        </Link>
      )
    }
    case 'link':
      if (peca.intervalo) return <LinkDoIntervalo className="paragrafo-fig" texto={peca.texto} rotulo={peca.rotulo ?? peca.texto} intervalo={peca.intervalo} />
      return (
        // o nome acessível da remissão diz o objeto («Abrir CA00001, TESTE I: 1»); o da figura é o próprio texto
        <LinkComOrigem className="paragrafo-fig" to={peca.destino} aria-label={link && link.rotulo !== peca.texto ? link.rotulo : undefined}>
          <Pedaco texto={peca.texto} b={b} />
        </LinkComOrigem>
      )
    default:
      return <Pedaco texto={peca.texto} b={b} />
  }
}

/**
 * Os títulos que começam nesta linha, dentro do passo (q6 da decisão 93; tela 6 da Nunn): uma linha da grade antes dela, com
 * o título na língua da coluna (no português, o título traduzido, ou o alemão sem tradução).
 */
function CabecalhosDaLinha({ cabecalhos, lingua }: { cabecalhos: readonly { de: string; pt: TituloNaLingua }[]; lingua: Lingua }) {
  return (
    <div className="ler-linha ler-linha-cabecalho">
      {cabecalhos.map((c) => {
        const t: TituloNaLingua = lingua === 'de' ? { texto: c.de } : c.pt
        return (
          <h2 key={c.de} className="ler-cabecalho" lang={lingua === 'pt' && t.lang ? t.lang : undefined}>
            {t.texto}
          </h2>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// A seção do livro em capítulos (a Nunn; Tarefa 23 da Nunn, tela 1): as peças da página do § (src/telas/Paragrafo.tsx)
// ---------------------------------------------------------------------------

/** As linhas da grade da seção: o cabeçalho, um parágrafo por linha, uma por legenda, e o «Notas» e uma por nota. */
const linhasDaSecao = (s: SecaoDetalhe) => 1 + paragrafosDaLeitura(s.trechos).length + s.legendas.length + (s.notas.length > 0 ? 1 + s.notas.length : 0)

/** O rótulo da legenda de uma Abb. na seção. */
const ROTULO_DA_LEGENDA = 'Legenda'

const romano = (n: number): string => 'X'.repeat(Math.floor(n / 10)) + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10]!

/**
 * «Legenda»; no Keel, a figura de que ela é («Fig. 9»), que leva à peça: a legenda impressa não repete o número. Nas publicações do
 * usuário, a figura inteira, que se abre ampliada (27/12/2026: a figura que junta várias peças só se vê no capítulo).
 */
export function RotuloDaLegenda({ t, referencias }: { t: TrechoDoParagrafo; referencias: readonly ReferenciaDaSecao[] }) {
  const [, dele, numero] = /^PA-(KLEIN-\d{4}[a-z]?-Fig([\d.]+))-cap-/.exec(t.id) ?? []
  if (dele) {
    return (
      <span className="ler-rotulo" lang="pt-BR">
        <LinkComOrigem to={`/imagem/${encodeURIComponent(`IMG-${dele}-1`)}`}>{`Fig. ${numero}, inteira`}</LinkComOrigem>
      </span>
    )
  }
  const [, figura, prancha, letra = ''] = /^PA-KEEL-\d+-(?:f(\d+[a-z]?)|T(\d+)([a-z]?))-cap-/.exec(t.id) ?? []
  const rotulo = figura ? `Fig. ${figura}` : prancha ? `Taf. ${romano(Number(prancha))}${letra.toUpperCase()}` : null
  const peca = rotulo && referencias.find((r) => r.apelidos.some((a) => a.toLowerCase().endsWith(`, ${rotulo.toLowerCase()}`)))
  return (
    <span className="ler-rotulo" lang="pt-BR">
      {peca ? <LinkComOrigem to={`/item/${encodeURIComponent(peca.objeto)}`}>{rotulo}</LinkComOrigem> : (rotulo ?? ROTULO_DA_LEGENDA)}
    </span>
  )
}

interface PropsDaColunaDaSecao {
  lingua: Lingua
  p: PassoDetalhe
  secao: SecaoDetalhe
  computador: boolean
  linhas: number
  aoFechar?: () => void
  corrigido: boolean
  aoMostrarCorrigido: (sim: boolean) => void
  cartao: Cartao
  /** As citações das hipóteses (só no alemão, n8); null: nenhuma, e a coluna fica como antes. */
  hipoteses: HipotesesNoTexto | null
}

/**
 * As citações das hipóteses da seção (segunda passada da Nunn, n8): as mesmas âncoras do § do GGG (`hipotesesNoTexto`), com a
 * peça da prévia como o livro a imprime, o rótulo das figuras citadas («TESTEN Tf. 9,1», «TESTEN Gl. 12») ou, quando a seção
 * não cita a peça (a figura de subtipo na seção do tipo-pai, regra s2), o dela (`alvos`; revisão final, M1).
 */
export function hipotesesDaSecao(s: SecaoDetalhe, formas: ReadonlyMap<string, string>): HipotesesNoTexto | null {
  const pecas = [...s.figuras, ...s.alvos]
  return hipotesesNoTexto(s.hipoteses, formas, (itemId, numero) => (pecas.find((f) => f.itemId === itemId) ?? pecas.find((f) => f.numero === numero))?.origem ?? numero)
}

/**
 * Uma língua da seção: o cabeçalho (no alemão, «Mostrar o que foi corrigido» quando há correções de leitura, como no §), os
 * trechos com as chamadas de nota em `<sup>` e as menções do próprio livro em negrito (`linksDaSecao`: «Tf. 9,1–2», «Nr. 12»,
 * a remissão ao § do outro livro), as legendas das Abb. e as notas do capítulo com a numeração dele (37, 38), cada uma
 * voltando à sua chamada; no alemão, as citações das hipóteses de cada trecho e nota (n8), como no § do GGG.
 */
function ColunaDaSecao({ lingua, p, secao, computador, linhas, aoFechar, corrigido, aoMostrarCorrigido, cartao, hipoteses }: PropsDaColunaDaSecao) {
  const idNotas = useId()
  const notas = useMemo(() => secao.notas.map((n) => n.ordinal), [secao.notas])
  const saltos = useMemo(() => saltosDasNotas(secao.trechos, lingua, notas, idNotas), [secao.trechos, lingua, notas, idNotas])
  const todos: readonly TrechoDoParagrafo[] = useMemo(() => [...secao.trechos, ...secao.legendas, ...secao.notas], [secao])
  // as notas da edição inglesa têm a numeração dela e vêm no fim de cada parágrafo: as chamadas ficam sobrescritas, sem salto
  const daEdicao = lingua === 'en' && secao.edicaoInglesa !== undefined
  const chamadasDaEdicao = useMemo(() => new Map(daEdicao ? todos.map((t) => [t.id, chamadasDeNota(t.ingles ?? '').map((c) => c.numero)] as const) : []), [daEdicao, todos])
  // o alemão com edição inglesa publicada (o Keel): ele é o original, com o título impresso da seção; o inglês, uma tradução (25/12/2026)
  const doOriginal = lingua === 'de' && secao.edicaoInglesa !== undefined
  const obras = useMemo(() => new Map(todos.flatMap((t) => (t.obras ? [[t.id, t.obras] as const] : []))), [todos])
  const links = useCallback(
    (texto: string, trechoId: string) => {
      const daSecao = linksDaSecao(texto, FIGURAS_MARCADAS.has(secao.sigla) ? [] : secao.referencias, secao.remissoes, { trechoId, obra: rotuloDoLivro(secao.sigla) })
      const dele = obras.get(trechoId)
      return dele ? comObras(daSecao, linksDasObras(texto, dele)) : daSecao
    },
    [secao, obras],
  )
  const quantas = lingua === 'de' ? todos.reduce((n, t) => n + correcoesDe(t, 'de').length, 0) : 0
  const paginas = paginasDaSecao(secao.paginas)
  const fonte =
    lingua === 'en'
      ? secao.edicaoInglesa
        ? `tradução, edição de ${secao.edicaoInglesa.ano}`
        : 'tradução automática'
      : lingua === 'de'
      ? `${doOriginal ? 'original, ' : ''}${obraComAno(p)}${paginas ? `, ${paginas}` : ''}`
      : p.lingua === 'pt'
        ? ['original', paginas].filter(Boolean).join(', ')
      : todos.some((t) => t.portugues !== null && t.estado === 'machine')
        ? // o artigo em inglês com o português do próprio autor onde o livro dele diz o mesmo (24/12/2026)
          secao.trechos.some((t) => t.portugues !== null && t.estado === 'reviewed')
          ? 'tradução em parte automática'
          : 'tradução automática'
        : todos.every((t) => t.portugues === null)
          ? 'sem tradução ainda'
          : 'tradução'
  const estilo: CSSProperties | undefined = computador ? { gridRow: `1 / span ${linhas}` } : undefined
  const comCabecalho = computador || lingua !== 'pt'
  // no computador, só na coluna do português; no telefone, na língua que se lê
  const comPeca = lingua === 'pt' || !computador
  const temMiniatura = useTemMiniatura()
  const alvo = temAlvoNoMeio(p) ? p.alvo : null
  const paragrafos = useMemo(() => paragrafosDaLeitura(secao.trechos), [secao.trechos])
  // `nota`: numa linha de nota (sem chamadas nem saltos); `pedaco`: a parte de um parágrafo cortado pela virada da página
  const texto = (t: TrechoDoParagrafo, classe: string, nota = false, pedaco = false) => (
    <TextoNaLingua
      t={t}
      lingua={lingua}
      referencias={secao.referencias}
      corrigido={corrigido}
      cartao={cartao}
      classe={classe}
      nota={nota || pedaco}
      notas={nota ? undefined : daEdicao ? (chamadasDaEdicao.get(t.id) ?? NENHUM_NUMERO) : notas}
      saltos={nota || daEdicao ? undefined : saltos}
      links={links}
      chamadaEmSup
      hipoteses={hipoteses}
      original={p.lingua}
    />
  )
  return (
    <section
      className={`paragrafo-coluna paragrafo-coluna-${lingua} ler-secao`}
      aria-label={nomeDaColuna(lingua, p.lingua)}
      lang={lingua === 'pt' ? undefined : langDaColuna(lingua, p.lingua)}
      style={estilo}
    >
      {comCabecalho && (
        <div className="paragrafo-cab">
          <div className="paragrafo-cab-linha">
            <span className="paragrafo-cab-nome">
              <b lang="pt-BR">{nomeDaColuna(lingua, p.lingua)}</b>
              <small lang="pt-BR">{fonte}</small>
            </span>
            {computador && aoFechar && <IconButton icon="fechar" label={`Fechar ${comArtigo(lingua === 'en' ? 'en' : p.lingua)}`} size={18} onClick={aoFechar} />}
          </div>
          {doOriginal && <p className="ler-titulo-original" lang={langDaColuna(lingua, p.lingua)}>{semORotulo(secao.tituloDaSecao ?? secao.caminho[secao.caminho.length - 1] ?? '', secao.titulo)}</p>}
          {lingua === 'en' && secao.tituloEmIngles && <p className="ler-titulo-ingles">{secao.tituloEmIngles}</p>}
          {quantas > 0 && (
            <button type="button" role="switch" aria-checked={corrigido} className="paragrafo-chave" lang="pt-BR" onClick={() => aoMostrarCorrigido(!corrigido)}>
              <span className="paragrafo-chave-trilho" aria-hidden="true" />
              Mostrar o que foi corrigido <span className="codigo">{quantas}</span>
            </button>
          )}
        </div>
      )}
      {paragrafos.map((partes) => {
        const t = partes[0]!
        if (partes.length === 1)
          return (
            <div key={t.id} className={`ler-linha${t.id === alvo ? ' ler-linha-alvo' : ''}${comPeca && temMiniatura(t.id) ? ' ler-linha-com-peca' : ''}`} data-trecho={t.id} tabIndex={t.id === alvo ? -1 : undefined}>
              {texto(t, comVersos(t.letra?.recuada ? 'paragrafo-trecho ler-citacao' : 'paragrafo-trecho', t.id))}
              {comPeca && <MiniaturaDoCatalogo unidade={t.id} />}
            </div>
          )
        // o parágrafo que a virada da página corta: um só na leitura, cada trecho com o seu id (o alvo de um link é a parte dele)
        return (
          <div key={t.id} className="ler-linha">
            <p className="paragrafo-trecho">
              {partes.map((parte, i) => (
                <Fragment key={parte.id}>
                  {i > 0 && ' '}
                  <span className={`ler-parte${parte.id === alvo ? ' ler-linha-alvo' : ''}`} data-trecho={parte.id} tabIndex={parte.id === alvo ? -1 : undefined}>
                    {texto(parte, 'ler-parte-texto', false, true)}
                  </span>
                </Fragment>
              ))}
            </p>
          </div>
        )
      })}
      {secao.legendas.map((t) => (
        <div key={t.id} className={`ler-linha${t.id === alvo ? ' ler-linha-alvo' : ''}`} data-trecho={t.id} tabIndex={t.id === alvo ? -1 : undefined}>
          <RotuloDaLegenda t={t} referencias={secao.referencias} />
          {texto(t, comLinhasDoLivro('paragrafo-trecho', t.id))}
        </div>
      ))}
      {secao.notas.length > 0 && (
        <>
          <h3 className="paragrafo-notas-cab" id={idNotas} lang="pt-BR">
            Notas
          </h3>
          <ol className="paragrafo-notas" aria-labelledby={idNotas} style={computador ? { gridRow: `span ${secao.notas.length}` } : undefined}>
            {secao.notas.map((t) => (
              <li
                key={t.id}
                className={`paragrafo-nota${t.id === alvo ? ' ler-linha-alvo' : ''}`}
                id={saltos.nota(t.ordinal)}
                data-trecho={t.id}
                tabIndex={-1}
              >
                {saltos.primeiraChamada.has(t.ordinal) ? (
                  <Salto alvo={saltos.chamada(t.ordinal)} className="paragrafo-nota-volta" rotulo={`Voltar à chamada da nota ${t.ordinal}`}>
                    {t.ordinal}
                  </Salto>
                ) : (
                  <b>{t.ordinal}</b>
                )}
                {texto(t, 'paragrafo-nota-texto', true)}
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}
