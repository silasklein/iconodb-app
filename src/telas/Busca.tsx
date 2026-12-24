import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { nomeDaLingua } from '../banco/linguas'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { LinkComOrigem, OrigemDosLinks } from '../app/OrigemDosLinks'
import { bancoJaAberto } from '../banco/cliente'
import type { Verbete } from '../banco/tipos'
import '../cssl/NomesNaFicha.css'
import { comMarcasDasBases } from '../cssl/MarcaDaBase'
import {
  CHAVES_DE_FILTRO,
  ESCOPOS,
  ROTULO_DA_CHAVE,
  ROTULO_DO_ESCOPO,
  buscar,
  type ChaveDeFiltro,
  type AcertoDoUsuario,
  type Escopo,
  type Filtros,
  type ParagrafoAchado,
  type ResultadoDaBusca,
} from '../busca/consulta'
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
import { Facetas } from './Facetas'
import './Busca.css'

const OBJETOS_POR_PAGINA = 120
const ESPERA_AO_DIGITAR_MS = 250

export const MSG_VAZIA = 'Digite um termo, um sítio ou o número de um objeto (por exemplo CA00001).'
export const MSG_CURTA = 'Digite ao menos 2 letras.'
const MSG_ERRO = 'Não foi possível buscar agora. Tente de novo.'

type Estado =
  | { fase: 'vazia' }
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
function useBusca(q: string, escopo: Escopo, filtros: Filtros): Estado {
  const [estado, setEstado] = useState<Estado>({ fase: q.trim() === '' ? 'vazia' : 'buscando' })
  /** A consulta a que o resultado na tela responde. */
  const qDoResultado = useRef<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const tentarDeNovo = useCallback(() => setTentativa((t) => t + 1), [])
  const chave = JSON.stringify([q, escopo, filtros, tentativa])
  // A camada do usuário (notas, objetos SKC…) está na busca: uma gravação ou uma sincronização refaz o resultado.
  const doUsuario = useEstado((e) => e)
  useEffect(() => {
    if (q.trim() === '') {
      setEstado({ fase: 'vazia' })
      return
    }
    let vivo = true
    setEstado((e) => (e.fase === 'ok' ? { ...e, ocupado: true } : { fase: 'buscando' }))
    const velho = qDoResultado.current !== q ? setTimeout(() => setEstado({ fase: 'buscando' }), RESULTADO_VELHO_MS) : undefined
    const chegou = (novo: Estado) => {
      if (!vivo) return
      clearTimeout(velho)
      qDoResultado.current = q
      setEstado(novo)
    }
    buscar(q, { escopo, filtros, limite: Number.POSITIVE_INFINITY }).then(
      (resultado) => chegou(resultado.curta ? { fase: 'curta' } : resultado.vazia ? { fase: 'vazia' } : { fase: 'ok', resultado, ocupado: false }),
      (erro: unknown) => chegou({ fase: 'erro', erro, tentarDeNovo }),
    )
    return () => {
      vivo = false
      clearTimeout(velho)
    }
    // `chave` resume q, escopo, filtros e as tentativas ("Tentar de novo"); `doUsuario`, o estado do usuário
  }, [chave, doUsuario])
  return estado
}

const SEM_CSSL: AchadoCssl[] = []

export function Busca() {
  const [params, setParams] = useSearchParams()
  const { pathname, search } = useLocation()
  const navegar = useNavigate()
  const computador = useBreakpoint() === 'computador'
  const aoVoltar = useVoltar('#/')
  const atual = useMemo(() => lerParametros(params), [params])
  const { q, escopo, filtros } = atual

  const [texto, setTexto] = useState(q)
  const ultimoEnviado = useRef(q)
  const [limite, setLimite] = useState(OBJETOS_POR_PAGINA)
  const [folha, setFolha] = useState(false)

  const estadoCompleto = useBusca(q, escopo, filtros)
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
  const corrente = useRef<ParametrosDaBusca>(atual)
  corrente.current = atual
  const ir = useCallback(
    (novo: Partial<ParametrosDaBusca>, substituir = true) => {
      const proximo = { ...corrente.current, ...novo }
      corrente.current = proximo
      ultimoEnviado.current = proximo.q
      setParams(montarParametros(proximo), { replace: substituir })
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

  const alternar = (chave: ChaveDeFiltro, valor: string) => {
    const todos = corrente.current.filtros
    const lista = todos[chave] ?? []
    ir({ filtros: { ...todos, [chave]: lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor] } })
  }
  const limparFiltros = () => ir({ filtros: {} })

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

  // Etiquetas dos filtros: o rótulo vem das facetas (que sempre trazem os valores ativos).
  const etiquetas = CHAVES_DE_FILTRO.flatMap((chave) =>
    (filtros[chave] ?? []).map((valor) => ({
      chave,
      valor,
      rotulo: resultado?.facetas.find((f) => f.chave === chave)?.opcoes.find((o) => o.valor === valor)?.rotulo ?? valor,
    })),
  )

  useEffect(() => {
    if (!folha) return
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && setFolha(false)
    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [folha])
  useEffect(() => {
    if (computador) setFolha(false)
  }, [computador])

  // No computador o campo é o da barra superior (BarraSuperior); aqui só o do celular.
  const campo = computador ? null : <CampoDeBusca id="busca-q" valor={texto} aoMudar={aoDigitar} aoEnviar={aoEnviar} navegar={irPara} atalho />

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
      {computador && <span className="busca-etiquetas-titulo">Filtros ativos</span>}
      {etiquetas.map((e) => (
        <button
          key={`${e.chave}:${e.valor}`}
          type="button"
          className="busca-etiqueta hit"
          aria-label={`Tirar o filtro ${ROTULO_DA_CHAVE[e.chave]}: ${e.rotulo}`}
          onClick={() => alternar(e.chave, e.valor)}
        >
          <span>
            <span className="busca-etiqueta-chave">{ROTULO_DA_CHAVE[e.chave]}:</span> {e.rotulo}
          </span>
          <Icon name="fechar" size={16} />
        </button>
      ))}
      <button type="button" className="busca-limpar hit" onClick={limparFiltros}>
        Limpar filtros
      </button>
    </div>
  )

  return (
    <OrigemDosLinks rotulo="Busca">
      <div className="busca-pagina" inert={folha}>
        <h1 className="so-leitor">Busca</h1>

        {!computador && (
          <div className="busca-cabecalho">
            <IconButton icon="voltar" label="Voltar" href="#/" onClick={aoVoltar} tipPosition="start" />
            <span className="busca-cabecalho-acoes">
              {estado.fase === 'ok' && resultado!.facetas.length > 0 && (
                <IconButton
                  icon="filtro"
                  label="Filtrar resultados: publicação, período, sítio, tipo, nome na inscrição, elemento teofórico, nível, certeza"
                  expandido={folha}
                  abre="dialog"
                  onClick={() => setFolha(true)}
                />
              )}
              <BotaoDoMenu />
            </span>
          </div>
        )}

        <div className={computador ? 'busca-computador' : 'busca-celular'}>
          {computador && (
            <aside className="busca-facetas" aria-label="Filtros">
              <div className="busca-facetas-topo">
                <h2>Filtros</h2>
                {resultado && <span>contagem em {objetos(resultado.totalSemFiltros)}</span>}
              </div>
              {resultado && <Facetas facetas={resultado.facetas} aoAlternar={alternar} />}
              {resultado && resultado.facetas.length === 0 && <p className="busca-facetas-vazio">Não há o que filtrar nesta busca.</p>}
            </aside>
          )}

          <main className="busca-principal" aria-busy={estado.fase === 'buscando' || ocupado}>
            {campo}
            {abas}

            {/* Sempre no DOM (região viva que aparece junto com o texto não é lida): anuncia a contagem. */}
            <p className="so-leitor" role="status" data-contagem="">
              {resultado && (resultado.total > 0 || resultado.usuario.length > 0)
                ? quantos(resultado.total, resultado.usuario.length) + (temFiltros(filtros) ? `, ${resultado.totalSemFiltros.toLocaleString('pt-BR')} sem filtros` : '')
                : ''}
            </p>

            {estado.fase === 'vazia' && (
              <div className="busca-aviso" role="status">
                <p>{MSG_VAZIA}</p>
                <p className="busca-aviso-menor">A busca ignora maiúsculas e acentos.</p>
              </div>
            )}

            {estado.fase === 'curta' && (
              <div className="busca-aviso" role="status">
                <p>{MSG_CURTA}</p>
              </div>
            )}

            {estado.fase === 'buscando' && (
              <p className="busca-aviso" role="status">
                {/* Logo depois de abrir o app, a primeira busca espera os livros abrirem (I-3): diz o motivo. */}
                {bancoJaAberto() ? 'Buscando…' : 'Abrindo os livros…'}
              </p>
            )}

            {estado.fase === 'erro' && (
              <div className="busca-aviso">
                <AvisoDeErro erro={estado.erro} aoTentar={estado.tentarDeNovo} mensagem={MSG_ERRO} />
              </div>
            )}

            {resultado && (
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
                          <span>{temFiltros(filtros) ? `${resultado.totalSemFiltros.toLocaleString('pt-BR')} sem filtros` : computador ? 'por número do banco' : ''}</span>
                        </div>
                      )}

                      {daCssl.length > 0 && <AchadosDaCssl achados={daCssl} />}
                      {resultado.total === 0 && resultado.usuario.length === 0 ? (
                        resultado.paragrafos.length === 0 && daCssl.length === 0 && (
                          <SemResultado q={q} escopo={escopo} resultado={resultado} aoTudo={() => ir({ escopo: 'tudo' })} aoLimpar={limparFiltros} />
                        )
                      ) : (
                        <>
                          {resultado.total > 0 && (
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
      </div>

      {folha && resultado && <FolhaDeFiltros resultado={resultado} aoAlternar={alternar} aoLimpar={limparFiltros} aoFechar={() => setFolha(false)} />}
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
                    <span className="busca-paragrafo-numero">§ {p.numero}</span>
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
      <p className="busca-nada">Nada encontrado para «{q.trim()}»</p>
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

/** Os filtros no celular: uma folha sobre a tela (o resto fica inerte). */
function FolhaDeFiltros({
  resultado,
  aoAlternar,
  aoLimpar,
  aoFechar,
}: {
  resultado: ResultadoDaBusca
  aoAlternar: (chave: ChaveDeFiltro, valor: string) => void
  aoLimpar: () => void
  aoFechar: () => void
}) {
  const fechar = useRef<HTMLDivElement>(null)
  // Abre com o foco no botão de fechar; ao fechar, o foco volta a quem abriu.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    fechar.current?.querySelector<HTMLElement>('button, a')?.focus()
    return () => anterior?.focus?.()
  }, [])
  return (
    <div className="busca-folha" role="dialog" aria-modal="true" aria-label="Filtros">
      <div className="busca-folha-topo" ref={fechar}>
        <IconButton icon="fechar" label="Fechar os filtros" shortcut="Escape" shortcutLabel="Esc" tipPosition="start" onClick={aoFechar} />
        <h2>Filtros</h2>
      </div>
      <div className="busca-folha-corpo">
        <Facetas facetas={resultado.facetas} aoAlternar={aoAlternar} />
      </div>
      <div className="busca-folha-pe">
        <button type="button" className="busca-link" onClick={aoLimpar}>
          Limpar filtros
        </button>
        <button type="button" className="busca-botao" onClick={aoFechar}>
          Ver {objetos(resultado.total)}
        </button>
      </div>
    </div>
  )
}
