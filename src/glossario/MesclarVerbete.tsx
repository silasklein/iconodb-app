/**
 * Mesclar verbetes do glossário nas telas (04/12/2026; design: docs/superpowers/specs/2026-12-04-mesclar-verbetes-design.md),
 * como «Mesclar com outro sítio…» (src/sitios/Mesclar.tsx), com as mesmas caixas no lugar:
 * - `MesclarVerbete`: a) «Com qual verbete?» (sem o próprio e os já mesclados); b+c) «Qual fica?», os dois lado a lado, o
 *   sugerido marcado (`sugestaoDeQualFica`), e o que acontece. Só o «Mesclar» daqui grava; o foco começa em «Cancelar».
 * - `MescladosAqui`: a linha «Mesclado aqui» na página do que fica, um por mesclado, com «desfazer» e a confirmação.
 * - `useVerbetesMesclados`: os dados do pacote dos mesclados num verbete (objetos, hipóteses e grafias somam na página).
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { verbete, type Verbete as VerbeteCompleto } from '../banco/consultas'
import type { VerbeteDaLista } from '../banco/tipos'
import { listaDeVerbetes } from '../hipoteses/CampoDeTermos'
import { CampoDeEscolha, type OpcaoDeEscolha } from '../objetos-skc/CampoDeEscolha'
import { numeroPtBr } from '../ui/numero'
import { useCarregar } from '../ui/useCarregar'
import { useFormasEmUso, useObjetosPorVerbeteSkc, useVerbetesSkc } from './doUsuario'
import { useMesclasDoGlossario, sugestaoDeQualFica, type MesclasDoGlossario } from './mesclas'
import { eVerbeteSkc } from './modelo'
import { desfazerMesclaDoVerbete, mesclarVerbetes } from './operacoes'
import '../sitios/Sitios.css'
import { IconButton } from '../ui/IconButton'
import '../sitios/Mesclar.css'

const ERRO = 'Não foi possível guardar; tente de novo.'
const objetos = (n: number) => `${numeroPtBr(n)} ${n === 1 ? 'objeto' : 'objetos'}`

/** O que as caixas dizem de cada verbete: o nome dele (nunca o do destino), se é dos livros, e quantos objetos tem. */
export interface SobreOsVerbetes {
  nome(id: string): string
  doLivro(id: string): boolean
  /** Os objetos dele, com os dos mesclados nele (a contagem do Glossário). */
  objetos(id: string): number
  /** As opções de «Com qual verbete?»: os do glossário de agora (sem os mesclados em outro). */
  opcoes: readonly OpcaoDeEscolha[]
  mesclas: MesclasDoGlossario
}

export function useSobreOsVerbetes(): SobreOsVerbetes | null {
  const carga = useCarregar(listaDeVerbetes, 'verbetes')
  const formas = useFormasEmUso()
  const seus = useVerbetesSkc()
  const objetosSeus = useObjetosPorVerbeteSkc()
  const mesclas = useMesclasDoGlossario()
  const lista = carga.fase === 'ok' ? carga.dados : carga.fase === 'erro' ? [] : null
  return useMemo(() => {
    if (lista === null) return null
    const doPacote = new Map<string, VerbeteDaLista>(lista.map((v) => [v.id, v] as const))
    const nome = (id: string) => formas.get(id) ?? doPacote.get(id)?.pt ?? doPacote.get(id)?.de ?? id
    const proprios = (id: string) => (doPacote.get(id)?.objetos ?? 0) + (objetosSeus.get(id) ?? 0)
    const opcoes: OpcaoDeEscolha[] = [
      ...lista.filter((v) => !mesclas.mapa.has(v.id)).map((v) => ({ id: v.id, rotulo: nome(v.id), apoio: [v.id, 'dos livros', nome(v.id) !== v.pt ? v.pt : null, v.de].filter(Boolean).join(' · ') })),
      ...seus.map((v) => ({ id: v.id, rotulo: v.emUso, apoio: 'seu (SKC)', skc: true })),
    ]
    return {
      nome,
      doLivro: (id) => !eVerbeteSkc(id),
      objetos: (id) => mesclas.absorvidos(id).reduce((n, a) => n + proprios(a), proprios(id)),
      opcoes,
      mesclas,
    }
  }, [lista, formas, seus, objetosSeus, mesclas])
}

/** Os dados do pacote dos verbetes dos livros mesclados em `id` (os seus não têm: as hipóteses SKC vêm da camada). */
export function useVerbetesMesclados(id: string): VerbeteCompleto[] {
  const absorvidos = useMesclasDoGlossario()
    .absorvidos(id)
    .filter((x) => !eVerbeteSkc(x))
  const chave = absorvidos.join('|')
  const carga = useCarregar(async () => (await Promise.all(absorvidos.map((x) => verbete(x)))).filter((v): v is VerbeteCompleto => v !== null), `mesclados:${chave}`)
  return carga.fase === 'ok' ? carga.dados : []
}

interface Props {
  /** O verbete da página. */
  id: string
  /** O outro, já escolhido (o aviso de «possível duplicado»): a caixa abre em «Qual fica?». */
  outroInicial?: string | null
  aoFechar: () => void
}

export function MesclarVerbete({ id, outroInicial, aoFechar }: Props) {
  const sobre = useSobreOsVerbetes()
  const [outro, setOutro] = useState<string | null>(outroInicial ?? null)
  if (!sobre) return <div className="sitio-confirmar sitio-mesclar" aria-busy="true" />
  const valido = outro !== null && outro !== id && sobre.mesclas.destino(outro) === outro
  return valido ? <QualFica key={outro} id={id} outro={outro} sobre={sobre} aoFechar={aoFechar} /> : <ComQualVerbete id={id} sobre={sobre} aoEscolher={setOutro} aoFechar={aoFechar} />
}

/** a) Escolher o outro. */
function ComQualVerbete({ id, sobre, aoEscolher, aoFechar }: { id: string; sobre: SobreOsVerbetes; aoEscolher: (id: string) => void; aoFechar: () => void }) {
  const [texto, setTexto] = useState('')
  const caixa = useRef<HTMLDivElement>(null)
  const tituloId = useId()
  const validas = useMemo(() => sobre.opcoes.filter((o) => o.id !== id), [sobre, id])
  useEffect(() => caixa.current?.querySelector<HTMLInputElement>('input[role="combobox"]')?.focus(), [])
  return (
    <div ref={caixa} role="group" aria-labelledby={tituloId} className="sitio-confirmar sitio-mesclar">
      <p id={tituloId} className="sitio-mesclar-titulo">
        Mesclar {sobre.nome(id)} com outro verbete
      </p>
      <CampoDeEscolha
        rotulo="Com qual verbete?"
        valor={texto}
        aoMudarTexto={setTexto}
        opcoes={validas}
        aoEscolher={(o: OpcaoDeEscolha) => aoEscolher(o.id)}
        ajuda="Procura no nome, no número (GL-…), no nome do livro e no alemão, com ou sem diacríticos."
      />
      <div className="sitio-confirmar-botoes">
        <button type="button" className="form-botao" onClick={aoFechar}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

/** b) Qual fica, e c) a confirmação, na mesma caixa. */
function QualFica({ id, outro, sobre, aoFechar }: { id: string; outro: string; sobre: SobreOsVerbetes; aoFechar: () => void }) {
  const sugerido = sugestaoDeQualFica({ id, objetos: sobre.objetos(id) }, { id: outro, objetos: sobre.objetos(outro) })
  const [fica, setFica] = useState(sugerido)
  const [gravando, setGravando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const cancelar = useRef<HTMLButtonElement>(null)
  const tituloId = useId()
  const nomeDoGrupo = useId()
  const navegar = useNavigate()
  useEffect(() => cancelar.current?.focus(), [])
  const entra = fica === id ? outro : id
  const nomeFica = sobre.nome(fica)
  const nomeEntra = sobre.nome(entra)
  const motivo =
    sobre.objetos(id) !== sobre.objetos(outro) ? 'Sugestão: o de mais objetos fica.' : sobre.doLivro(id) !== sobre.doLivro(outro) ? 'Sugestão: o dos livros fica.' : 'Sugestão: o de número menor fica.'
  const mesclar = () => {
    setFalhou(false)
    setGravando(true)
    mesclarVerbetes(fica, entra).then(
      () => {
        aoFechar()
        navegar(`/verbete/${encodeURIComponent(fica)}`, { replace: entra === id, state: { juntos: { fica: nomeFica, entra: nomeEntra } } })
      },
      () => {
        setGravando(false)
        setFalhou(true)
      },
    )
  }
  return (
    <div role="group" aria-labelledby={tituloId} className="sitio-confirmar sitio-mesclar">
      <p id={tituloId} className="sitio-mesclar-titulo">
        Mesclar {sobre.nome(id)} e {sobre.nome(outro)}
      </p>
      <fieldset className="sitio-mesclar-qual">
        <legend>Qual fica?</legend>
        <p className="sitio-mesclar-sugestao">{motivo}</p>
        <div className="sitio-mesclar-dois">
          {[id, outro].map((x) => (
            <label key={x} className="sitio-mesclar-opcao">
              <span className="sitio-mesclar-opcao-topo">
                <input type="radio" name={nomeDoGrupo} value={x} checked={fica === x} onChange={() => setFica(x)} />
                <span className="sitio-mesclar-nome">{sobre.nome(x)}</span>
              </span>
              <span className="sitio-mesclar-apoio">{sobre.doLivro(x) ? 'dos livros' : 'seu'}</span>
              <span className="sitio-mesclar-apoio codigo">{x}</span>
              <span className="sitio-mesclar-apoio">{objetos(sobre.objetos(x))}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p aria-live="polite">
        {nomeFica} fica. {nomeEntra} sai do glossário: os objetos, as hipóteses, as notas e as grafias dele passam a {nomeFica}, e o endereço dele abre {nomeFica}.
      </p>
      <p>Nada é apagado nem copiado. Dá para desfazer depois, na página de {nomeFica}.</p>
      {falhou && (
        <p className="form-erro" role="alert">
          {ERRO}
        </p>
      )}
      <div className="sitio-confirmar-botoes">
        <button ref={cancelar} type="button" className="form-botao" onClick={aoFechar}>
          Cancelar
        </button>
        <button type="button" className="form-botao form-botao-forte" disabled={gravando} onClick={mesclar}>
          Mesclar
        </button>
      </div>
    </div>
  )
}

/**
 * A linha «Mesclado aqui»: um por mesclado (diretos e indiretos), o nome (abre a página dele, que volta aqui com o aviso),
 * «(seu)»/«(dos livros)», o número e «desfazer» (nome acessível «Desfazer a mescla de X»). A confirmação abre logo abaixo, com o
 * foco em «Cancelar»; ao fechar, o foco volta ao «desfazer». Desfeita, `aoDesfazer` (a página mostra a mensagem).
 */
export function MescladosAqui({ id, aoDesfazer }: { id: string; aoDesfazer: (nome: string) => void }) {
  const sobre = useSobreOsVerbetes()
  const mesclas = useMesclasDoGlossario()
  const absorvidos = mesclas.absorvidos(id)
  const formas = useFormasEmUso()
  const [aberto, setAberto] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const gatilhos = useRef(new Map<string, HTMLButtonElement>())
  const cancelar = useRef<HTMLButtonElement>(null)
  const ultimo = useRef<string | null>(null)
  useEffect(() => {
    if (aberto) {
      ultimo.current = aberto
      cancelar.current?.focus()
    } else if (ultimo.current) {
      gatilhos.current.get(ultimo.current)?.focus()
      ultimo.current = null
    }
  }, [aberto])
  const nome = (x: string) => sobre?.nome(x) ?? formas.get(x) ?? x
  const fica = nome(id)
  return (
    <ul className="sitio-mesclados">
      {absorvidos.map((x) => {
        const n = nome(x)
        return (
          <li key={x}>
            <span className="sitio-mesclado">
              <Link to={`/verbete/${encodeURIComponent(x)}`}>{n}</Link>
              <span>({eVerbeteSkc(x) ? 'seu' : 'dos livros'})</span>
              <span className="sitio-mesclado-id">
                <span aria-hidden="true">· </span>
                <span className="codigo">{x}</span>
              </span>
              <button
                ref={(b) => {
                  if (b) gatilhos.current.set(x, b)
                  else gatilhos.current.delete(x)
                }}
                type="button"
                className="sitio-link-botao"
                aria-expanded={aberto === x}
                aria-label={`Desfazer a mescla de ${n}`}
                onClick={() => {
                  setFalhou(false)
                  setAberto((a) => (a === x ? null : x))
                }}
              >
                desfazer
              </button>
            </span>
            {aberto === x && (
              <div role="group" aria-label={`Desfazer a mescla de ${n}?`} className="sitio-confirmar sitio-desfazer">
                <p>
                  «{n}» volta ao glossário, com os objetos, as hipóteses e as notas dele; «{fica}» fica como era antes.
                </p>
                {falhou && (
                  <p className="form-erro" role="alert">
                    {ERRO}
                  </p>
                )}
                <div className="sitio-confirmar-botoes">
                  <button ref={cancelar} type="button" className="form-botao" onClick={() => setAberto(null)}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="form-botao form-botao-forte"
                    disabled={gravando}
                    onClick={() => {
                      setFalhou(false)
                      setGravando(true)
                      // Só o «mescladoEm» dele: os que foram mesclados nele (uma cadeia) voltam junto, ainda mesclados nele.
                      desfazerMesclaDoVerbete(x).then(
                        () => {
                          setGravando(false)
                          ultimo.current = null
                          setAberto(null)
                          aoDesfazer(n)
                        },
                        () => {
                          setGravando(false)
                          setFalhou(true)
                        },
                      )
                    }}
                  >
                    Desfazer
                  </button>
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Os avisos de uma mescla na página do que ficou: «Você abriu X, que foi mesclado em Y.», «X e Y agora são um só.», e o desfazer. */
export function AvisosDaMescla({ nome, voltou }: { nome: string; voltou: string | null }) {
  const { state } = useLocation()
  const sobre = useSobreOsVerbetes()
  const s = state as { mescladoDe?: string; juntos?: { fica: string; entra: string } } | null
  return (
    <>
      {s?.mescladoDe && sobre && (
        <p className="sitio-caixa-aviso" role="status">
          Você abriu {sobre.nome(s.mescladoDe)}, que foi mesclado em {nome}.
        </p>
      )}
      {s?.juntos && (
        <p className="sitio-caixa-aviso" role="status">
          {s.juntos.fica} e {s.juntos.entra} agora são um só.
        </p>
      )}
      {voltou && (
        <p className="sitio-caixa-aviso" role="status">
          «{voltou}» voltou ao glossário.
        </p>
      )}
    </>
  )
}

/** «Mesclar com outro verbete…» e a caixa no lugar (aberta também pelo aviso de «possível duplicado», já com o outro). */
export function useMesclarNaPagina(id: string) {
  const [mesclarCom, setMesclarCom] = useState<{ outro: string | null } | null>(null)
  const [voltou, setVoltou] = useState<string | null>(null)
  const botao = (
    <div className="sitio-links sitio-links-da-pagina verbete-mesclar">
      <button type="button" className="sitio-link-botao" aria-expanded={mesclarCom !== null} onClick={() => setMesclarCom((m) => (m ? null : { outro: null }))}>
        Mesclar com outro verbete…
      </button>
    </div>
  )
  const icone = <IconButton icon="mesclar" label="Mesclar com outro verbete" expandido={mesclarCom !== null} onClick={() => setMesclarCom((m) => (m ? null : { outro: null }))} />
  const caixa = mesclarCom && (
    <div className="sitio-mesclar-lugar">
      <MesclarVerbete key={mesclarCom.outro ?? ''} id={id} outroInicial={mesclarCom.outro} aoFechar={() => setMesclarCom(null)} />
    </div>
  )
  return { botao, icone, caixa, abrirCom: (outro: string) => setMesclarCom({ outro }), voltou, setVoltou }
}

