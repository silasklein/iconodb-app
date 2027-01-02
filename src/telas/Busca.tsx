import { alternarNaArvore } from '../busca/arvores'
import { CHAVE_SEM_COORDENADA, eRegiao } from '../sitios/regioes'
import { MapaDoResultado } from './MapaDoResultado'
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { nomeDaLingua } from '../banco/linguas'
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router'
import { LinkComOrigem, OrigemDosLinks } from '../app/OrigemDosLinks'
import { bancoJaAberto } from '../banco/cliente'
import { rotuloDoParagrafo } from '../banco/paragrafos'
import type { Verbete } from '../banco/tipos'
import '../cssl/NomesNaFicha.css'
import { comMarcasDasBases } from '../cssl/MarcaDaBase'
import {
  ESCOPOS,
  ROTULO_DO_ESCOPO,
  buscar,
  type AcertoDoUsuario,
  type Escopo,
  type ParagrafoAchado,
  type ResultadoDaBusca,
  SEM_VALOR,
} from '../busca/consulta'
import { alternarFiltro, GRUPOS, grupoValido, quantosFiltros, ROTULO_DA_CHAVE, type Filtros, type GrupoDeFiltros } from '../busca/filtros'
import { ROTULO_DO_TIPO_DO_USUARIO, rotaDoAcertoDoUsuario } from '../busca/rotasDoUsuario'
import { ROTULO_DO_TIPO } from '../leitura/rotulos'
import { MAXIMO_DA_LISTA, estadoDoResultado, type EstadoVindoDaBusca, lerParametros, montarParametros, temFiltros, type ParametrosDaBusca } from '../busca/url'
import { useEstado } from '../usuario/estado'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { CartaoDeObjeto } from '../ui/CartaoDeObjeto'
import { LinhaSanfona } from '../ui/Sanfona'
import { BotaoDoMenu } from '../ui/BotaoDoMenu'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useVoltar } from '../ui/useVoltar'
import { useCarregar } from '../ui/useCarregar'
import { buscarNaCssl, type AchadoCssl } from '../cssl/consultas'
import { AchadosDaCssl } from '../cssl/AchadosDaCssl'
import { CampoDeBusca } from './CampoDeBusca'
import { GuardarEstaBusca, ListaDeGuardadas } from './BuscasGuardadas'
import { ColunaDeFiltros, ListaDeFiltros, OpcoesDoGrupo, porExtenso, resumoDaBusca } from './FiltrosDaBusca'
import './Busca.css'

const OBJETOS_POR_PAGINA = 120
const ESPERA_AO_DIGITAR_MS = 250

export const MSG_VAZIA = 'Escolha um filtro, ou escreva um termo, um sítio ou o número de um objeto (por exemplo CA00001).'
/** Sem palavra nem filtro, todos os objetos só se leem depois disto: quem abre a Busca para escrever não espera por eles. */
const ESPERA_SEM_NADA_MS = 350
export const MSG_CURTA = 'Digite ao menos 2 letras.'
const MSG_ERRO = 'Não foi possível buscar agora. Tente de novo.'

type Estado =
  | { fase: 'curta' }
  | { fase: 'buscando' }
  | { fase: 'ok'; resultado: ResultadoDaBusca; ocupado: boolean }
  | { fase: 'erro'; erro: unknown; tentarDeNovo: () => void }

const objetos = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'objeto' : 'objetos'}`
const acertosSKC = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'acerto' : 'acertos'} na sua camada`
/** "3 objetos", "1 acerto na sua camada" ou "3 objetos e 1 acerto na sua camada". */
const quantos = (objs: number, usuario: number) => [objs > 0 || usuario === 0 ? objetos(objs) : null, usuario > 0 ? acertosSKC(usuario) : null].filter(Boolean).join(' e ')

/** «2 §§», «1 §»: a contagem da aba «Texto» (Tarefa 26), que conta §§ e não objetos. */
const paragrafos = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? '§' : '§§'}`
/** Com páginas de introdução entre os achados do texto (Tarefa 5 da leitura): «1 trecho», «N trechos». */
const trechos = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'trecho' : 'trechos'}`
/** Quantos §§ o bloco «Nos §§» do «Tudo» mostra (decisão 91, a6). */
export const PARAGRAFOS_NO_TUDO = 3

const TIPO_DO_VERBETE: Record<Verbete['tipo'], string> = { concept: 'conceito', name: 'nome', technical: 'técnico' }

/**
 * O resultado da busca de `q`; refaz quando a consulta, o escopo ou os filtros mudam. Traz todos os objetos achados: «Mostrar
 * mais» só mostra mais do que já está em memória, sem buscar de novo (auditoria de código de 04/12/2026, V3).
 */
/** Outra consulta que demora mais que isto: o resultado da anterior sai da tela. */
const RESULTADO_VELHO_MS = 250

/**
 * Trocar um filtro ou o escopo deixa o resultado na tela, esmaecido, até o novo chegar. Com outra consulta escrita, o antigo só fica um
 * instante: ele responde a outra pergunta (plano 7, 24/12/2026).
 */
/** `digitando`: há uma palavra a caminho no campo; a busca sem palavra (todos os objetos, uns segundos no iPhone) não passa à frente dela. */
function useBusca(q: string, escopo: Escopo, filtros: Filtros, digitando: boolean): Estado {
  const [estado, setEstado] = useState<Estado>({ fase: 'buscando' })
  /** A consulta a que o resultado na tela responde. */
  const qDoResultado = useRef<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const tentarDeNovo = useCallback(() => setTentativa((t) => t + 1), [])
  const chave = JSON.stringify([q, escopo, filtros, tentativa])
  // A camada do usuário (notas, objetos SKC…) está na busca: uma gravação ou uma sincronização refaz o resultado.
  const doUsuario = useEstado((e) => e)
  const nada = q.trim() === '' && !temFiltros(filtros)
  const espera = nada && digitando
  useEffect(() => {
    if (espera) return
    let vivo = true
    setEstado((e) => (e.fase === 'ok' ? { ...e, ocupado: true } : { fase: 'buscando' }))
    const velho = qDoResultado.current !== q ? setTimeout(() => setEstado({ fase: 'buscando' }), RESULTADO_VELHO_MS) : undefined
    const chegou = (novo: Estado) => {
      if (!vivo) return
      clearTimeout(velho)
      qDoResultado.current = q
      setEstado(novo)
    }
    const pedir = () =>
      buscar(q, { escopo, filtros, limite: Number.POSITIVE_INFINITY, semPalavra: true }).then(
        (resultado) => chegou(resultado.curta ? { fase: 'curta' } : { fase: 'ok', resultado, ocupado: false }),
        (erro: unknown) => chegou({ fase: 'erro', erro, tentarDeNovo }),
      )
    const pedido = nada ? setTimeout(pedir, ESPERA_SEM_NADA_MS) : void pedir()
    return () => {
      vivo = false
      clearTimeout(velho)
      if (pedido !== undefined) clearTimeout(pedido)
    }
    // `chave` resume q, escopo, filtros e as tentativas ("Tentar de novo"); `doUsuario`, o estado do usuário
  }, [chave, doUsuario, espera])
  return estado
}

/**
 * O painel dos filtros do celular, no endereço: `filtrar=lista`, ou o grupo aberto (`filtrar=periodo`). Assim o Voltar (o do app, o
 * gesto do iPhone) fecha uma camada de cada vez: o grupo, a lista, o resultado.
 */
type Painel = 'lista' | GrupoDeFiltros | null
/** O que o histórico sabe de quem abriu o painel: voltar, em vez de empilhar a mesma tela. */
interface EstadoDoPainel {
  daLista?: true
  doResultado?: true
}
const painelDe = (params: URLSearchParams): Painel => {
  const p = params.get('filtrar')
  return p === 'lista' || grupoValido(p) ? p : null
}

function usePainel(atual: ParametrosDaBusca, computador: boolean) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navegar = useNavigate()
  const tipo = useNavigationType()
  const noEndereco = painelDe(params)
  const comParametros = useCallback((p: ParametrosDaBusca, painel: Painel) => {
    const novo = montarParametros(p)
    if (painel) novo.set('filtrar', painel)
    return novo
  }, [])
  // A tela de baixo ficou no histórico com os filtros de antes: ao voltar a ela, recebe os de agora.
  const antes = useRef({ chave: location.key, painel: noEndereco, parametros: atual })
  useLayoutEffect(() => {
    const a = antes.current
    antes.current = { chave: location.key, painel: noEndereco, parametros: atual }
    if (tipo !== 'POP' || a.chave === location.key || (a.painel === null && noEndereco === null)) return
    const [velho, novo] = [comParametros(atual, noEndereco), comParametros(a.parametros, noEndereco)]
    if (velho.toString() !== novo.toString()) setParams(novo, { replace: true, state: location.state })
  })
  const estado = (location.state ?? {}) as EstadoDoPainel
  const abrir = (painel: Exclude<Painel, null>, de: EstadoDoPainel) => void navegar({ search: `?${comParametros(atual, painel)}` }, { state: de })
  return {
    painel: computador ? null : noEndereco,
    abrirLista: () => abrir('lista', noEndereco === null && (atual.q.trim() !== '' || temFiltros(atual.filtros)) ? { doResultado: true } : {}),
    abrirGrupo: (g: GrupoDeFiltros) => {
      // a Busca aberta sem nada já mostra a lista: o endereço passa a dizê-lo, para o Voltar do grupo cair nela
      if (noEndereco === null) void navegar({ search: `?${comParametros(atual, 'lista')}` }, { replace: true })
      abrir(g, { ...(estado.doResultado ? { doResultado: true as const } : {}), daLista: true })
    },
    /** Do painel ao resultado: volta a ele, se foi de lá que se veio. */
    verResultado: () => {
      const passos = noEndereco === 'lista' ? 1 : estado.daLista ? 2 : 1
      if (estado.doResultado) void navegar(-passos)
      else if (noEndereco !== null && noEndereco !== 'lista' && estado.daLista) void navegar({ search: `?${comParametros(atual, null)}` }, { replace: true })
      else void navegar({ search: `?${comParametros(atual, null)}` })
    },
    /** Do grupo à lista. */
    fecharGrupo: () => (estado.daLista ? void navegar(-1) : void navegar({ search: `?${comParametros(atual, 'lista')}` }, { replace: true })),
  }
}

const SEM_CSSL: AchadoCssl[] = []

export function Busca() {
  const [params, setParams] = useSearchParams()
  const { pathname, search } = useLocation()
  const navegar = useNavigate()
  const computador = useBreakpoint() === 'computador'
  const aoVoltar = useVoltar('#/')
  const atual = useMemo(() => lerParametros(params), [params])
  const { q, escopo, filtros, vista } = atual

  const [texto, setTexto] = useState(q)
  const ultimoEnviado = useRef(q)
  const [limite, setLimite] = useState(OBJETOS_POR_PAGINA)
  const { painel, abrirLista, abrirGrupo, verResultado, fecharGrupo } = usePainel(atual, computador)

  const estadoCompleto = useBusca(q, escopo, filtros, texto.trim() !== '')
  // nem palavra (um «"» ou um «*» sozinhos não são) nem filtro
  const semNada = !temFiltros(filtros) && (q.trim() === '' || (estadoCompleto.fase === 'ok' && estadoCompleto.resultado.semPalavra === true))
  // Os primeiros `limite` objetos do resultado em memória.
  const estado = useMemo<Estado>(
    () =>
      estadoCompleto.fase === 'ok' && estadoCompleto.resultado.objetos.length > limite
        ? { ...estadoCompleto, resultado: { ...estadoCompleto.resultado, objetos: estadoCompleto.resultado.objetos.slice(0, limite) } }
        : estadoCompleto,
    [estadoCompleto, limite],
  )
  // A CSSL (o identificador «Teste-CSSL 1» ou o DOI): no «Tudo», um bloco à parte, antes dos objetos.
  const cargaDaCssl = useCarregar(() => (escopo === 'tudo' ? buscarNaCssl(q) : Promise.resolve(SEM_CSSL)), `${escopo}|${q}`)
  const daCssl = cargaDaCssl.fase === 'ok' ? cargaDaCssl.dados : SEM_CSSL

  // O endereço mudou por fora (Início, voltar, limpar filtros): o campo acompanha.
  useEffect(() => {
    if (q !== ultimoEnviado.current) {
      ultimoEnviado.current = q
      setTexto(q)
    }
  }, [q])
  // Outra consulta, escopo ou filtro: volta à primeira página.
  useEffect(() => setLimite(OBJETOS_POR_PAGINA), [q, escopo, JSON.stringify(filtros)])

  // Os parâmetros de agora, lidos na hora de agir: o temporizador de "digitar" e dois toques seguidos
  // (aba, faceta) não podem desfazer uma mudança que ainda não foi desenhada.
  const { state } = useLocation()
  const estadoDoPainel = useRef<unknown>(state)
  estadoDoPainel.current = state
  const corrente = useRef<ParametrosDaBusca>(atual)
  corrente.current = atual
  const ir = useCallback(
    (novo: Partial<ParametrosDaBusca>, substituir = true) => {
      const proximo = { ...corrente.current, ...novo }
      corrente.current = proximo
      ultimoEnviado.current = proximo.q
      setParams(
        (antes) => {
          const params = montarParametros(proximo)
          // os filtros mudam com o painel aberto; escrever uma palavra o fecha e mostra o resultado
          const aberto = painelDe(antes)
          if (aberto && (novo.q ?? '') === '') params.set('filtrar', aberto)
          return params
        },
        { replace: substituir, state: estadoDoPainel.current },
      )
    },
    [setParams],
  )

  // Digitar atualiza o resultado depois de uma pequena espera; Enter, na hora.
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(espera.current), [])
  const aoDigitar = (novo: string) => {
    setTexto(novo)
    clearTimeout(espera.current)
    espera.current = setTimeout(() => ir({ q: novo }), novo === '' ? 0 : ESPERA_AO_DIGITAR_MS)
  }
  const aoEnviar = (novo: string) => {
    clearTimeout(espera.current)
    ir({ q: novo })
  }
  // Escolher uma sugestão sai da Busca: a espera pendente da digitação não pode mais gravar ?q= (veja a BarraSuperior).
  const irPara = (caminho: string) => {
    clearTimeout(espera.current)
    navegar(caminho)
  }

  const mudarFiltros = (novos: Filtros) => ir({ filtros: novos })
  const limparFiltros = () => ir({ filtros: {} })
  // o mapa do resultado: todos os objetos, não só os da primeira página da lista
  const lugares = estadoCompleto.fase === 'ok' ? estadoCompleto.resultado.lugares : undefined
  const resumos = useMemo(() => new Map(estadoCompleto.fase === 'ok' ? estadoCompleto.resultado.objetos.map((o) => [o.numero, o] as const) : []), [estadoCompleto])
  const regiaoDoSitio = (v: string) => lugares?.find((l) => l.id === v)?.regiao

  const resultado = estado.fase === 'ok' ? estado.resultado : null
  // Só §§ (o livro em parágrafos): os rótulos de sempre; com páginas de introdução, «No texto» e «N trechos» (Tarefa 5 da leitura).
  const comPaginas = (resultado?.paginasNoTexto ?? 0) > 0
  const contarNoTexto = comPaginas ? trechos : paragrafos
  const caminhoAtual = `${pathname}${search}`
  const ocupado = estado.fase === 'ok' && estado.ocupado
  // O estado do item: o mesmo objeto para todos os cartões quando a lista cabe no teto (uma vez por resultado); passando
  // de MAXIMO_DA_LISTA, cada cartão leva uma janela em volta de si, calculada na primeira vez e guardada.
  const estadoDoCartao = useMemo(() => {
    if (!resultado) return () => undefined
    if (resultado.numeros.length <= MAXIMO_DA_LISTA) {
      const comum = estadoDoResultado(resultado.numeros, caminhoAtual)
      return () => comum
    }
    const janelas = new Map<string, EstadoVindoDaBusca>()
    return (numero: string) => {
      let e = janelas.get(numero)
      if (!e) janelas.set(numero, (e = estadoDoResultado(resultado.numeros, caminhoAtual, numero)))
      return e
    }
  }, [resultado, caminhoAtual])

  // "Mostrar mais": se o botão some (acabou a lista) ou o foco se perde, o foco vai ao primeiro cartão novo.
  const focoNoCartao = useRef<number | null>(null)
  const grade = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focoNoCartao.current === null || ocupado || !resultado) return
    const indice = focoNoCartao.current
    focoNoCartao.current = null
    const ativo = document.activeElement
    if (!ativo || ativo === document.body) grade.current?.querySelectorAll<HTMLElement>('a')[indice]?.focus()
  }, [resultado, ocupado])

  const etiquetas = porExtenso(filtros, resultado)

  // No computador o campo é o da barra superior (BarraSuperior); aqui só o do celular.
  const campo = computador ? null : (
    <CampoDeBusca
      id="busca-q"
      valor={texto}
      aoMudar={aoDigitar}
      aoEnviar={aoEnviar}
      navegar={irPara}
      atalho
      filtro={{ quantos: quantosFiltros(filtros), aberto: painel !== null || semNada, aoTocar: semNada ? () => {} : painel !== null ? verResultado : abrirLista }}
    />
  )

  const abas = (
    <div className="busca-escopos" role="group" aria-label="Escopo da busca">
      {ESCOPOS.map((e) => (
        <button
          key={e}
          type="button"
          aria-pressed={e === escopo}
          aria-label={
            resultado
              ? `${ROTULO_DO_ESCOPO[e]}, ${e === 'texto' ? contarNoTexto(resultado.contagens.texto) : quantos(resultado.contagens[e], resultado.contagensDoUsuario[e])}`
              : undefined
          }
          onClick={() => ir({ escopo: e })}
        >
          {ROTULO_DO_ESCOPO[e]}
          {resultado && (
            <span className="busca-escopo-n codigo" aria-hidden="true">
              {(resultado.contagens[e] + resultado.contagensDoUsuario[e]).toLocaleString('pt-BR')}
            </span>
          )}
        </button>
      ))}
    </div>
  )

  const filtrosAtivos = etiquetas.length > 0 && (
    <div className="busca-etiquetas">
      {etiquetas.map((e) => (
        <button
          key={`${e.chave}:${e.valor}`}
          type="button"
          className="busca-etiqueta hit"
          aria-label={`Tirar o filtro ${e.chave === 'sitio' && eRegiao(e.valor) ? 'Região' : ROTULO_DA_CHAVE[e.chave]}: ${e.rotulo}`}
          onClick={() => mudarFiltros(alternarFiltro(filtros, e.chave, e.valor))}
        >
          <span>
            {/* o período, os anos, «Sem sítio» e «Sem coordenada» dizem-se sozinhos */}
            {e.chave !== 'periodo' && e.chave !== 'anos' && e.valor !== SEM_VALOR && e.valor !== CHAVE_SEM_COORDENADA && <span className="busca-etiqueta-chave">{e.chave === 'semMotivo' ? 'sem' : e.chave === 'sitio' && eRegiao(e.valor) ? 'Região:' : `${ROTULO_DA_CHAVE[e.chave]}:`}</span>} {e.rotulo}
          </span>
          <Icon name="fechar" size={16} />
        </button>
      ))}
      <button type="button" className="busca-limpar hit" onClick={limparFiltros}>
        Limpar filtros
      </button>
    </div>
  )

  const resumo = resumoDaBusca(q, filtros, resultado)
  const anuncio =
    resultado && !semNada && (resultado.total > 0 || resultado.usuario.length > 0)
      ? quantos(resultado.total, resultado.usuario.length) + (temFiltros(filtros) ? `, ${resultado.totalSemFiltros.toLocaleString('pt-BR')} sem filtros` : '')
      : ''
  const erroAoAbrir = estado.fase === 'erro' && <AvisoDeErro erro={estado.erro} aoTentar={estado.tentarDeNovo} mensagem={MSG_ERRO} />
  const verObjetos = (
    <button type="button" className="busca-botao" onClick={verResultado}>
      {resultado ? `Ver ${objetos(resultado.total)}` : 'Ver os objetos'}
    </button>
  )

  if (!computador && painel !== null && painel !== 'lista')
    return (
      <div className="busca-pagina busca-painel">
        <div className="busca-cabecalho">
          <IconButton icon="voltar" label="Voltar aos filtros" onClick={fecharGrupo} tipPosition="start" />
        </div>
        <main className="busca-painel-corpo" aria-busy={ocupado}>
          <h1>{GRUPOS.find((g) => g.id === painel)!.rotulo}</h1>
          {erroAoAbrir || <OpcoesDoGrupo grupo={painel} resultado={resultado} filtros={filtros} aoMudar={mudarFiltros} />}
        </main>
        <div className="busca-painel-pe">{verObjetos}</div>
      </div>
    )

  // No celular, a lista de filtros e o resultado são a mesma tela com o mesmo campo: escrever nele não o troca (o teclado fica aberto).
  const naLista = !computador && (painel === 'lista' || semNada)

  return (
    <OrigemDosLinks rotulo="Busca">
      <div className={naLista ? 'busca-pagina busca-painel' : 'busca-pagina'}>
        <h1 className="so-leitor">Busca</h1>

        {!computador && (
          <div className="busca-cabecalho">
            <IconButton icon="voltar" label="Voltar" href="#/" onClick={aoVoltar} tipPosition="start" />
            <BotaoDoMenu />
          </div>
        )}

        <div className={computador ? 'busca-computador' : 'busca-celular'}>
          {computador && (
            <aside className="busca-facetas" aria-label="Filtros">
              <div className="busca-facetas-topo">
                <h2>Filtros</h2>
                {temFiltros(filtros) && (
                  <button type="button" className="busca-limpar hit" onClick={limparFiltros}>
                    Limpar
                  </button>
                )}
              </div>
              <ColunaDeFiltros resultado={resultado} filtros={filtros} aoMudar={mudarFiltros} />
            </aside>
          )}

          <main className={vista === 'mapa' && !naLista ? 'busca-principal busca-no-mapa' : 'busca-principal'} aria-busy={estado.fase === 'buscando' || ocupado}>
            {campo}
            {q.trim() !== '' && !naLista && abas}

            {/* Sempre no DOM (região viva que aparece junto com o texto não é lida): anuncia a contagem. */}
            <p className="so-leitor" role="status" data-contagem="">
              {anuncio}
            </p>

            {naLista && (
              <>
                <div className="busca-contagem busca-painel-topo">
                  <h2>Filtros</h2>
                  <span>{resultado && (semNada ? objetos(resultado.totalSemFiltros) : `${resultado.total.toLocaleString('pt-BR')} de ${resultado.totalSemFiltros.toLocaleString('pt-BR')}`)}</span>
                </div>
                <ListaDeFiltros resultado={resultado} filtros={filtros} aoAbrir={abrirGrupo} />
                {semNada && <ListaDeGuardadas />}
              </>
            )}

            {semNada && computador && (
              <>
                <div className="busca-aviso" role="status">
                  <p>{MSG_VAZIA}</p>
                  <p className="busca-aviso-menor">
                    {resultado ? `${objetos(resultado.totalSemFiltros)}. ` : ''}A busca ignora maiúsculas e acentos.
                  </p>
                </div>
                <ListaDeGuardadas />
              </>
            )}

            {estado.fase === 'curta' && (
              <div className="busca-aviso" role="status">
                <p>{MSG_CURTA}</p>
              </div>
            )}

            {estado.fase === 'buscando' && !semNada && !naLista && (
              <p className="busca-aviso" role="status">
                {/* Logo depois de abrir o app, a primeira busca espera os livros abrirem (I-3): diz o motivo. */}
                {bancoJaAberto() ? 'Buscando…' : 'Abrindo os livros…'}
              </p>
            )}

            {erroAoAbrir && <div className="busca-aviso">{erroAoAbrir}</div>}

            {resultado && !semNada && !naLista && (
              <>
                {resultado.verbeteDestaque && (
                  <VerbeteEmDestaque
                    verbete={resultado.verbeteDestaque}
                    computador={computador}
                    noTermo={resultado.contagens.termo}
                    peloVerbete={resultado.termoPeloDestaque ?? null}
                    pelosEspecificos={resultado.termoPelosEspecificos ?? 0}
                  />
                )}
                {((resultado.termosMaisEspecificos?.length ?? 0) > 0 || resultado.verbetesRelacionados.length > 0) && (
                  <TermosEmVolta especificos={resultado.termosMaisEspecificos ?? []} relacionados={resultado.verbetesRelacionados} computador={computador} />
                )}

                {filtrosAtivos}

                <section className="busca-resultados" aria-label="Resultados">
                  {escopo === 'texto' ? (
                    resultado.paragrafos.length > 0 ? (
                      <ParagrafosAchados titulo={comPaginas ? 'Trechos achados' : '§§ achados'} paragrafos={resultado.paragrafos} contar={contarNoTexto} />
                    ) : (
                      <div className="busca-aviso" role="status">
                        <p className="busca-nada">
                          Nada encontrado {resultado.comLeitura ? 'no texto' : 'nos §§'} para «{q.trim()}»
                        </p>
                        {resultado.contagens.tudo + resultado.contagensDoUsuario.tudo > 0 && (
                          <>
                            <p>
                              Em «{ROTULO_DO_ESCOPO.tudo}» há {quantos(resultado.contagens.tudo, resultado.contagensDoUsuario.tudo)}.
                            </p>
                            <button type="button" className="busca-link" onClick={() => ir({ escopo: 'tudo' })}>
                              Buscar em Tudo
                            </button>
                          </>
                        )}
                      </div>
                    )
                  ) : (
                    <>
                      {/* No celular, o texto vira um link para a aba (B-2, 04/12/2026): a grade vem logo depois do verbete. */}
                      {escopo === 'tudo' && resultado.paragrafos.length > 0 && !computador && (
                        <p className="busca-no-texto">
                          <button type="button" className="busca-link" onClick={() => ir({ escopo: 'texto' }, false)}>
                            {comPaginas ? 'No texto' : 'Nos §§'}: {contarNoTexto(resultado.paragrafos.length)}
                            <Icon name="detalhe" size={16} />
                          </button>
                        </p>
                      )}
                      {escopo === 'tudo' && resultado.paragrafos.length > 0 && computador && (
                        <ParagrafosAchados
                          titulo={comPaginas ? 'No texto' : 'Nos §§'}
                          paragrafos={resultado.paragrafos}
                          contar={contarNoTexto}
                          limite={PARAGRAFOS_NO_TUDO}
                          aoVerTodos={() => ir({ escopo: 'texto' }, false)}
                        />
                      )}
                      {resultado.total > 0 && (
                        <div className="busca-contagem">
                          <h2>{objetos(resultado.total)}</h2>
                          <span className="busca-contagem-lado">
                            {temFiltros(filtros) ? `${resultado.totalSemFiltros.toLocaleString('pt-BR')} sem filtros` : computador ? 'por número do banco' : ''}
                          </span>
                          {lugares && (
                            <IconButton icon="mapa" label={vista === 'mapa' ? 'Ver a lista' : 'Ver no mapa'} pressionado={vista === 'mapa'} onClick={() => ir({ vista: vista === 'mapa' ? undefined : 'mapa' })} />
                          )}
                          <GuardarEstaBusca parametros={atual} resumo={resumo} />
                        </div>
                      )}

                      {daCssl.length > 0 && <AchadosDaCssl achados={daCssl} />}
                      {resultado.total === 0 && resultado.usuario.length === 0 ? (
                        resultado.paragrafos.length === 0 && daCssl.length === 0 && (
                          <SemResultado q={q} escopo={escopo} resultado={resultado} aoTudo={() => ir({ escopo: 'tudo' })} aoLimpar={limparFiltros} />
                        )
                      ) : (
                        <>
                          {resultado.total > 0 && vista === 'mapa' && (
                            <MapaDoResultado
                              resultado={resultado}
                              resumos={resumos}
                              computador={computador}
                              estadoDoCartao={estadoDoCartao}
                              regioesAtivas={new Set(filtros.sitio)}
                              aoAlternarRegiao={(id) => mudarFiltros(alternarNaArvore(filtros, 'sitio', id, regiaoDoSitio))}
                              aoVerOsDe={(sitios) => ir({ filtros: { ...filtros, sitio: sitios }, vista: undefined }, false)}
                              aoVerOsDeFora={(sitios) => ir({ filtros: { ...filtros, sitio: sitios }, vista: undefined }, false)}
                              comSitio={(filtros.sitio?.length ?? 0) > 0}
                            />
                          )}
                          {resultado.total > 0 && vista !== 'mapa' && (
                            <>
                              <div className="busca-grade" ref={grade} inert={ocupado}>
                                {resultado.objetos.map((o) => (
                                  <CartaoDeObjeto key={o.numero} objeto={o} grande={computador} state={estadoDoCartao(o.numero)} />
                                ))}
                              </div>
                              {resultado.objetos.length < resultado.total && (
                                <button
                                  type="button"
                                  className="busca-mais"
                                  onClick={() => {
                                    if (ocupado) return
                                    focoNoCartao.current = resultado.objetos.length
                                    setLimite((l) => l + OBJETOS_POR_PAGINA)
                                  }}
                                >
                                  Mostrar mais ({(resultado.total - resultado.objetos.length).toLocaleString('pt-BR')})
                                </button>
                              )}
                            </>
                          )}
                          {resultado.usuario.length > 0 && <AcertosDoUsuario acertos={resultado.usuario} />}
                        </>
                      )}
                    </>
                  )}
                </section>
              </>
            )}
          </main>
        </div>

        {naLista && !semNada && (
          <div className="busca-painel-pe">
            {temFiltros(filtros) && (
              <button type="button" className="busca-link" onClick={limparFiltros}>
                Limpar
              </button>
            )}
            {verObjetos}
          </div>
        )}
      </div>
    </OrigemDosLinks>
  )
}

/** Os nomes de uma lista de verbetes, cada um com o link à página dele. */
function ListaDeVerbetes({ verbetes }: { verbetes: { id: string; rotulo: string }[] }) {
  return (
    <>
      {verbetes.map((v, i) => (
        <span key={v.id}>
          {i > 0 && ', '}
          <Link to={`/verbete/${encodeURIComponent(v.id)}`}>{v.rotulo}</Link>
        </span>
      ))}
    </>
  )
}

/** Quantos termos mais específicos a linha mostra antes de «e mais N». */
const ESPECIFICOS_VISIVEIS = 12
const resumoDe = (verbetes: { rotulo: string }[]) =>
  verbetes
    .slice(0, 3)
    .map((v) => v.rotulo)
    .join(', ') + (verbetes.length > 3 ? ', …' : '')

/**
 * Os termos em volta do achado, em duas linhas que abrem e fecham (sanfonas, 18/12/2026): «Mais específicos» (os termos abaixo
 * dos achados na hierarquia do glossário que não casam com a consulta; busca hierárquica) e «Ver também» (os outros verbetes que
 * casam). Fechada, a linha mostra o começo da lista. No computador, «Mais específicos» começa aberta; no celular, as duas fechadas.
 */
function TermosEmVolta({
  especificos,
  relacionados,
  computador,
}: {
  especificos: { id: string; rotulo: string; objetos: number }[]
  relacionados: { id: string; rotulo: string }[]
  computador: boolean
}) {
  const [todos, setTodos] = useState(false)
  const visiveis = todos ? especificos : especificos.slice(0, ESPECIFICOS_VISIVEIS)
  return (
    <div className="busca-termos-em-volta">
      {especificos.length > 0 && (
        <LinhaSanfona id="busca:mais-especificos" titulo={`Mais específicos (${especificos.length.toLocaleString('pt-BR')})`} padrao={computador} resumo={resumoDe(especificos)}>
          <ListaDeVerbetes verbetes={visiveis} />
          {especificos.length > visiveis.length && (
            <>
              {' '}
              <button type="button" className="busca-link" onClick={() => setTodos(true)}>
                e mais {(especificos.length - visiveis.length).toLocaleString('pt-BR')}
              </button>
            </>
          )}
        </LinhaSanfona>
      )}
      {relacionados.length > 0 && (
        <LinhaSanfona id="busca:ver-tambem" titulo={`Ver também (${relacionados.length.toLocaleString('pt-BR')})`} padrao={false} resumo={resumoDe(relacionados)}>
          <ListaDeVerbetes verbetes={relacionados} />
        </LinhaSanfona>
      )}
    </div>
  )
}

/**
 * Os §§ achados (Tarefa 26, tela 4): no «Tudo», o bloco «Nos §§» com os `limite` primeiros e «Ver os N §§» (a aba «Texto»); com
 * páginas de introdução entre eles (Tarefa 5 da leitura), «No texto», «Trechos achados» e «Ver os N trechos». Na
 * aba, todos. Cada linha é um link à página do §: o livro, o § e a nota à esquerda; o recorte com o termo em destaque, na língua
 * em que casou, e o caminho em português.
 */
function ParagrafosAchados({
  titulo,
  paragrafos: lista,
  contar,
  limite,
  aoVerTodos,
}: {
  titulo: string
  paragrafos: ParagrafoAchado[]
  /** «N §§», ou «N trechos» quando há páginas de introdução entre os achados. */
  contar: (n: number) => string
  limite?: number
  aoVerTodos?: () => void
}) {
  const id = useId()
  const mostrados = limite ? lista.slice(0, limite) : lista
  return (
    <section className="busca-paragrafos" aria-labelledby={id}>
      <div className="busca-contagem">
        <h2 id={id}>{titulo}</h2>
        <span className="codigo">{lista.length.toLocaleString('pt-BR')}</span>
      </div>
      <ul className="busca-paragrafos-lista">
        {mostrados.map((p) => {
          const recorte = p.trecho.recorte.map((r) => r.texto).join('')
          // A página de introdução de uma obra de catálogo (Tarefa 5 da leitura, desenho 3): o rótulo e a etiqueta do tipo.
          const tipo = p.tipo === 'pagina' && p.rotuloDoTipo ? ROTULO_DO_TIPO[p.rotuloDoTipo] : null
          return (
            <li key={p.caminho}>
              <LinkComOrigem
                className={p.tipo === 'pagina' ? 'busca-paragrafo busca-paragrafo-pagina' : 'busca-paragrafo'}
                to={p.caminho}
                aria-label={`${p.rotulo}${tipo ? `, ${tipo}` : ''}${p.trecho.nota !== null ? `, nota ${p.trecho.nota}` : ''}: ${recorte}`}
              >
                {p.tipo === 'pagina' ? (
                  <span className="busca-paragrafo-fonte">
                    <span className="busca-paragrafo-livro">{p.rotulo}</span>
                    {tipo && <span className="busca-paragrafo-tipo">{tipo}</span>}
                  </span>
                ) : (
                  <span className="busca-paragrafo-fonte">
                    <span className="busca-paragrafo-livro">{p.sigla}</span>
                    <span className="busca-paragrafo-numero">{rotuloDoParagrafo(p.numero)}</span>
                    {p.trecho.nota !== null && <span className="busca-paragrafo-numero">nota {p.trecho.nota}</span>}
                  </span>
                )}
                <span className="busca-paragrafo-corpo">
                  <span className="busca-paragrafo-recorte" lang={p.trecho.lingua}>
                    {/* Só o original casou (B-5, 04/12/2026): a língua dele, antes do recorte */}
                    {p.trecho.lingua !== 'pt-BR' && (
                      <span lang="pt-BR">
                        <span className="busca-paragrafo-lingua codigo" aria-hidden="true">
                          {p.trecho.lingua.toUpperCase()}
                        </span>
                        <span className="so-leitor">{`em ${nomeDaLingua(p.trecho.lingua)}: `}</span>
                      </span>
                    )}
                    {p.trecho.recorte.map((r, i) => (r.forte ? <strong key={i}>{r.texto}</strong> : <span key={i}>{r.texto}</span>))}
                  </span>
                  {p.trilha.length > 0 && <span className="busca-paragrafo-trilha">{p.trilha.join(' › ')}</span>}
                </span>
              </LinkComOrigem>
            </li>
          )
        })}
      </ul>
      {limite !== undefined && lista.length > limite && aoVerTodos && (
        <button type="button" className="busca-link busca-paragrafos-todos" onClick={aoVerTodos}>
          Ver os {contar(lista.length)}
        </button>
      )}
    </section>
  )
}

/** Os acertos da camada do usuário que não são de um objeto: nota solta, coleção, sítio, hipótese. */
function AcertosDoUsuario({ acertos }: { acertos: AcertoDoUsuario[] }) {
  return (
    <section className="busca-usuario" aria-labelledby="busca-usuario-titulo">
      <div className="busca-contagem">
        <h2 id="busca-usuario-titulo">Na sua camada (SKC)</h2>
        <span>{acertos.length.toLocaleString('pt-BR')}</span>
      </div>
      <ul className="busca-usuario-lista">
        {acertos.map((a) => {
          const rota = rotaDoAcertoDoUsuario(a.tipo, a.ref)
          return (
            <li key={`${a.tipo}:${a.ref}`} className="busca-usuario-linha">
              <span className="busca-usuario-texto">
                {rota ? (
                  <LinkComOrigem className="busca-usuario-rotulo hit" to={rota}>
                    {a.rotulo}
                  </LinkComOrigem>
                ) : (
                  <span className="busca-usuario-rotulo">{a.rotulo}</span>
                )}
                <span className="busca-usuario-tipo">{ROTULO_DO_TIPO_DO_USUARIO[a.tipo] ?? a.tipo}</span>
              </span>
              <span className="busca-usuario-marca codigo" title="Da sua camada (SKC)">
                SKC
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function SemResultado({ q, escopo, resultado, aoTudo, aoLimpar }: { q: string; escopo: Escopo; resultado: ResultadoDaBusca; aoTudo: () => void; aoLimpar: () => void }) {
  const filtrado = resultado.totalSemFiltros > 0
  const noutroEscopo = escopo !== 'tudo' && resultado.contagens.tudo + resultado.contagensDoUsuario.tudo > 0
  return (
    <div className="busca-aviso" role="status">
      <p className="busca-nada">{q.trim() === '' ? 'Nenhum objeto com estes filtros' : `Nada encontrado para «${q.trim()}»`}</p>
      {filtrado && (
        <>
          <p>Sem os filtros há {objetos(resultado.totalSemFiltros)}.</p>
          <button type="button" className="busca-link" onClick={aoLimpar}>
            Limpar filtros
          </button>
        </>
      )}
      {noutroEscopo && (
        <>
          <p>
            Em «{ROTULO_DO_ESCOPO.tudo}» há {quantos(resultado.contagens.tudo, resultado.contagensDoUsuario.tudo)}.
          </p>
          <button type="button" className="busca-link" onClick={aoTudo}>
            Buscar em Tudo
          </button>
        </>
      )}
      {!filtrado && !noutroEscopo && <p className="busca-aviso-menor">Confira a grafia: a busca ignora maiúsculas e acentos.</p>}
    </div>
  )
}

function VerbeteEmDestaque({
  verbete,
  computador,
  noTermo = null,
  peloVerbete = null,
  pelosEspecificos = 0,
}: {
  verbete: Verbete
  computador: boolean
  /** Quantos objetos a aba «Termo» tem e quantos deles são do verbete (B-1): o cartão explica a diferença. */
  noTermo?: number | null
  peloVerbete?: number | null
  /** Quantos só vêm dos termos mais específicos (busca hierárquica, 18/12/2026). */
  pelosEspecificos?: number
}) {
  const n = (x: number) => x.toLocaleString('pt-BR')
  // Uma contagem só para o verbete em toda parte (B-1, 04/12/2026): «27 objetos pelo verbete», e o que a aba Termo tem a mais
  // («104 pelos termos ligados»: os outros verbetes achados e os nomes), para a soma ser a da aba.
  const aMais = noTermo !== null && peloVerbete !== null ? Math.max(0, noTermo - peloVerbete - pelosEspecificos) : 0
  const nome = verbete.pt ?? verbete.de ?? verbete.id
  const np = verbete.nomePessoal
  const rotulo = ['Verbete', np ? 'nome pessoal' : TIPO_DO_VERBETE[verbete.tipo], verbete.status === 'proposed' ? 'a revisar' : null].filter(Boolean).join(' · ')
  return (
    <section className="busca-verbete" aria-label="Verbete correspondente">
      <div className="busca-verbete-topo">
        <span className="busca-verbete-tipo">{rotulo}</span>
        <span className="busca-verbete-id codigo">{verbete.id}</span>
      </div>
      <div className="busca-verbete-nome">
        <h2>
          {nome}
          {np && verbete.he && (
            <>
              {' '}
              <span className="nome-he" lang="he" dir="rtl">
                {verbete.he}
              </span>
            </>
          )}
        </h2>
        <Link className="hit" to={`/verbete/${encodeURIComponent(verbete.id)}`}>
          Abrir verbete
        </Link>
      </div>
      <p className="busca-verbete-resumo">
        {n(verbete.objetos.length)} {verbete.objetos.length === 1 ? 'objeto' : 'objetos'} pelo verbete
        {aMais > 0 && ` · ${n(aMais)} pelos termos ligados`}
        {pelosEspecificos > 0 && (
          <>
            {' · '}
            <span className="busca-verbete-especificos">
              {n(pelosEspecificos)} pelos {computador ? 'termos mais específicos' : 'mais específicos'}
            </span>
          </>
        )}
        {np && np.elementos.map((e) => ` · ${e.forma}${e.divindade ? `, ${e.divindade.pt}` : ''}`).join('')}
        {np?.foraDaCssl && <> · fora da CSSL: {comMarcasDasBases(np.foraDaCssl)}</>}
      </p>
      {/* No celular, o verbete em 4 linhas (B-2): as línguas numa linha só; o resto, na página do verbete. */}
      {!computador && !np && (verbete.de || verbete.en) && (
        <p className="busca-verbete-linguas">
          {verbete.de && <i lang="de">{verbete.de}</i>}
          {verbete.de && verbete.en && ' · '}
          {verbete.en && <i lang="en">{verbete.en}</i>}
        </p>
      )}
      {(computador || np) && (
      <dl>
        {np && (
          <>
            <dt>Translit.</dt>
            <dd>
              <i className="nome-translit">{np.transliteracao}</i>
            </dd>
          </>
        )}
        {verbete.de && (
          <>
            <dt>Alemão</dt>
            <dd className="busca-italico">{verbete.de}</dd>
          </>
        )}
        {verbete.en && (
          <>
            <dt>Inglês</dt>
            <dd className="busca-italico">{verbete.en}</dd>
          </>
        )}
        {/* as outras línguas do verbete (`other_forms`): o francês da MAQ («maquette»), entre outras */}
        {verbete.outras.map((o) => (
          <Fragment key={`${o.lingua}|${o.forma}`}>
            <dt>{o.lingua.charAt(0).toUpperCase() + o.lingua.slice(1)}</dt>
            <dd className="busca-italico">{o.forma}</dd>
          </Fragment>
        ))}
        {verbete.pai && (
          <>
            <dt>Pai</dt>
            <dd>
              <Link to={`/verbete/${encodeURIComponent(verbete.pai.id)}`}>{verbete.pai.pt ?? verbete.pai.id}</Link>
            </dd>
          </>
        )}
        {computador && verbete.iconclass.length > 0 && (
          <>
            <dt>Iconclass</dt>
            <dd className="codigo">{verbete.iconclass.map((i) => i.notacao).join(', ')}</dd>
          </>
        )}
        {computador && verbete.sssl.length > 0 && (
          <>
            <dt>SSSL</dt>
            <dd className="codigo">{verbete.sssl.map((i) => i.codigo).join(', ')}</dd>
          </>
        )}
      </dl>
      )}
    </section>
  )
}
