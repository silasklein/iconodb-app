import { lazy, memo, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { mostrarNaLista } from '../ui/mostrarNaLista'
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router'
import { classesDosObjetos, objetosDoPacotePorSitio, objetosDosSitiosPorPeriodo, sitios } from '../banco/consultas'
import { CLASSES, classeValida, cumpre, rotuloDaClasse, type Classe } from '../banco/classes'
import { comAsClassesDaCamada, useClassesDaCamada } from '../item/classe'
import { FiltroDeClasses } from '../sitios/FiltroDeClasses'
import { useTrocasDeSitio } from '../sitios/doUsuario'
import { periodoDoNumero } from '../sitios/periodos'
import { useSitiosDaLista, type SitioDaLista } from '../sitios/sitiosDaLista'
import { restaurarSitio } from '../sitios/operacoes'
import { fold, tabelaDoPacote } from '../busca/fold'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Contagem } from '../ui/Contagem'
import { CampoDeFiltro } from '../ui/CampoDeFiltro'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { ListaEDetalhe } from '../ui/ListaEDetalhe'
import { OrigemDosLinks } from '../app/OrigemDosLinks'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import { numeroPtBr } from '../ui/numero'
import '../ui/Tooltip.css'
import { coordenadaAte5, coordenadaEmGraus } from './coordenada'
import { agrupar, filtrar, indexar, inicialDe, type Entrada, type Grupo } from './lista'
import { Sitio } from './Sitio'
import { useParametrosNaUrl } from './useParametrosNaUrl'
import { FiltroDeRegioes } from '../sitios/FiltroDeRegioes'
import { FiltroDePeriodos } from '../sitios/FiltroDePeriodos'
import { CODIGOS_DE_PERIODO } from '../sitios/periodos'
import { periodoValido, type CodigoDePeriodo } from '../objetos-skc/numeracao'
import { agruparPontos, chaveDaCoordenada, type SitioNoMapa } from '../sitios/mapa'
import { CHAVE_FORA, CHAVE_SEM_COORDENADA, REGIOES, nomeDaRegiao } from '../sitios/regioes'
import '../imagens-usuario/MarcaSkc.css'
import '../sitios/Sitios.css'
import './Lista.css'

/** Quanto a busca espera parada antes de o mapa se reenquadrar. */
const PAUSA_DA_BUSCA_NO_MAPA_MS = 300
/** O valor de agora só depois de `ms` sem mudar (o primeiro valor vale já). */
function useAposPausa<T>(valor: T, ms: number): T {
  const [atual, setAtual] = useState(valor)
  useEffect(() => {
    if (Object.is(atual, valor)) return
    const t = setTimeout(() => setAtual(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms, atual])
  return atual
}

const SEM_REGIAO = 'Sem região'

/** O mapa e o JSON dele só são baixados quando a tela do mapa aparece (decisão 36: o pacote principal não cresce). */
const Mapa = lazy(() => import('../sitios/Mapa'))

const IDS_DE_REGIAO = new Set([...REGIOES.map((r) => r.id), CHAVE_SEM_COORDENADA, CHAVE_FORA])
const SEM_DESTAQUE: ReadonlySet<string> = new Set()

async function carregar() {
  const [lista, tabela, porPeriodo, classes, pares] = await Promise.all([sitios(), tabelaDoPacote(), objetosDosSitiosPorPeriodo(), classesDosObjetos(), objetosDoPacotePorSitio()])
  return { lista, tabela, porPeriodo, classes, pares }
}

/** Um objeto do pacote num sítio, para o filtro por classe (04/12/2026): o período (do número) e a classe. */
interface ObjetoNoSitio {
  periodo: CodigoDePeriodo | null
  classe: Classe
}
/** Os objetos de um sítio que cumprem os períodos e as classes marcados (sem marcados, todos). */
const objetosNosFiltros = (objs: readonly ObjetoNoSitio[] | undefined, periodos: ReadonlySet<CodigoDePeriodo>, classes: ReadonlySet<Classe>): number =>
  (objs ?? []).reduce((n, o) => n + ((periodos.size === 0 || (o.periodo !== null && periodos.has(o.periodo))) && cumpre(o.classe, classes) ? 1 : 0), 0)

/** Os objetos de um sítio nos períodos marcados (o filtro de período, 29/11/2026). */
const objetosNosPeriodos = (s: SitioDaLista, ativos: ReadonlySet<CodigoDePeriodo>): number => [...ativos].reduce((n, p) => n + (s.porPeriodo?.get(p) ?? 0), 0)

type Entradas = Entrada<SitioDaLista>[]

/** Os nomes das regiões marcadas, na ordem das etiquetas do filtro (não na ordem dos toques). */
const nomesDasRegioesAtivas = (ativas: ReadonlySet<string>): string =>
  [...REGIOES.map((r) => r.id), CHAVE_SEM_COORDENADA, CHAVE_FORA].filter((id) => ativas.has(id)).map(nomeDaRegiao).join(', ')

/** E-5: a região no fim da linha sai da coordenada (a mesma do filtro); sem coordenada ou fora das regiões, nada. */
const regiaoDaLinha = (regiaoGeo: string): string | null => (regiaoGeo === CHAVE_SEM_COORDENADA || regiaoGeo === CHAVE_FORA ? null : nomeDaRegiao(regiaoGeo))

/**
 * Os grupos da lista (R18). Não há coluna de região nos sítios: a região é o verbete-pai do verbete que dá nome
 * ao sítio. Quando o pacote tem regiões, um grupo por região (os sem região no fim); senão uma lista só,
 * alfabética, com cabeçalho por letra. Com uma região geográfica no filtro (decisão 36), a lista é uma só, plana (como nas
 * telas SitiosMapa e PC-SitiosMapa).
 */
function gruposDa(entradas: Entradas, comRegiao: boolean, tabela: Parameters<typeof fold>[1], plana = false): (Grupo<SitioDaLista> & { regiao: boolean; plana?: boolean })[] {
  if (plana) return [{ chave: 'Sítios', entradas, regiao: false, plana: true }]
  if (!comRegiao) return agrupar(entradas, (e) => inicialDe(e.ordem)).map((g) => ({ ...g, regiao: false }))
  const porRegiao = new Map<string, Entradas>()
  for (const e of entradas) {
    const nome = e.item.regiao?.nome ?? SEM_REGIAO
    porRegiao.set(nome, [...(porRegiao.get(nome) ?? []), e])
  }
  return [...porRegiao]
    .sort(([a], [b]) => (a === SEM_REGIAO ? 1 : b === SEM_REGIAO ? -1 : fold(a, tabela) < fold(b, tabela) ? -1 : 1))
    .map(([chave, es]) => ({ chave, entradas: es, regiao: true }))
}

interface PropsDaLinha {
  s: SitioDaLista
  atual: boolean
  /** A linha está acesa: o mouse está nela ou no ponto dela no mapa. */
  aceso: boolean
  /** O ponto dela está selecionado no mapa (o cartão está aberto). */
  selecionado: boolean
  aoDestacar: (id: string | null) => void
  aoMostrar: (id: string) => void
  /** O computador usa a mira (PC-SitiosMapa); o celular, o alfinete (SitiosMapa). */
  computador: boolean
  /** Com período marcado, os objetos do sítio nesses períodos: a linha mostra «9/31» (decisão do usuário, 29/11/2026). */
  nosPeriodos: number | null
  /** Com classe marcada (04/12/2026), o leitor de tela ouve «nos filtros marcados». */
  comClasse?: boolean
}

/**
 * Uma linha da lista: o nome, a coordenada em graus e quantos objetos há lá, e «Mostrar no mapa» (PC-SitiosMapa.dc.html,
 * SitiosMapa.dc.html): leva ao ponto do sítio no mapa interno. Passar o mouse acende o ponto (e o ponto acende a linha).
 */
const LinhaDoSitio = memo(function LinhaDoSitio({ s, atual, aceso, selecionado, aoDestacar, aoMostrar, computador, nosPeriodos, comClasse = false }: PropsDaLinha) {
  const comCoordenada = s.lat !== null && s.lon !== null
  return (
    <div
      className={`sitio-linha${aceso ? ' sitio-linha-acesa' : ''}${selecionado ? ' sitio-linha-selecionada' : ''}`}
      data-sitio={s.id}
      onPointerEnter={(e) => e.pointerType === 'mouse' && aoDestacar(s.id)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && aoDestacar(null)}
      onFocus={() => aoDestacar(s.id)}
      onBlur={() => aoDestacar(null)}
    >
      <Link className="lista-linha" to={`/sitio/${encodeURIComponent(s.id)}`} aria-current={atual ? 'page' : undefined} data-atual={atual ? '' : undefined}>
        <span className="lista-textos">
          <span className="lista-nome sitio-skc">
            {s.nome}
            {s.doUsuario && <span className="marca-skc sitio-marca">SKC</span>}
          </span>
          <span className="sitio-coord">
            {[comCoordenada ? (s.coordenadaDoUsuario ? coordenadaAte5(s.lat!, s.lon!) : coordenadaEmGraus(s.lat!, s.lon!, 3)) : 'sem coordenada', regiaoDaLinha(s.regiaoGeo)].filter(Boolean).join(' · ')}
          </span>
        </span>
      </Link>
      {nosPeriodos === null ? (
        <Contagem n={s.objetos} um="objeto" varios="objetos" />
      ) : (
        <span className="lista-n">
          {numeroPtBr(nosPeriodos)}/{numeroPtBr(s.objetos)}
          <span className="so-leitor"> {s.objetos === 1 ? 'objeto' : 'objetos'}, {numeroPtBr(nosPeriodos)} {comClasse ? 'nos filtros marcados' : 'nos períodos marcados'}</span>
        </span>
      )}
      {comCoordenada ? (
        <button type="button" className="icon-button sitio-mapa sitio-mostrar" aria-label={`Mostrar ${s.nome} no mapa`} data-tip="Mostrar no mapa" onClick={() => aoMostrar(s.id)}>
          <Icon name={computador ? 'mira' : 'alfinete'} />
        </button>
      ) : (
        <span className="sitio-mapa" aria-hidden="true" />
      )}
    </div>
  )
})

/**
 * Os Sítios (Sitios.dc.html no celular, PC-Sitio.dc.html no computador), só leitura. Também é a tela de
 * /sitio/:id: no computador a lista à esquerda e o sítio à direita, sem remontar a lista; no celular o sítio
 * ocupa a tela. Tarefa 12: junta os sítios novos do usuário (marca SKC) e mostra o nome de agora dos do livro; a busca da
 * lista acha o nome de agora e o do livro; "Novo sítio" leva ao formulário.
 *
 * Tarefa 19 (decisão 36): as regiões geográficas viram etiquetas que se combinam e filtram a lista e o mapa
 * (`?regioes=levante-sul,egito` no endereço, como o texto do filtro). No computador, sem sítio aberto, o mapa ocupa o lado
 * direito (PC-SitiosMapa.dc.html); no celular, «Lista | Mapa» (`?vista=mapa`). `?foco=<sítio>` (de «Abrir no mapa») abre o mapa
 * centrado no sítio. O mapa e o JSON dele são um pacote à parte, baixado só quando o mapa aparece.
 */
export function Sitios() {
  const { id } = useParams()
  const computador = useBreakpoint() === 'computador'
  const navegar = useNavigate()
  const { key: chaveDoEndereco } = useLocation()
  const tipoDeNavegacao = useNavigationType()
  const { valores, transitorios, definir } = useParametrosNaUrl(['filtro', 'regioes', 'periodos', 'classes', 'vista'] as const, ['foco'] as const)
  const texto = valores.filtro
  const setTexto = (t: string) => definir({ filtro: t })
  const consulta = useDeferredValue(texto)
  const regioesAtivas = useMemo(() => new Set(valores.regioes.split(',').filter((r) => IDS_DE_REGIAO.has(r))), [valores.regioes])
  const periodosAtivos = useMemo(() => new Set(valores.periodos.split(',').filter(periodoValido)), [valores.periodos])
  const classesAtivas = useMemo(() => new Set(valores.classes.split(',').filter(classeValida)), [valores.classes])
  const focoDaUrl = transitorios.foco
  const vista: 'lista' | 'mapa' = valores.vista === 'mapa' || focoDaUrl ? 'mapa' : 'lista'
  const carga = useCarregar(carregar)
  const { juntos, daLista } = useSitiosDaLista(carga.fase === 'ok' ? carga.dados.lista : null, carga.fase === 'ok' ? carga.dados.porPeriodo : null)
  const rolagem = useRef<HTMLDivElement>(null)
  const { state } = useLocation() as { state: { sitioExcluido?: { id: string; nome: string } } | null }
  const [restaurando, setRestaurando] = useState<{ id: string; nome: string } | null>(state?.sitioExcluido ?? null)
  const [falhou, setFalhou] = useState(false)
  const restaurarRef = useRef<HTMLButtonElement>(null)
  // O mapa: o ponto selecionado (o cartão aberto), os sítios acesos pelo mouse e o último pedido de «Mostrar no mapa».
  const [selecionada, setSelecionada] = useState<string | null>(null)
  const [destaque, setDestaque] = useState<ReadonlySet<string>>(SEM_DESTAQUE)
  const [foco, setFoco] = useState<{ chave: string; n: number } | null>(null)
  // O aviso de "excluído" chega no estado da navegação, também quando a lista já estava montada (o computador).
  useEffect(() => {
    if (state?.sitioExcluido) setRestaurando(state.sitioExcluido)
  }, [state])
  // O foco vai a "Restaurar o sítio" quando o aviso chega (como no glossário), para quem usa o teclado.
  useEffect(() => {
    if (restaurando) restaurarRef.current?.focus()
  }, [restaurando])
  // No celular as regiões abrem e fecham; a primeira vem aberta, e quem busca vê tudo aberto.
  const [abertas, setAbertas] = useState<Record<string, boolean>>({})

  const dados = useMemo(() => {
    if (carga.fase !== 'ok' || !juntos) return null
    const { itens, busca } = juntos
    const entradas = indexar(itens, carga.dados.tabela, (s) => s.nome, (s) => busca.get(s.id) ?? s.nome)
    return { itens, entradas, tabela: carga.dados.tabela, // As regiões agrupam a lista só quando o PACOTE as tem (R18); o texto de região do usuário não muda o modo da lista.
      comRegiao: carga.dados.lista.some((s) => s.regiao !== null), comCoordenada: itens.filter((s) => s.lat !== null && s.lon !== null).length }
  }, [carga, juntos])
  // A classe do artefato (04/12/2026): os objetos do pacote de cada sítio (o da troca da pessoa, e o destino da mescla), cada um
  // uma vez, com o período e a classe. Os objetos SKC não têm classe e não entram aqui (com uma classe marcada, não contam).
  const trocas = useTrocasDeSitio()
  // a classe escolhida pela pessoa na ficha vale por cima da do pacote
  const classesDaCamada = useClassesDaCamada()
  const objetosPorSitio = useMemo(() => {
    if (carga.fase !== 'ok') return null
    const classes = comAsClassesDaCamada(carga.dados.classes, classesDaCamada)
    const destino = (sitio: string) => daLista?.destinos.get(sitio) ?? sitio
    const vistos = new Set<string>()
    const mapa = new Map<string, ObjetoNoSitio[]>()
    for (const { sitio, numero } of carga.dados.pares) {
      const troca = trocas.get(numero)
      const onde = destino(troca ? (troca.sitio ?? '') : sitio)
      if (!onde || vistos.has(`${onde}|${numero}`)) continue
      vistos.add(`${onde}|${numero}`)
      mapa.set(onde, [...(mapa.get(onde) ?? []), { periodo: periodoDoNumero(numero), classe: classes.get(numero) ?? 'sem' }])
    }
    return mapa
  }, [carga, daLista, trocas, classesDaCamada])
  // Os objetos nos períodos e classes marcados: com classe, pela lista dos objetos; só com período, como antes (com os SKC).
  const nosFiltros = useCallback(
    (s: SitioDaLista): number => (classesAtivas.size > 0 ? objetosNosFiltros(objetosPorSitio?.get(s.id), periodosAtivos, classesAtivas) : objetosNosPeriodos(s, periodosAtivos)),
    [classesAtivas, periodosAtivos, objetosPorSitio],
  )
  // Região, período e classe se cruzam; cada grupo de etiquetas conta os sítios com o filtro dos outros (não o de texto).
  const naRegiao = useCallback((s: SitioDaLista) => regioesAtivas.size === 0 || regioesAtivas.has(s.regiaoGeo), [regioesAtivas])
  const noPeriodo = useCallback((s: SitioDaLista) => (periodosAtivos.size === 0 && classesAtivas.size === 0) || nosFiltros(s) > 0, [periodosAtivos, classesAtivas, nosFiltros])
  const contagens = useMemo(() => {
    if (!dados) return null
    const porRegiao = new Map<string, number>()
    const porPeriodo = new Map<CodigoDePeriodo, number>()
    let nosPeriodos = 0
    let nasRegioes = 0
    const porClasse = new Map<Classe, number>()
    let naRegiaoENoPeriodo = 0
    for (const s of dados.itens) {
      if (noPeriodo(s)) {
        porRegiao.set(s.regiaoGeo, (porRegiao.get(s.regiaoGeo) ?? 0) + 1)
        nosPeriodos++
      }
      if (naRegiao(s)) {
        nasRegioes++
        // os períodos contam com a classe marcada (e a classe, com os períodos marcados)
        const objs = objetosPorSitio?.get(s.id)
        for (const p of CODIGOS_DE_PERIODO) {
          const n = classesAtivas.size > 0 ? objetosNosFiltros(objs, new Set([p]), classesAtivas) : (s.porPeriodo?.get(p) ?? 0)
          if (n > 0) porPeriodo.set(p, (porPeriodo.get(p) ?? 0) + 1)
        }
        if (periodosAtivos.size === 0 || objetosNosPeriodos(s, periodosAtivos) > 0) {
          naRegiaoENoPeriodo++
          for (const c of CLASSES) if (objetosNosFiltros(objs, periodosAtivos, new Set([c.codigo])) > 0) porClasse.set(c.codigo, (porClasse.get(c.codigo) ?? 0) + 1)
        }
      }
    }
    return { porRegiao, porPeriodo, porClasse: objetosPorSitio ? porClasse : null, nosPeriodos, nasRegioes, naRegiaoENoPeriodo }
  }, [dados, naRegiao, noPeriodo, objetosPorSitio, classesAtivas, periodosAtivos])
  const visiveis = useMemo(() => {
    const porTexto = dados ? filtrar(dados.entradas, consulta, dados.tabela) : []
    return regioesAtivas.size === 0 && periodosAtivos.size === 0 && classesAtivas.size === 0 ? porTexto : porTexto.filter((e) => naRegiao(e.item) && noPeriodo(e.item))
  }, [dados, consulta, regioesAtivas, periodosAtivos, classesAtivas, naRegiao, noPeriodo])
  const grupos = useMemo(() => (dados ? gruposDa(visiveis, dados.comRegiao, dados.tabela, regioesAtivas.size > 0) : []), [dados, visiveis, regioesAtivas])
  // A região que vem aberta é a primeira da lista inteira (pelo nome), não a primeira que sobrou numa busca.
  const primeiraRegiao = useMemo(() => (dados ? gruposDa(dados.entradas, dados.comRegiao, dados.tabela)[0]?.chave : undefined), [dados])
  const escolhido = useMemo(() => (id ? dados?.entradas.find((e) => e.item.id === id)?.item.nome : undefined), [dados, id])

  // Os pontos do mapa: os sítios que a lista mostra e têm coordenada, os de mesma coordenada fundidos num ponto só.
  const pontos = useMemo(
    () =>
      agruparPontos(
        visiveis
          .filter((e) => e.item.lat !== null && e.item.lon !== null)
          .map(
            (e): SitioNoMapa => ({
              id: e.item.id,
              nome: e.item.nome,
              lat: e.item.lat!,
              lon: e.item.lon!,
              objetos: e.item.objetos,
              ...(periodosAtivos.size > 0 || classesAtivas.size > 0 ? { nosPeriodos: nosFiltros(e.item) } : {}),
              regiao: e.item.regiaoGeo,
              doUsuario: e.item.doUsuario,
              aproximada: !!e.item.aproximada,
            }),
          ),
      ),
    [visiveis, periodosAtivos, classesAtivas, nosFiltros],
  )
  // O mapa se reenquadra quando o conjunto de pontos muda de propósito: a etiqueta de região na hora; a busca só depois de uma pausa,
  // para o mapa não correr a cada letra digitada (T17-C-25). Os pontos, esses, acompanham cada letra.
  const consultaDoMapa = useAposPausa(consulta.trim(), PAUSA_DA_BUSCA_NO_MAPA_MS)
  const assinatura = useMemo(
    () => `${[...regioesAtivas].sort().join(',')}|${[...periodosAtivos].sort().join(',')}|${[...classesAtivas].sort().join(',')}|${consultaDoMapa}`,
    [regioesAtivas, periodosAtivos, classesAtivas, consultaDoMapa],
  )
  const selecionados = useMemo(() => new Set(pontos.find((p) => p.chave === selecionada)?.sitios.map((s) => s.id)), [pontos, selecionada])
  useEffect(() => {
    if (selecionada !== null && !pontos.some((p) => p.chave === selecionada)) setSelecionada(null)
  }, [pontos, selecionada])

  useEffect(() => {
    if (computador && id) mostrarNaLista(rolagem.current?.querySelector('[data-atual]'))
  }, [computador, id, dados])

  /** Põe o ponto de um sítio no foco do mapa e abre o cartão dele. */
  const mostrarNoMapa = (sitioId: string, doEndereco = false) => {
    const item = dados?.itens.find((i) => i.id === sitioId)
    if (!item || item.lat === null || item.lon === null) return
    // Com o sítio aberto à direita (computador), o mapa volta ao lugar do sítio: é a rota da lista.
    if (id && !doEndereco) {
      navegar(`/sitios?foco=${encodeURIComponent(sitioId)}`)
      return
    }
    const chave = chaveDaCoordenada(item.lat, item.lon)
    // Um filtro que esconde o sítio é desfeito: «Abrir no mapa» sempre mostra o sítio.
    if (!visiveis.some((e) => e.item.id === sitioId)) definir({ filtro: '', regioes: '', periodos: '', classes: '' })
    setSelecionada(chave)
    setFoco((f) => ({ chave, n: (f?.n ?? 0) + 1 }))
    if (!computador && !doEndereco) definir({ vista: 'mapa' })
  }
  const mostrarRef = useRef(mostrarNoMapa)
  mostrarRef.current = mostrarNoMapa
  const aoMostrar = useCallback((sitioId: string) => mostrarRef.current(sitioId), [])
  const aoDestacarLinha = useCallback((sitioId: string | null) => setDestaque((atual) => (sitioId === null ? (atual.size === 0 ? atual : SEM_DESTAQUE) : atual.size === 1 && atual.has(sitioId) ? atual : new Set([sitioId]))), [])
  // «Abrir no mapa» (a página do sítio) chega com ?foco=<sítio>: abre o mapa centrado nele, uma vez por chegada. Só uma chegada
  // (PUSH ou POP) conta: as trocas do próprio endereço (REPLACE: o filtro, a vista) não centram de novo nem desfazem o filtro.
  const pendente = useRef<string | null>(null)
  useEffect(() => {
    if (focoDaUrl && tipoDeNavegacao !== 'REPLACE') pendente.current = focoDaUrl
  }, [chaveDoEndereco])
  useEffect(() => {
    // Espera a resolução dos sítios: o foco num sítio mesclado vai ao destino (Parte 2C, bloco 2).
    if (!pendente.current || !dados || !daLista) return
    const alvo = pendente.current
    pendente.current = null
    mostrarRef.current(daLista.destinos.get(alvo) ?? alvo, true)
  }, [chaveDoEndereco, focoDaUrl, dados, daLista])

  if (!computador && id) return <Sitio id={id} pagina voltarPara="/sitios" computador={false} />

  const total = dados?.entradas.length ?? 0
  const apoio = !dados
    ? ' '
    : consulta.trim()
      ? `${numeroPtBr(visiveis.length)} de ${numeroPtBr(total)} ${total === 1 ? 'sítio' : 'sítios'}`
      : `${numeroPtBr(total)} ${total === 1 ? 'sítio' : 'sítios'} · ${numeroPtBr(dados.comCoordenada)} com coordenada${dados.comRegiao ? ' · por região' : ''}`
  // Com período marcado, as regiões do celular vêm abertas, como na busca: o que sobrou fica à vista.
  const buscando = consulta.trim() !== '' || periodosAtivos.size > 0 || classesAtivas.size > 0
  const mostraMapa = !id && (computador || vista === 'mapa')
  const alternarRegiao = (regiaoId: string) => {
    const novo = new Set(regioesAtivas)
    if (!novo.delete(regiaoId)) novo.add(regiaoId)
    definir({ regioes: [...novo].join(',') })
  }
  const limparFiltro = () => definir({ regioes: '', periodos: '', classes: '', filtro: '' })
  const alternarClasse = (c: Classe) => {
    const novo = new Set(classesAtivas)
    if (!novo.delete(c)) novo.add(c)
    definir({ classes: CLASSES.map((x) => x.codigo).filter((x) => novo.has(x)).join(',') })
  }
  const alternarPeriodo = (p: CodigoDePeriodo) => {
    const novo = new Set(periodosAtivos)
    if (!novo.delete(p)) novo.add(p)
    definir({ periodos: CODIGOS_DE_PERIODO.filter((x) => novo.has(x)).join(',') })
  }

  const filtroDeRegioes = (
    <>
      <FiltroDeRegioes
        contagens={contagens?.porRegiao ?? null}
        total={contagens ? contagens.nosPeriodos : null}
        ativas={regioesAtivas}
        aoAlternar={alternarRegiao}
        aoLimpar={() => definir({ regioes: '' })}
      />
      <FiltroDePeriodos
        contagens={contagens?.porPeriodo ?? null}
        total={contagens ? contagens.nasRegioes : null}
        ativos={periodosAtivos}
        aoAlternar={alternarPeriodo}
        aoLimpar={() => definir({ periodos: '' })}
      />
      {/* No celular, o modo mapa fica com a altura de antes: a classe se escolhe na lista (o filtro continua valendo no mapa). */}
      {(computador || vista !== 'mapa') && (
      <FiltroDeClasses
        contagens={contagens?.porClasse ?? null}
        total={contagens ? contagens.naRegiaoENoPeriodo : null}
        ativas={classesAtivas}
        aoAlternar={alternarClasse}
        aoLimpar={() => definir({ classes: '' })}
      />
      )}
    </>
  )
  // O mapa é uma tela de origem (decisão 85): o objeto aberto do cartão de um ponto mostra «‹ Sítios».
  const mapa = (
    <OrigemDosLinks rotulo="Sítios">
      <Suspense
        fallback={
          <p className="mapa-carregando" role="status">
            Carregando o mapa…
          </p>
        }
      >
        <Mapa
          pontos={pontos}
          selecionada={selecionada}
          aoSelecionar={setSelecionada}
          destaque={destaque}
          aoDestacar={(ids) => setDestaque(ids ?? SEM_DESTAQUE)}
          foco={foco}
          regioesAtivas={regioesAtivas}
          aoAlternarRegiao={alternarRegiao}
          computador={computador}
          assinatura={assinatura}
        />
      </Suspense>
    </OrigemDosLinks>
  )
  const modoDoCelular = !computador && vista === 'mapa'

  const novoSitio = (
    <Link className="sitio-novo" to="/sitios/novo">
      <Icon name="adicionar" size={18} />
      Novo sítio
    </Link>
  )
  const lista = (
    <>
      <div className="lista-cabeca">
        {/* Computador: «Novo sítio» à direita do título (PC-SitiosMapa, E-5). Celular: abaixo da contagem (no modo mapa, o «+» do topo). */}
        {computador ? (
          <div className="sitios-titulo-linha">
            <h1>Sítios</h1>
            {novoSitio}
          </div>
        ) : (
          <h1>Sítios</h1>
        )}
        {!modoDoCelular && <span className="lista-apoio">{apoio}</span>}
      </div>
      {!computador && !modoDoCelular && novoSitio}
      {!computador && (
        <div className="sitios-vista" role="group" aria-label="Modo de exibição">
          <button type="button" aria-pressed={vista === 'lista'} onClick={() => definir({ vista: 'lista', foco: null })}>
            Lista
          </button>
          <button type="button" aria-pressed={vista === 'mapa'} onClick={() => definir({ vista: 'mapa' })}>
            Mapa
          </button>
        </div>
      )}
      {(!modoDoCelular || texto !== '') && (
        <div className="lista-ferramentas">
          <CampoDeFiltro rotulo="Buscar sítio" placeholder="nome antigo ou moderno…" valor={texto} aoMudar={setTexto} />
        </div>
      )}
      {filtroDeRegioes}
      {restaurando && (
        <p className="sitio-restaurar" role="status" aria-label="Sítio excluído">
          Sítio «{restaurando.nome}» excluído.{' '}
          <button
            ref={restaurarRef}
            type="button"
            className="sitio-link-botao"
            onClick={() => {
              setFalhou(false)
              restaurarSitio(restaurando.id).then(
                () => setRestaurando(null),
                () => setFalhou(true),
              )
            }}
          >
            Restaurar o sítio
          </button>
        </p>
      )}
      {falhou && (
        <p className="form-erro" role="alert">
          Não foi possível restaurar; tente de novo.
        </p>
      )}
      {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}
      {!modoDoCelular && (regioesAtivas.size > 0 || periodosAtivos.size > 0 || classesAtivas.size > 0) && dados && (
        <div className="sitios-contagem">
          <span role="status">
            {numeroPtBr(visiveis.length)} {visiveis.length === 1 ? 'sítio' : 'sítios'}
            {/* Celular: a região na faixa («8 SÍTIOS · LEVANTE NORTE», SitiosMapa); o computador só conta (PC-SitiosMapa). */}
            {!computador && regioesAtivas.size > 0 && ` · ${nomesDasRegioesAtivas(regioesAtivas)}`}
            {!computador && periodosAtivos.size > 0 && ` · ${CODIGOS_DE_PERIODO.filter((p) => periodosAtivos.has(p)).join(', ')}`}
            {!computador && classesAtivas.size > 0 && ` · ${CLASSES.filter((c) => classesAtivas.has(c.codigo)).map((c) => rotuloDaClasse(c.codigo, true)).join(', ')}`}
          </span>
          <button type="button" className="hit" onClick={limparFiltro}>
            Limpar filtro
          </button>
        </div>
      )}
      {!modoDoCelular && dados && visiveis.length === 0 && <p className="lista-vazia">Nenhum sítio encontrado.</p>}
      {!modoDoCelular && dados && visiveis.length > 0 && (
        <div className="lista-letras">
          {grupos.map((g, i) => {
            const linhas = g.entradas.map((e) => (
              <LinhaDoSitio
                key={e.item.id}
                s={e.item}
                atual={e.item.id === id}
                aceso={destaque.has(e.item.id)}
                selecionado={selecionados.has(e.item.id)}
                aoDestacar={aoDestacarLinha}
                aoMostrar={aoMostrar}
                computador={computador}
                nosPeriodos={periodosAtivos.size > 0 || classesAtivas.size > 0 ? nosFiltros(e.item) : null}
                comClasse={classesAtivas.size > 0}
              />
            ))
            if (g.plana) {
              return (
                <section key={g.chave} aria-label="Sítios das regiões escolhidas">
                  {linhas}
                </section>
              )
            }
            if (g.regiao && !computador) {
              const aberta = buscando || (abertas[g.chave] ?? g.chave === primeiraRegiao)
              return (
                <section key={g.chave}>
                  <h2 className="sitio-regiao-titulo">
                    <button type="button" className="sitio-regiao" aria-expanded={aberta} onClick={() => setAbertas((a) => ({ ...a, [g.chave]: !aberta }))}>
                      <span>
                        <strong>{g.chave}</strong>
                        <small>
                          {numeroPtBr(g.entradas.length)} {g.entradas.length === 1 ? 'sítio' : 'sítios'}
                        </small>
                      </span>
                      <Icon name={aberta ? 'recolher' : 'adicionar'} />
                    </button>
                  </h2>
                  {aberta && linhas}
                </section>
              )
            }
            return (
              <section key={g.chave} aria-label={g.regiao ? `Sítios de ${g.chave}` : `Sítios com ${g.chave}`}>
                <div className="lista-letra">
                  <h2>{g.chave}</h2>
                  <span>{g.regiao ? `${numeroPtBr(g.entradas.length)} ${g.entradas.length === 1 ? 'sítio' : 'sítios'}` : i === 0 ? 'objetos' : ''}</span>
                </div>
                {linhas}
              </section>
            )
          })}
        </div>
      )}
    </>
  )

  if (computador) {
    return (
      <ListaEDetalhe
        rotulo="Lista de sítios"
        chave={id}
        anuncio={escolhido}
        modo={id ? undefined : 'mapa'}
        listaLarga
        lista={<div ref={rolagem}>{lista}</div>}
        detalhe={id ? <Sitio id={id} pagina={false} voltarPara="/sitios" computador /> : mapa}
      />
    )
  }
  return (
    <div className={`lista-pagina${modoDoCelular ? ' lista-pagina-mapa' : ''}`}>
      {/* Modo mapa: o «Novo sítio» vira o «+» do topo, antes da lupa (SitiosMapa.dc.html, decisão 53); na lista fica o botão. */}
      <TopoDoCelular
        voltar={{ href: '#/' }}
        busca={!modoDoCelular}
        acoes={
          modoDoCelular ? (
            <>
              <IconButton icon="adicionar" label="Novo sítio" href="#/sitios/novo" />
              <IconButton icon="buscar" label="Buscar" shortcut="/" href="#/busca" />
            </>
          ) : undefined
        }
      />
      <main className="lista-corpo">
        {lista}
        {mostraMapa && <div className="sitios-mapa-celular">{mapa}</div>}
      </main>
    </div>
  )
}
