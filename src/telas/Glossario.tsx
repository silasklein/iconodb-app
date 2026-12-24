import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { mostrarNaLista } from '../ui/mostrarNaLista'
import { Link, useLocation, useNavigationType, useParams, useSearchParams } from 'react-router'
import { lerPaineis } from '../app/rolagem'
import { facetasDoGlossario, objetosDosVerbetes, verbetesSemContagem, type VerbeteDaLista } from '../banco/consultas'
import { tabelaDoPacote, type FoldTabela } from '../busca/fold'
import { useMesclasDoGlossario, type MesclasDoGlossario } from '../glossario/mesclas'
import { useDuplicadosDoGlossario, useFormasEmUso, useObjetosPorVerbeteSkc, useEdicoesDosVerbetes, useTesauroDoUsuario, useVerbeteSkc, useVerbetesSkc } from '../glossario/doUsuario'
import { formasDaBusca, ROTULO_DO_STATUS, situacaoDoVerbete } from '../glossario/modelo'
import { restaurarVerbete } from '../glossario/operacoes'
import { GlossarioPorFacetas, GlossarioPorHierarquia } from '../glossario/ArvoreDoGlossario'
import type { NoDaLista } from '../glossario/facetas'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Espera } from '../ui/Espera'
import { Contagem } from '../ui/Contagem'
import { CampoDeFiltro } from '../ui/CampoDeFiltro'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { ListaEDetalhe } from '../ui/ListaEDetalhe'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import { useJanelaDaLista } from '../ui/useJanelaDaLista'
import { numeroPtBr } from '../ui/numero'
import { agrupar, filtrar, indexar, inicialDe, type Entrada } from './lista'
import { useFiltroNaUrl } from './useFiltroNaUrl'
import { Verbete } from './Verbete'
import './Lista.css'
import '../imagens-usuario/MarcaSkc.css'
import '../glossario/Glossario.css'

/** As abas são só por tipo; o tipo do banco (concept, name, technical) vira o nome da aba e o valor de ?tipo=. */
const TIPOS = [
  { valor: 'conceitos', rotulo: 'Conceitos', tipo: 'concept' },
  { valor: 'nomes', rotulo: 'Nomes', tipo: 'name' },
  { valor: 'tecnicos', rotulo: 'Técnicos', tipo: 'technical' },
] as const

/**
 * As vistas da lista (facetas do glossário, 18/12/2026): em ordem alfabética, por facetas (o tipo de coisa que o termo nomeia)
 * ou pela hierarquia (termo mais amplo e mais específicos). O valor de ?ver=. A página abre em «Facetas» (pedido do usuário,
 * 24/12/2026), que por isso não aparece no endereço.
 */
const VISTAS = [
  { valor: 'az', rotulo: 'A–Z' },
  { valor: 'facetas', rotulo: 'Facetas' },
  { valor: 'hierarquia', rotulo: 'Hierarquia' },
] as const
type Vista = (typeof VISTAS)[number]['valor']
const VISTA_DE_ABERTURA: Vista = 'facetas'

const plural = (n: number, um: string, varios: string) => `${numeroPtBr(n)} ${n === 1 ? um : varios}`

/**
 * Um verbete da lista: do pacote, ou do usuário (decisão 41: `skc`; a forma em uso no lugar do `pt`, e a contagem dos
 * objetos com hipótese SKC nele). Tarefa 12 (bloco 3): o tipo do verbete do usuário é o que a pessoa deu (sem ele, só em
 * "Todos"), e as formas dele em outras línguas e as variantes entram no filtro.
 */
type VerbeteNaLista = Omit<VerbeteDaLista, 'tipo' | 'objetos'> & {
  tipo: VerbeteDaLista['tipo'] | null
  /** Quantos objetos; null enquanto não se contou (a contagem demora, e só a ordem alfabética a mostra). */
  objetos: number | null
  skc: boolean
  /** A forma de antes, quando a pessoa mudou a forma em uso (Tarefa 11): não aparece, mas o filtro da lista a acha. */
  antes?: string | null
  /** As formas que o filtro acha além do `pt`: árabe, hebraico, outras línguas, variantes (e, no verbete do usuário, alemão e inglês). */
  formas?: readonly string[]
}

const indexarVerbetes = (lista: readonly VerbeteNaLista[], tabela: FoldTabela) =>
  indexar(
    lista,
    tabela,
    (v) => v.pt ?? v.de ?? v.id,
    (v) => [v.pt, v.antes, v.de, v.en, ...(v.formas ?? []), v.id].filter(Boolean).join(' '),
  )

async function carregar() {
  const [lista, tabela] = await Promise.all([verbetesSemContagem(), tabelaDoPacote()])
  const entradas = indexarVerbetes(
    lista.map((v) => ({ ...v, objetos: null, skc: false })),
    tabela,
  )
  return { entradas, tabela }
}

/**
 * As mesclas do glossário (04/12/2026): o verbete mesclado em outro sai da lista; o que fica soma os objetos dele e é achado
 * pelas formas dele (o nome, o de antes, o alemão, o inglês e as outras).
 */
function comAsMesclas(entradas: readonly Entrada<VerbeteNaLista>[], mesclas: MesclasDoGlossario, tabela: FoldTabela): Entrada<VerbeteNaLista>[] {
  const porId = new Map(entradas.map((e) => [e.item.id, e.item] as const))
  const saida: Entrada<VerbeteNaLista>[] = []
  const refazer: VerbeteNaLista[] = []
  for (const e of entradas) {
    if (mesclas.mapa.has(e.item.id)) continue
    const absorvidos = mesclas.absorvidos(e.item.id).flatMap((id) => porId.get(id) ?? [])
    if (absorvidos.length === 0) {
      saida.push(e)
      continue
    }
    refazer.push({
      ...e.item,
      objetos: e.item.objetos === null ? null : absorvidos.reduce((n, a) => n + (a.objetos ?? 0), e.item.objetos),
      formas: [...(e.item.formas ?? []), ...absorvidos.flatMap((a) => [a.pt, a.antes, a.de, a.en, ...(a.formas ?? [])].filter((x): x is string => !!x))],
    })
  }
  return [...saida, ...indexarVerbetes(refazer, tabela)].sort(porOrdem)
}

const porOrdem = (x: Entrada<VerbeteNaLista>, y: Entrada<VerbeteNaLista>) => (x.ordem < y.ordem ? -1 : x.ordem > y.ordem ? 1 : 0)

interface Linha {
  v: VerbeteNaLista
  /** Um verbete do usuário que pode ser o mesmo termo que outro (dois aparelhos o criaram sem internet). */
  duplicado: boolean
  atual: boolean
  /** "?tipo=…&revisar=1": o que a lista guarda ao abrir um verbete. */
  busca: string
}

/** Uma linha da lista. Memoizada: digitar no filtro só refaz as linhas que entram ou saem. */
const LinhaDoVerbete = memo(function LinhaDoVerbete({ v, duplicado, atual, busca }: Linha) {
  return (
    <Link
      className="lista-linha glossario-linha"
      to={{ pathname: `/verbete/${encodeURIComponent(v.id)}`, search: busca }}
      aria-current={atual ? 'page' : undefined}
      data-atual={atual ? '' : undefined}
      data-verbete={v.id}
      data-linha-da-janela=""
    >
      <span className="glossario-marca">
        {v.status === 'approved' && (
          <span role="img" aria-label="aprovado">
            <Icon name="confirmar" size={16} />
          </span>
        )}
      </span>
      <span className="lista-textos">
        <span className="lista-nome glossario-pt">{v.pt ?? v.de ?? v.id}</span>
        {v.skc ? (
          <span className="lista-sub glossario-skc">
            <span className="marca-skc">SKC</span> <span>{ROTULO_DO_STATUS[v.status]}</span>
            {duplicado && <span className="glossario-duplicado">possível duplicado</span>}
          </span>
        ) : (
          v.pt &&
          v.de && (
            <span className="lista-sub" lang="de">
              {v.de}
              {duplicado && (
                <span className="glossario-duplicado" lang="pt-BR">
                  possível duplicado
                </span>
              )}
            </span>
          )
        )}
      </span>
      {v.objetos !== null && <Contagem n={v.objetos} um="objeto" varios="objetos" />}
    </Link>
  )
})

/**
 * O Glossário (Glossario.dc.html e GlossarioRevisar.dc.html no celular, PC-Glossario.dc.html no computador).
 * É também a tela de /verbete/:id: no computador a lista fica à esquerda e o verbete à direita, sem remontar
 * a lista; no celular o verbete ocupa a tela. As abas são por tipo; "a revisar" fica no ícone de filtro; o
 * texto filtra a lista pela dobra do pacote ("mahtes" acha "Maḥteṣ"). Os verbetes do usuário (decisão 41) entram na
 * ordem, com a marca SKC e o estado; sem tipo, só aparecem em "Todos" (e em "a revisar"); com o tipo que a pessoa deu
 * (Tarefa 12), também na aba dele.
 */
export function Glossario() {
  const { id } = useParams()
  const computador = useBreakpoint() === 'computador'
  const { pathname, state } = useLocation()
  const [params, setParams] = useSearchParams()
  const tipo = TIPOS.find((t) => t.valor === params.get('tipo')) ?? null
  const revisar = params.get('revisar') === '1'
  const cargaDasFacetas = useCarregar(facetasDoGlossario)
  const facetas = cargaDasFacetas.fase === 'ok' ? cargaDasFacetas.dados : []
  /** A vista escolhida (?ver=), que acompanha os endereços da lista e dos verbetes; sem ela, a de abertura. */
  const ver = params.get('ver')
  const pedida = (ver ?? VISTA_DE_ABERTURA) as Vista
  // «Facetas» só num pacote que as tem; num pacote de antes, a vista pedida vira a ordem alfabética.
  const temFacetas = facetas.length > 0 || cargaDasFacetas.fase === 'carregando'
  const vista: Vista = pedida === 'hierarquia' || (pedida === 'facetas' && temFacetas) ? pedida : 'az'
  const [texto, setTexto] = useFiltroNaUrl()
  const consulta = useDeferredValue(texto)
  const carga = useCarregar(carregar)
  // Quantos objetos tem cada verbete: segundos no telefone, por isso só depois da lista e só para a vista que mostra o número.
  const mostraObjetos = vista === 'az' || consulta.trim() !== ''
  const [contar, setContar] = useState(false)
  if (mostraObjetos && !contar && carga.fase === 'ok') setContar(true)
  const contagem = useCarregar(async () => (contar ? objetosDosVerbetes() : null), contar ? 'contar' : '')
  const objetosPorVerbete = contagem.fase === 'ok' ? contagem.dados : null
  const rolagem = useRef<HTMLDivElement>(null)
  const doUsuario = useVerbetesSkc()
  const objetosDoUsuario = useObjetosPorVerbeteSkc()
  const formas = useFormasEmUso()
  const edicoes = useEdicoesDosVerbetes()
  const duplicados = useDuplicadosDoGlossario()
  const mesclas = useMesclasDoGlossario()
  // O que a pessoa decidiu no tesauro (faceta, tipo da relação) vale sobre o pacote na árvore.
  const tesauro = useTesauroDoUsuario()
  // Quem acabou de excluir um verbete do usuário chega aqui com o aviso e o "Restaurar" (revisão 1, M4); some ao restaurar.
  const excluidoAgora = (state as { verbeteExcluido?: { id: string; nome: string } } | null)?.verbeteExcluido ?? null
  const aindaExcluido = useVerbeteSkc(excluidoAgora?.id ?? '')?.excluido === true
  const [falhouRestaurar, setFalhouRestaurar] = useState(false)
  const restaurarRef = useRef<HTMLButtonElement>(null)
  const tituloRef = useRef<HTMLHeadingElement>(null)
  // Depois de "Restaurar o verbete" o aviso some: o foco vai para a linha do verbete restaurado (ou, se a lista a esconde, para o título).
  const [restauradoEm, setRestauradoEm] = useState<string | null>(null)
  useEffect(() => {
    if (excluidoAgora && aindaExcluido) restaurarRef.current?.focus()
  }, [excluidoAgora, aindaExcluido])
  useEffect(() => {
    if (restauradoEm === null) return
    const linha = Array.from(document.querySelectorAll<HTMLElement>('[data-verbete]')).find((el) => el.getAttribute('data-verbete') === restauradoEm)
    ;(linha ?? tituloRef.current)?.focus()
    setRestauradoEm(null)
  }, [restauradoEm, aindaExcluido])

  /** O que acompanha o endereço de um verbete: o tipo e o filtro de estado (o texto fica só na lista). */
  const busca = useMemo(() => {
    const p = new URLSearchParams()
    if (tipo) p.set('tipo', tipo.valor)
    if (revisar) p.set('revisar', '1')
    if (ver) p.set('ver', ver)
    const s = p.toString()
    return s ? `?${s}` : ''
  }, [tipo, revisar, ver])

  const daCarga = carga.fase === 'ok' ? carga.dados : null
  const doPacote = useMemo(
    () => daCarga && (objetosPorVerbete ? { ...daCarga, entradas: daCarga.entradas.map((e) => ({ ...e, item: { ...e.item, objetos: objetosPorVerbete.get(e.item.id) ?? 0 } })) } : daCarga),
    [daCarga, objetosPorVerbete],
  )
  const dados = useMemo(() => {
    if (!doPacote) return null
    // O que a pessoa fez nos verbetes do livro (Tarefa 11): a forma em uso no lugar do nome e o estado que ela deu. As linhas
    // mexidas são refeitas (o filtro acha a forma de agora e a do pacote); as outras seguem como vieram.
    // Revisão 2 (N2): um verbete do livro criado de um verbete do usuário soma os objetos das hipóteses SKC das origens (o
    // pacote não tem nenhum: as hipóteses ficam na camada); um que já era do livro conta só os do livro, como os outros.
    const mexidos = doPacote.entradas.filter((e) => formas.has(e.item.id) || edicoes.has(e.item.id) || objetosDoUsuario.has(e.item.id))
    const refeitos = indexarVerbetes(
      mexidos.map((e) => {
        const nova = formas.get(e.item.id)
        return {
          ...e.item,
          pt: nova ?? e.item.pt,
          antes: nova !== undefined ? e.item.pt : null,
          status: situacaoDoVerbete(edicoes.get(e.item.id) ?? null, e.item.pt ?? e.item.de ?? e.item.id, e.item.status).status,
          objetos: e.item.objetos === null ? null : e.item.objetos + (objetosDoUsuario.get(e.item.id) ?? 0),
        }
      }),
      doPacote.tabela,
    )
    // Verbetes do usuário (decisão 41): a forma em uso no lugar do nome; a criada e as formas dos campos completos (Tarefa 12)
    // só para o filtro.
    const skc = indexarVerbetes(
      doUsuario.map((v) => ({
        id: v.id,
        tipo: v.campos.tipo,
        pt: v.emUso,
        antes: v.emUso === v.forma ? null : v.forma,
        de: null,
        en: null,
        formas: formasDaBusca(v.campos),
        status: v.status,
        objetos: objetosDoUsuario.get(v.id) ?? 0,
        skc: true,
      })),
      doPacote.tabela,
    )
    const juntas = mexidos.length === 0 && skc.length === 0 ? doPacote.entradas : [...doPacote.entradas.filter((e) => !mexidos.includes(e)), ...refeitos, ...skc].sort(porOrdem)
    const entradas = mesclas.mapa.size === 0 ? juntas : comAsMesclas(juntas, mesclas, doPacote.tabela)
    return { ...doPacote, entradas, aprovados: entradas.filter((e) => e.item.status === 'approved').length }
  }, [doPacote, doUsuario, objetosDoUsuario, formas, edicoes, mesclas])
  const dosFiltros = useMemo(() => {
    if (!dados) return []
    return tipo || revisar ? dados.entradas.filter((e) => (!tipo || e.item.tipo === tipo.tipo) && (!revisar || e.item.status === 'proposed')) : dados.entradas
  }, [dados, tipo, revisar])
  const visiveis = useMemo(() => (dados ? filtrar(dosFiltros, consulta, dados.tabela) : []), [dados, dosFiltros, consulta])
  // A árvore (Facetas, Hierarquia) vale sem texto no filtro; com texto, a lista volta à ordem alfabética.
  const emArvore = vista !== 'az' && !consulta.trim()
  const nos = useMemo(
    (): NoDaLista[] =>
      emArvore
        ? dosFiltros.map((e) => ({
            id: e.item.id,
            rotulo: e.item.pt ?? e.item.de ?? e.item.id,
            faceta: tesauro.facetas.get(e.item.id) ?? e.item.faceta,
            pai: tesauro.pais.get(e.item.id) ?? e.item.pai,
            relacao: tesauro.relacoes.get(e.item.id) ?? e.item.relacao,
          }))
        : [],
    [emArvore, dosFiltros, tesauro],
  )
  const escolhido = useMemo(() => {
    const v = id ? dados?.entradas.find((e) => e.item.id === id)?.item : undefined
    return v ? (v.pt ?? v.de ?? v.id) : undefined
  }, [dados, id])
  // A lista desenhada aos poucos (plano 7, 24/12/2026), como a da Bibliografia: são ~9 500 verbetes, e desenhá-los todos deixava o
  // celular em branco por segundos. O verbete aberto (ou o que acabou de voltar) fica sempre entre os desenhados.
  const { key: chaveDaEntrada } = useLocation()
  const tipoDeNavegacao = useNavigationType()
  const [restaurar] = useState(() => computador && tipoDeNavegacao === 'POP' && (lerPaineis()[chaveDaEntrada]?.lista ?? 0) > 0)
  const alvo = restauradoEm ?? id
  const indiceDoAlvo = useMemo(() => (alvo ? visiveis.findIndex((e) => e.item.id === alvo) : -1), [visiveis, alvo])
  const janela = useJanelaDaLista(visiveis.length, `${consulta}|${tipo?.valor ?? ''}|${revisar}`, { alvo: indiceDoAlvo, restaurar })
  const letras = useMemo(() => agrupar(visiveis.slice(janela.inicio, janela.fim), (e) => inicialDe(e.ordem)), [visiveis, janela.inicio, janela.fim])

  // No computador, abrir um verbete por link direto (ou pela Busca) leva a lista até ele.
  // Na árvore, o caminho até ele abre-se neste mesmo desenho; por isso, no quadro seguinte.
  useEffect(() => {
    if (!computador || !id) return
    const quadro = requestAnimationFrame(() => mostrarNaLista(rolagem.current?.querySelector('[data-atual]')))
    return () => cancelAnimationFrame(quadro)
  }, [computador, id, dados, facetas.length])

  const mudar = (mudanca: Record<string, string | null>) =>
    setParams(
      (atual) => {
        const novo = new URLSearchParams(atual)
        for (const [chave, valor] of Object.entries(mudanca)) valor === null ? novo.delete(chave) : novo.set(chave, valor)
        return novo
      },
      { replace: true },
    )
  const limpar = () => setTexto('', { tipo: null, revisar: null })

  if (!computador && id) return <Verbete id={id} pagina voltarPara={`/glossario${busca}`} computador={false} />

  const total = dados?.entradas.length ?? 0
  const resumo = !dados
    ? ' '
    : revisar
      ? `${numeroPtBr(visiveis.length)} a revisar · de ${plural(total, 'verbete', 'verbetes')}`
      : tipo || consulta.trim()
        ? `${numeroPtBr(visiveis.length)} de ${plural(total, 'verbete', 'verbetes')}`
        : `${plural(total, 'verbete', 'verbetes')} · ${plural(dados.aprovados, 'aprovado', 'aprovados')}`

  const lista = (
    <>
      <div className="lista-cabeca">
        <h1 ref={tituloRef} tabIndex={-1}>
          Glossário
        </h1>
        <span className="lista-apoio">{resumo}</span>
      </div>

      {excluidoAgora && aindaExcluido && (
        <p role="status" aria-label="Verbete excluído" className="glossario-excluido">
          Verbete «{excluidoAgora.nome}» excluído.{' '}
          <button
            ref={restaurarRef}
            type="button"
            className="hit forma-desfazer"
            onClick={() => {
              setFalhouRestaurar(false)
              restaurarVerbete(excluidoAgora.id).then(() => setRestauradoEm(excluidoAgora.id), () => setFalhouRestaurar(true))
            }}
          >
            Restaurar o verbete
          </button>
          {falhouRestaurar && <span role="alert"> Não foi possível restaurar; tente de novo.</span>}
        </p>
      )}

      <div className="lista-ferramentas">
        <CampoDeFiltro rotulo="Buscar no glossário" placeholder={computador ? 'português, alemão, inglês ou francês…' : 'pt, alemão, inglês, francês…'} valor={texto} aoMudar={setTexto} />
        {computador && <BotaoDeFiltro revisar={revisar} aoAlternar={() => mudar({ revisar: revisar ? null : '1' })} />}
      </div>

      <nav aria-label="Tipos" className="lista-abas">
        <Link className="hit" replace to={{ pathname, search: [revisar ? 'revisar=1' : '', ver ? `ver=${ver}` : ''].filter(Boolean).join('&').replace(/^(?=.)/, '?') }} aria-current={tipo === null ? 'page' : undefined}>
          Todos
        </Link>
        {TIPOS.map((t) => (
          <Link
            key={t.valor}
            className="hit"
            replace
            to={{ pathname, search: `?tipo=${encodeURIComponent(t.valor)}${revisar ? '&revisar=1' : ''}${ver ? `&ver=${ver}` : ''}` }}
            aria-current={tipo === t ? 'page' : undefined}
          >
            {t.rotulo}
          </Link>
        ))}
      </nav>

      <div role="group" aria-label="Ver o glossário por" className="glossario-vista">
        {VISTAS.filter((v) => v.valor !== 'facetas' || temFacetas).map((v) => (
          <button key={v.valor} type="button" aria-pressed={vista === v.valor} onClick={() => mudar({ ver: v.valor === VISTA_DE_ABERTURA ? null : v.valor })}>
            {v.rotulo}
          </button>
        ))}
      </div>
      {vista !== 'az' && !emArvore && <p className="glossario-vista-aviso">Com texto no filtro, a lista fica em ordem alfabética.</p>}

      {revisar && (
        <div className="lista-filtros">
          <button type="button" className="hit lista-filtro-etiqueta" aria-label="Tirar o filtro Estado: a revisar" onClick={() => mudar({ revisar: null })}>
            <span>
              <span>Estado:</span> a revisar
            </span>
            <Icon name="fechar" size={16} />
          </button>
          <button type="button" className="hit lista-limpar" onClick={limpar}>
            Limpar filtros
          </button>
        </div>
      )}

      {carga.fase === 'carregando' && <Espera />}
      {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}
      {dados && visiveis.length === 0 && <p className="lista-vazia">Nenhum verbete encontrado.</p>}
      {dados && emArvore && visiveis.length > 0 && vista === 'facetas' && facetas.length > 0 && <GlossarioPorFacetas nos={nos} facetas={facetas} atual={id} busca={busca} />}
      {dados && emArvore && visiveis.length > 0 && vista === 'hierarquia' && <GlossarioPorHierarquia nos={nos} atual={id} busca={busca} />}
      {dados && !emArvore && visiveis.length > 0 && (
        <div className="lista-letras lista-janela" onFocus={janela.aoFocar}>
          {janela.espacoDeCima > 0 && <div ref={janela.refDoEspacoDeCima} className="lista-espaco" aria-hidden="true" style={{ height: janela.espacoDeCima }} />}
          {letras.map((g, i) => (
            <section key={g.chave} aria-label={`Verbetes com ${g.chave}`}>
              <div className="lista-letra">
                <h2>{g.chave}</h2>
                {i === 0 && janela.inicio === 0 && <span>objetos</span>}
              </div>
              {g.entradas.map((e: Entrada<VerbeteNaLista>) => (
                <LinhaDoVerbete key={e.item.id} v={e.item} duplicado={duplicados.has(e.item.id)} atual={e.item.id === id} busca={busca} />
              ))}
            </section>
          ))}
          <div ref={janela.refDoEspaco} className="lista-espaco" aria-hidden="true" style={{ height: janela.espaco }} />
        </div>
      )}
    </>
  )

  if (computador) {
    return (
      <ListaEDetalhe
        rotulo="Lista de verbetes"
        chave={id}
        anuncio={escolhido}
        lista={<div ref={rolagem}>{lista}</div>}
        detalhe={id ? <Verbete id={id} pagina={false} voltarPara="/glossario" computador /> : <p className="detalhe-vazio">Escolha um verbete na lista.</p>}
      />
    )
  }
  return (
    <div className="lista-pagina">
      <TopoDoCelular voltar={{ href: '#/' }} busca={false} acoes={<BotaoDeFiltro revisar={revisar} aoAlternar={() => mudar({ revisar: revisar ? null : '1' })} />} />
      <main className="lista-corpo">{lista}</main>
    </div>
  )
}

function BotaoDeFiltro({ revisar, aoAlternar }: { revisar: boolean; aoAlternar: () => void }) {
  return <IconButton icon="filtro" label="Filtrar verbetes por estado: a revisar" pressionado={revisar} onClick={aoAlternar} />
}
