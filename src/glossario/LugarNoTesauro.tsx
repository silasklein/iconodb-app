import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { facetasDoGlossario, lugarNoTesauro, termosMaisEspecificos, type LugarNoTesauro as Lugar, type TermoComObjetos } from '../banco/consultas'
import type { FacetaDoGlossario, OrigemDaFaceta, RelacaoComPai } from '../banco/tipos'
import { caminhoDaBusca } from '../busca/url'
import { CampoDeEscolha, type OpcaoDeEscolha } from '../objetos-skc/CampoDeEscolha'
import { Linha } from '../telas/detalhe'
import { Icon } from '../ui/Icon'
import { SecaoSanfona } from '../ui/Sanfona'
import { useCarregar } from '../ui/useCarregar'
import { useFormasEmUso, useNomeVivo, useTesauroDoUsuario, useVerbetesSkc } from './doUsuario'
import { FRASE_DA_RELACAO } from './facetas'
import { nomeDoPacote, useFormasDoPacote } from './formasDoPacote'
import { decidirRelacionado, definirCorrespondencia, definirFaceta, definirRelacaoComPai, definirTermoMaisAmplo } from './operacoes'
import { RELACOES, ROTULO_DA_CORRESPONDENCIA, TIPOS_DE_CORRESPONDENCIA, type DecisaoDeRelacionado, type EsquemaExterno, type TipoDeCorrespondencia } from './tesauroDoUsuario'
import '../objetos-skc/Formulario.css'

const DE_ONDE: Record<OrigemDaFaceta, string> = {
  herdada: 'pelo termo mais amplo',
  sssl: 'pela SSSL',
  iconclass: 'pela Iconclass',
  nivel: 'pelo nível iconológico das hipóteses',
  nome_pessoal: 'nome pessoal',
  decisao: 'pela revisão em lotes',
  usuario: 'escolhida por você',
}

/** Quantos termos cada linha mostra antes de «Mostrar os N». */
const NA_LINHA = 10
/** Quantos relacionados sugeridos a linha cita, e quantos a edição mostra antes de «Mostrar as N sugestões». */
const SUGERIDOS_NA_LINHA = 4
const SUGERIDOS_NA_EDICAO = 8

/** O endereço da vista «Facetas» do Glossário. */
export const GLOSSARIO_POR_FACETAS = '/glossario?ver=facetas'

type FacetaMostrada = { codigo: string; rotulo: string; acima: { codigo: string; rotulo: string } | null }

/** A faceta que vale: a que a pessoa escolheu (se o pacote a conhece), senão a do pacote. */
function facetaQueVale(lugar: Lugar | null, escolhida: string | undefined, facetas: readonly FacetaDoGlossario[]): { faceta: FacetaMostrada | null; suaEscolha: boolean } {
  const f = escolhida ? facetas.find((x) => x.codigo === escolhida) : undefined
  if (f) {
    const acima = f.pai ? facetas.find((x) => x.codigo === f.pai) : undefined
    return { faceta: { codigo: f.codigo, rotulo: f.rotulo, acima: acima ? { codigo: acima.codigo, rotulo: acima.rotulo } : null }, suaEscolha: true }
  }
  return { faceta: lugar?.faceta ?? null, suaEscolha: false }
}

const rotuloCompleto = (f: FacetaDoGlossario, facetas: readonly FacetaDoGlossario[]): string => {
  const acima = f.pai ? facetas.find((x) => x.codigo === f.pai) : undefined
  return acima ? `${acima.rotulo} › ${f.rotulo}` : f.rotulo
}

/**
 * Os termos acima do verbete, do mais alto ao pai: os do pacote, ou, quando a pessoa escolheu outro termo mais amplo
 * (`termoMaisAmplo`), os acima dele e ele. Um termo escolhido que traria o próprio verbete de volta não sobe mais.
 */
function useAncestraisQueValem(id: string, lugar: Lugar | null): { id: string; rotulo: string }[] {
  const tesauro = useTesauroDoUsuario()
  const nomeDe = useNomeVivo()
  const escolhido = tesauro.pais.get(id)
  const carga = useCarregar(() => (escolhido ? lugarNoTesauro(escolhido) : Promise.resolve(null)), `${id}>${escolhido ?? ''}`)
  if (!escolhido) return lugar?.ancestrais ?? []
  const acima = carga.fase === 'ok' && carga.dados ? carga.dados.ancestrais.filter((a) => a.id !== id) : []
  return [...acima, { id: escolhido, rotulo: nomeDe(escolhido, escolhido) }]
}

/**
 * A trilha acima do nome do verbete (facetas do glossário, 18/12/2026): a faceta, a subfaceta e os termos mais amplos, do mais
 * alto ao pai. Nada num verbete sem faceta e sem termo acima. A faceta escolhida pela pessoa vale sobre a do pacote.
 */
export function TrilhaNoTesauro({ id, lugar }: { id: string; lugar: Lugar | null }) {
  const tesauro = useTesauroDoUsuario()
  const cargaDasFacetas = useCarregar(facetasDoGlossario)
  const facetas = cargaDasFacetas.fase === 'ok' ? cargaDasFacetas.dados : []
  const { faceta } = facetaQueVale(lugar, tesauro.facetas.get(id), facetas)
  const ancestrais = useAncestraisQueValem(id, lugar)
  if (!lugar || (!faceta && ancestrais.length === 0)) return null
  const passos = [
    ...(faceta?.acima ? [{ chave: faceta.acima.codigo, rotulo: faceta.acima.rotulo, para: GLOSSARIO_POR_FACETAS }] : []),
    ...(faceta ? [{ chave: faceta.codigo, rotulo: faceta.rotulo, para: GLOSSARIO_POR_FACETAS }] : []),
    ...ancestrais.map((a) => ({ chave: a.id, rotulo: a.rotulo, para: `/verbete/${encodeURIComponent(a.id)}` })),
  ]
  return (
    <nav className="verbete-trilha" aria-label="Trilha no tesauro">
      {passos.map((p) => (
        <span key={p.chave}>
          <Link to={p.para}>{p.rotulo}</Link>
          <span aria-hidden="true"> › </span>
        </span>
      ))}
    </nav>
  )
}

interface Props {
  id: string
  nome: string
  lugar: Lugar | null
  /** O termo mais amplo que vale (o do pacote, ou o que a camada escreveu depois). */
  pai: { id: string; rotulo: string } | null
  /** O pai que vale é o do pacote: só então o tipo da relação do pacote se aplica. */
  paiDoPacote: boolean
  iconclass: { notacao: string; rotulo: string | null }[]
  sssl: { codigo: string; rotulo: string | null }[]
}

/**
 * «Lugar no tesauro» na página do verbete (facetas do glossário, 18/12/2026; telas aprovadas pelo usuário): a faceta e de onde
 * ela veio, o termo mais amplo com o tipo da relação, os mais específicos (sem as interpretações), as interpretações, os
 * relacionados (os ligados pela pessoa e os sugeridos pelos objetos em comum) e as correspondências com a Iconclass e a SSSL,
 * com o tipo. «Editar o lugar no tesauro» muda a faceta, a relação, os relacionados e os tipos das correspondências, na camada
 * do usuário (`tesauroDoUsuario`): cada mudança grava na hora, e voltar ao do pacote é sempre possível.
 */
export function SecaoLugarNoTesauro({ id, nome, lugar, pai: paiDoLivro, paiDoPacote: doPacote, iconclass, sssl }: Props) {
  const paisDoUsuario = useTesauroDoUsuario().pais
  const chaveDosPais = [...paisDoUsuario].map(([a, b]) => `${a}>${b}`).join(',')
  const carga = useCarregar(() => termosMaisEspecificos(id, paisDoUsuario), `${id}|${chaveDosPais}`)
  const cargaDasFacetas = useCarregar(facetasDoGlossario)
  const facetas = cargaDasFacetas.fase === 'ok' ? cargaDasFacetas.dados : []
  const tesauro = useTesauroDoUsuario()
  const nomeDe = useNomeVivo()
  const paiEscolhido = tesauro.pais.get(id) ?? null
  const pai = paiEscolhido ? { id: paiEscolhido, rotulo: nomeDe(paiEscolhido, paiEscolhido) } : paiDoLivro
  const paiDoPacote = !paiEscolhido && doPacote
  const [editandoEm, setEditandoEm] = useState<string | null>(null)
  const editando = editandoEm === id
  const especificos = carga.fase === 'ok' ? carga.dados : []
  const interpretacoes = lugar?.interpretacoes ?? []
  const decisoes: ReadonlyMap<string, DecisaoDeRelacionado> = tesauro.relacionados.get(id) ?? new Map()
  const noPacote = new Set((lugar?.ligadosNoPacote ?? []).map((t) => t.id))
  const ligados = [
    ...[...decisoes].filter(([, d]) => d === 'ligado').map(([outro]) => ({ id: outro, rotulo: nomeDe(outro, outro), noPacote: noPacote.has(outro) })),
    // os ligados que já foram para o pacote (`user-import`) e que esta camada não decide de novo
    ...(lugar?.ligadosNoPacote ?? []).filter((t) => !decisoes.has(t.id)).map((t) => ({ id: t.id, rotulo: nomeDe(t.id, t.rotulo), noPacote: true })),
  ]
  const recusados = [...decisoes].filter(([, d]) => d === 'recusado').map(([outro]) => ({ id: outro, rotulo: nomeDe(outro, outro) }))
  const sugeridos = (lugar?.sugeridos ?? []).filter((t) => !decisoes.has(t.id))
  const { faceta, suaEscolha } = facetaQueVale(lugar, tesauro.facetas.get(id), facetas)
  const relacaoEscolhida = tesauro.relacoes.get(id) ?? null
  const relacao = relacaoEscolhida ?? (paiDoPacote ? lugar?.relacao : null) ?? null
  const tipos = tesauro.correspondencias.get(id)
  const tipoDe = (chave: string) => tipos?.get(chave)
  return (
    <SecaoSanfona id="verbete:tesauro" rotulo="Lugar no tesauro" titulo="Lugar no tesauro" padrao forcarAberta={editando}>
      <div className="verbete-tesauro-acoes">
        <button type="button" className="detalhe-botao-botao" aria-pressed={editando} onClick={() => setEditandoEm(editando ? null : id)}>
          <Icon name={editando ? 'confirmar' : 'editarFicha'} size={18} />
          {editando ? 'Concluir' : 'Editar o lugar no tesauro'}
        </button>
      </div>
      {editando ? (
        <EdicaoDoLugar
          id={id}
          facetas={facetas}
          facetaDoPacote={lugar?.faceta ?? null}
          facetaEscolhida={suaEscolha ? (faceta?.codigo ?? null) : null}
          temPai={!!pai}
          paiDoLivro={paiDoLivro}
          paiEscolhido={pai && paiEscolhido ? pai : null}
          relacaoDoPacote={paiDoPacote ? (lugar?.relacao ?? null) : null}
          relacaoEscolhida={relacaoEscolhida}
          ligados={ligados}
          recusados={recusados}
          sugeridos={sugeridos}
          iconclass={iconclass}
          sssl={sssl}
          tipos={tipos}
        />
      ) : (
        <dl className="detalhe-dl verbete-tesauro-dl">
          <Linha rotulo="Faceta" vazio={!faceta}>
            {faceta && (
              <>
                {faceta.acima && (
                  <>
                    <Link to={GLOSSARIO_POR_FACETAS}>{faceta.acima.rotulo}</Link>
                    <span aria-hidden="true"> › </span>
                  </>
                )}
                <Link to={GLOSSARIO_POR_FACETAS}>{faceta.rotulo}</Link>
                <span className="verbete-nota"> · {suaEscolha ? 'escolhida por você' : lugar?.origem ? (DE_ONDE[lugar.origem] ?? 'do pacote') : 'do pacote'}</span>
              </>
            )}
          </Linha>
          <Linha rotulo="Mais amplo" vazio={!pai}>
            {pai && (
              <>
                <Link to={`/verbete/${encodeURIComponent(pai.id)}`}>{pai.rotulo}</Link>
                {relacao && <span className="verbete-nota"> · {FRASE_DA_RELACAO[relacao]}</span>}
                {paiEscolhido && <span className="verbete-nota"> · escolhido por você</span>}
              </>
            )}
          </Linha>
          <Linha rotulo="Mais específicos" vazio={especificos.length === 0}>
            <ListaDeTermos termos={especificos} rotulo="termos mais específicos" />
          </Linha>
          <Linha rotulo="Interpretações" vazio={interpretacoes.length === 0}>
            <ListaDeTermos termos={interpretacoes} rotulo="interpretações" />
          </Linha>
          <Linha rotulo="Relacionados" vazio={ligados.length === 0 && sugeridos.length === 0}>
            {ligados.length > 0 ? (
              <span className="verbete-especificos">
                {ligados.map((t, i) => (
                  <span key={t.id}>
                    {i > 0 && ' · '}
                    <Link to={`/verbete/${encodeURIComponent(t.id)}`}>{t.rotulo}</Link>
                  </span>
                ))}
              </span>
            ) : (
              <span className="verbete-nota">nenhum ainda.</span>
            )}
            {sugeridos.length > 0 && (
              <span>
                {' '}
                {sugeridos.length === 1 ? '1 sugestão' : `${sugeridos.length.toLocaleString('pt-BR')} sugestões`} pelos objetos em comum:{' '}
                {sugeridos.slice(0, SUGERIDOS_NA_LINHA).map((t, i) => (
                  <span key={t.id}>
                    {i > 0 && ', '}
                    <Link to={`/verbete/${encodeURIComponent(t.id)}`}>{t.rotulo}</Link> <span className="codigo verbete-especificos-n">{t.objetos.toLocaleString('pt-BR')}</span>
                  </span>
                ))}
                {sugeridos.length > SUGERIDOS_NA_LINHA && '…'}{' '}
                <button type="button" className="verbete-especificos-todos" onClick={() => setEditandoEm(id)}>
                  Revisar as sugestões
                </button>
              </span>
            )}
          </Linha>
          <Linha rotulo="Iconclass" vazio={iconclass.length === 0}>
            <ul>
              {iconclass.map((i) => (
                <li key={i.notacao}>
                  <span className="codigo">{i.notacao}</span>
                  {i.rotulo && ` · ${i.rotulo}`}
                  {tipoDe(`iconclass:${i.notacao}`) && <span className="verbete-nota"> · {ROTULO_DA_CORRESPONDENCIA[tipoDe(`iconclass:${i.notacao}`)!]}</span>}
                </li>
              ))}
            </ul>
          </Linha>
          <Linha rotulo="SSSL" vazio={sssl.length === 0}>
            <ul>
              {sssl.map((x) => (
                <li key={x.codigo}>
                  <span className="codigo">{x.codigo}</span>
                  {x.rotulo && ` · ${x.rotulo}`}
                  {tipoDe(`sssl:${x.codigo}`) && <span className="verbete-nota"> · {ROTULO_DA_CORRESPONDENCIA[tipoDe(`sssl:${x.codigo}`)!]}</span>}
                </li>
              ))}
            </ul>
          </Linha>
        </dl>
      )}
      {!editando && (especificos.length > 0 || interpretacoes.length > 0) && (
        <p className="verbete-tesauro-busca">
          <Link to={caminhoDaBusca(nome, { escopo: 'termo' })}>Buscar «{nome}» com os mais específicos{interpretacoes.length > 0 ? ' e as interpretações' : ''}</Link>
        </p>
      )}
    </SecaoSanfona>
  )
}

/** Os termos de uma linha, cada um com os objetos, e «Mostrar os N» quando passam de NA_LINHA. */
function ListaDeTermos({ termos, rotulo }: { termos: readonly TermoComObjetos[]; rotulo: string }) {
  const [todos, setTodos] = useState(false)
  if (termos.length === 0) return null
  const visiveis = todos ? termos : termos.slice(0, NA_LINHA)
  return (
    <>
      <span className="verbete-especificos">
        {visiveis.map((t, i) => (
          <span key={t.id}>
            {i > 0 && ' · '}
            <Link to={`/verbete/${encodeURIComponent(t.id)}`}>{t.rotulo}</Link> <span className="codigo verbete-especificos-n">{t.objetos.toLocaleString('pt-BR')}</span>
          </span>
        ))}
      </span>
      {termos.length > visiveis.length && (
        <>
          {' '}
          <button type="button" className="verbete-especificos-todos" aria-label={`Mostrar os ${termos.length} ${rotulo}`} onClick={() => setTodos(true)}>
            Mostrar os {termos.length.toLocaleString('pt-BR')}
          </button>
        </>
      )}
    </>
  )
}

const FRASE_DA_ESCOLHA: Record<RelacaoComPai, string> = {
  generica: 'é um tipo de (genérica)',
  instancia: 'é um exemplo de (instância)',
  interpreta: 'interpreta (vai para Interpretações)',
}

interface PropsDaEdicao {
  id: string
  facetas: readonly FacetaDoGlossario[]
  facetaDoPacote: FacetaMostrada | null
  facetaEscolhida: string | null
  temPai: boolean
  /** O termo mais amplo dos livros (o do pacote, ou o que a camada escreveu no verbete seu). */
  paiDoLivro: { id: string; rotulo: string } | null
  /** O termo mais amplo que a pessoa escolheu aqui (`termoMaisAmplo`), ou null. */
  paiEscolhido: { id: string; rotulo: string } | null
  relacaoDoPacote: RelacaoComPai | null
  relacaoEscolhida: RelacaoComPai | null
  /** `noPacote`: ligado no pacote (pelo `user-import`); desligar grava «recusado», senão o pacote o ligaria de novo. */
  ligados: { id: string; rotulo: string; noPacote?: boolean }[]
  recusados: { id: string; rotulo: string }[]
  sugeridos: TermoComObjetos[]
  iconclass: { notacao: string; rotulo: string | null }[]
  sssl: { codigo: string; rotulo: string | null }[]
  tipos: ReadonlyMap<string, TipoDeCorrespondencia> | undefined
}

/** A edição do lugar no tesauro: cada mudança grava na hora; «Do pacote» volta ao que o pacote diz. */
function EdicaoDoLugar(p: PropsDaEdicao) {
  const base = useId()
  const [falhou, setFalhou] = useState(false)
  const [todas, setTodas] = useState(false)
  const [verRecusadas, setVerRecusadas] = useState(false)
  const gravar = (feito: Promise<unknown>) => {
    setFalhou(false)
    feito.catch(() => setFalhou(true))
  }
  const doPacote = p.facetaDoPacote ? (p.facetaDoPacote.acima ? `${p.facetaDoPacote.acima.rotulo} › ${p.facetaDoPacote.rotulo}` : p.facetaDoPacote.rotulo) : 'sem faceta'
  const sugeridos = todas ? p.sugeridos : p.sugeridos.slice(0, SUGERIDOS_NA_EDICAO)
  const correspondencias = [
    ...p.iconclass.map((i) => ({ esquema: 'iconclass' as EsquemaExterno, codigo: i.notacao, rotulo: i.rotulo, nome: 'Iconclass' })),
    ...p.sssl.map((x) => ({ esquema: 'sssl' as EsquemaExterno, codigo: x.codigo, rotulo: x.rotulo, nome: 'SSSL' })),
  ]
  return (
    <div className="verbete-tesauro-edicao">
      <div className="form-campo">
        <label htmlFor={`${base}-faceta`}>Faceta</label>
        <select id={`${base}-faceta`} value={p.facetaEscolhida ?? ''} onChange={(e) => gravar(definirFaceta(p.id, e.target.value || null))}>
          <option value="">Do pacote: {doPacote}</option>
          {p.facetas.map((f) => (
            <option key={f.codigo} value={f.codigo}>
              {rotuloCompleto(f, p.facetas)}
            </option>
          ))}
        </select>
      </div>
      <CampoDoTermoMaisAmplo id={p.id} doLivro={p.paiDoLivro} escolhido={p.paiEscolhido} gravar={gravar} />
      {p.temPai && (
        <div className="form-campo">
          <label htmlFor={`${base}-relacao`}>Relação com o termo mais amplo</label>
          <select id={`${base}-relacao`} value={p.relacaoEscolhida ?? ''} onChange={(e) => gravar(definirRelacaoComPai(p.id, (e.target.value || null) as RelacaoComPai | null))}>
            <option value="">Do pacote{p.relacaoDoPacote ? `: ${FRASE_DA_RELACAO[p.relacaoDoPacote]}` : ''}</option>
            {RELACOES.map((r) => (
              <option key={r} value={r}>
                {FRASE_DA_ESCOLHA[r]}
              </option>
            ))}
          </select>
        </div>
      )}
      <fieldset className="form-campo verbete-tesauro-grupo">
        <legend>Relacionados</legend>
        {p.ligados.length > 0 && (
          <ul className="verbete-ligados">
            {p.ligados.map((t) => (
              <li key={t.id}>
                <Link to={`/verbete/${encodeURIComponent(t.id)}`}>{t.rotulo}</Link>
                <button type="button" className="verbete-ligado-tirar" aria-label={`Desligar ${t.rotulo}`} onClick={() => gravar(decidirRelacionado(p.id, t.id, t.noPacote ? 'recusado' : null))}>
                  <Icon name="fechar" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <AcrescentarRelacionado id={p.id} fora={p.ligados.map((t) => t.id)} aoLigar={(outro) => gravar(decidirRelacionado(p.id, outro, 'ligado'))} />
        {p.sugeridos.length > 0 && (
          <>
            <p className="verbete-nota verbete-sugestoes-titulo">Sugestões pelos objetos em comum:</p>
            <ul className="verbete-sugestoes">
              {sugeridos.map((t) => (
                <li key={t.id}>
                  <span className="verbete-sugestao-nome">
                    {t.rotulo} <span className="codigo verbete-especificos-n">juntos em {t.objetos.toLocaleString('pt-BR')} objetos</span>
                  </span>
                  <button type="button" className="verbete-botao-ligar" aria-label={`Ligar ${t.rotulo}`} onClick={() => gravar(decidirRelacionado(p.id, t.id, 'ligado'))}>
                    Ligar
                  </button>
                  <button type="button" className="verbete-botao-recusar" aria-label={`Recusar ${t.rotulo}`} onClick={() => gravar(decidirRelacionado(p.id, t.id, 'recusado'))}>
                    Recusar
                  </button>
                </li>
              ))}
            </ul>
            {p.sugeridos.length > sugeridos.length && (
              <button type="button" className="verbete-especificos-todos" onClick={() => setTodas(true)}>
                Mostrar as {p.sugeridos.length.toLocaleString('pt-BR')} sugestões
              </button>
            )}
          </>
        )}
        {p.recusados.length > 0 && (
          <div className="verbete-recusados">
            <button type="button" className="verbete-especificos-todos" aria-expanded={verRecusadas} onClick={() => setVerRecusadas((v) => !v)}>
              {p.recusados.length === 1 ? '1 sugestão recusada' : `${p.recusados.length} sugestões recusadas`}
            </button>
            {verRecusadas && (
              <ul className="verbete-sugestoes">
                {p.recusados.map((t) => (
                  <li key={t.id}>
                    <span className="verbete-sugestao-nome">{t.rotulo}</span>
                    <button type="button" className="verbete-botao-recusar" aria-label={`Desfazer a recusa de ${t.rotulo}`} onClick={() => gravar(decidirRelacionado(p.id, t.id, null))}>
                      Desfazer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </fieldset>
      {correspondencias.length > 0 && (
        <fieldset className="form-campo verbete-tesauro-grupo">
          <legend>Correspondências</legend>
          {correspondencias.map((c) => {
            const campo = `${base}-${c.esquema}-${c.codigo}`
            return (
              <div key={`${c.esquema}:${c.codigo}`} className="verbete-correspondencia">
                <label htmlFor={campo}>
                  {c.nome} <span className="codigo">{c.codigo}</span>
                  {c.rotulo && ` · ${c.rotulo}`}
                </label>
                <select
                  id={campo}
                  value={p.tipos?.get(`${c.esquema}:${c.codigo}`) ?? ''}
                  onChange={(e) => gravar(definirCorrespondencia(p.id, c.esquema, c.codigo, (e.target.value || null) as TipoDeCorrespondencia | null))}
                >
                  <option value="">tipo não dito</option>
                  {TIPOS_DE_CORRESPONDENCIA.map((t) => (
                    <option key={t} value={t}>
                      {ROTULO_DA_CORRESPONDENCIA[t]}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
        </fieldset>
      )}
      {falhou && (
        <p role="alert" className="form-erro">
          Não foi possível gravar; tente de novo.
        </p>
      )}
    </div>
  )
}

/**
 * «Termo mais amplo» (19/12/2026): qualquer verbete, dos livros ou seu, escolhido da lista (a partir de 2 letras), grava
 * na hora. «Voltar ao dos livros» apaga a escolha. Um termo que está abaixo deste (escolhê-lo faria um ciclo) é recusado.
 */
function CampoDoTermoMaisAmplo({ id, doLivro, escolhido, gravar }: { id: string; doLivro: { id: string; rotulo: string } | null; escolhido: { id: string; rotulo: string } | null; gravar: (feito: Promise<unknown>) => void }) {
  const pacote = useFormasDoPacote()
  const formas = useFormasEmUso()
  const doUsuario = useVerbetesSkc()
  const [texto, setTexto] = useState<string | null>(null)
  const [ciclo, setCiclo] = useState<string | null>(null)
  const atual = escolhido ?? doLivro
  const opcoes = useMemo<OpcaoDeEscolha[]>(() => {
    const saida: OpcaoDeEscolha[] = []
    for (const v of doUsuario) if (v.id !== id) saida.push({ id: v.id, rotulo: v.emUso, apoio: v.id, skc: true })
    for (const [gid, f] of pacote ?? []) {
      if (gid === id) continue
      const nome = formas.get(gid) ?? nomeDoPacote(f)
      if (nome) saida.push({ id: gid, rotulo: nome, apoio: gid })
    }
    return saida
  }, [doUsuario, pacote, formas, id])
  const escolher = async (o: OpcaoDeEscolha) => {
    setTexto(null)
    setCiclo(null)
    if (o.id === doLivro?.id && !escolhido) return
    const acima = await lugarNoTesauro(o.id).catch(() => null)
    if (acima?.ancestrais.some((a) => a.id === id)) {
      setCiclo(o.rotulo)
      return
    }
    gravar(definirTermoMaisAmplo(id, o.id === doLivro?.id ? null : o.id))
  }
  return (
    <div className="verbete-termo-amplo">
      <CampoDeEscolha
        rotulo="Termo mais amplo"
        valor={texto ?? atual?.rotulo ?? ''}
        aoMudarTexto={setTexto}
        opcoes={opcoes}
        aoEscolher={(o) => void escolher(o)}
        aoDesfocar={() => setTexto(null)}
        ajuda={escolhido ? `Escolhido por você. Nos livros: ${doLivro?.rotulo ?? 'nenhum'}.` : `Dos livros${doLivro ? '' : ': nenhum'}. Escreva e escolha na lista para mudar.`}
      />
      {escolhido && (
        <button type="button" className="verbete-especificos-todos" onClick={() => gravar(definirTermoMaisAmplo(id, null))}>
          Voltar ao dos livros{doLivro ? ` (${doLivro.rotulo})` : ''}
        </button>
      )}
      {ciclo && (
        <p role="alert" className="form-erro">
          «{ciclo}» está abaixo deste termo; escolher faria um ciclo.
        </p>
      )}
    </div>
  )
}

/** «Acrescentar termo relacionado»: um verbete dos livros ou seu, escolhido da lista (a partir de 2 letras). */
function AcrescentarRelacionado({ id, fora, aoLigar }: { id: string; fora: readonly string[]; aoLigar: (outro: string) => void }) {
  const pacote = useFormasDoPacote()
  const formas = useFormasEmUso()
  const doUsuario = useVerbetesSkc()
  const [texto, setTexto] = useState('')
  const opcoes = useMemo<OpcaoDeEscolha[]>(() => {
    const saida: OpcaoDeEscolha[] = []
    const excluir = new Set([id, ...fora])
    for (const v of doUsuario) if (!excluir.has(v.id)) saida.push({ id: v.id, rotulo: v.emUso, apoio: v.id, skc: true })
    for (const [gid, f] of pacote ?? []) {
      if (excluir.has(gid)) continue
      const nome = formas.get(gid) ?? nomeDoPacote(f)
      if (nome) saida.push({ id: gid, rotulo: nome, apoio: gid })
    }
    return saida
  }, [doUsuario, pacote, formas, id, fora])
  return (
    <CampoDeEscolha
      rotulo="Acrescentar termo relacionado"
      valor={texto}
      aoMudarTexto={setTexto}
      opcoes={opcoes}
      aoEscolher={(o) => {
        setTexto('')
        aoLigar(o.id)
      }}
      ajuda="Um verbete dos livros ou seu: escreva e escolha na lista."
    />
  )
}
