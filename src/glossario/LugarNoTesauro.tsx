import { useState } from 'react'
import { Link } from 'react-router'
import { termosMaisEspecificos, type LugarNoTesauro as Lugar, type TermoComObjetos } from '../banco/consultas'
import type { OrigemDaFaceta } from '../banco/tipos'
import { caminhoDaBusca } from '../busca/url'
import { Linha } from '../telas/detalhe'
import { SecaoSanfona } from '../ui/Sanfona'
import { useCarregar } from '../ui/useCarregar'
import { FRASE_DA_RELACAO } from './facetas'

const DE_ONDE: Record<OrigemDaFaceta, string> = {
  herdada: 'pelo termo mais amplo',
  sssl: 'pela SSSL',
  iconclass: 'pela Iconclass',
  nivel: 'pelo nível iconológico das hipóteses',
  nome_pessoal: 'nome pessoal',
}

/** Quantos termos cada linha mostra antes de «Mostrar os N». */
const NA_LINHA = 10
/** Quantos relacionados sugeridos a linha cita. */
const SUGERIDOS_NA_LINHA = 4

/** O endereço da vista «Facetas» do Glossário. */
export const GLOSSARIO_POR_FACETAS = '/glossario?ver=facetas'

/**
 * A trilha acima do nome do verbete (facetas do glossário, 18/12/2026): a faceta, a subfaceta e os termos mais amplos, do mais
 * alto ao pai. Nada num verbete sem faceta e sem termo acima.
 */
export function TrilhaNoTesauro({ lugar }: { lugar: Lugar | null }) {
  if (!lugar || (!lugar.faceta && lugar.ancestrais.length === 0)) return null
  const passos = [
    ...(lugar.faceta?.acima ? [{ chave: lugar.faceta.acima.codigo, rotulo: lugar.faceta.acima.rotulo, para: GLOSSARIO_POR_FACETAS }] : []),
    ...(lugar.faceta ? [{ chave: lugar.faceta.codigo, rotulo: lugar.faceta.rotulo, para: GLOSSARIO_POR_FACETAS }] : []),
    ...lugar.ancestrais.map((a) => ({ chave: a.id, rotulo: a.rotulo, para: `/verbete/${encodeURIComponent(a.id)}` })),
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
 * relacionados sugeridos pelos objetos em comum e as correspondências com a Iconclass e a SSSL.
 */
export function SecaoLugarNoTesauro({ id, nome, lugar, pai, paiDoPacote, iconclass, sssl }: Props) {
  const carga = useCarregar(() => termosMaisEspecificos(id), id)
  const especificos = carga.fase === 'ok' ? carga.dados : []
  const interpretacoes = lugar?.interpretacoes ?? []
  const sugeridos = lugar?.sugeridos ?? []
  return (
    <SecaoSanfona id="verbete:tesauro" rotulo="Lugar no tesauro" titulo="Lugar no tesauro" padrao>
      <dl className="detalhe-dl verbete-tesauro-dl">
        <Linha rotulo="Faceta" vazio={!lugar?.faceta}>
          {lugar?.faceta && (
            <>
              {lugar.faceta.acima && (
                <>
                  <Link to={GLOSSARIO_POR_FACETAS}>{lugar.faceta.acima.rotulo}</Link>
                  <span aria-hidden="true"> › </span>
                </>
              )}
              <Link to={GLOSSARIO_POR_FACETAS}>{lugar.faceta.rotulo}</Link>
              {lugar.origem && <span className="verbete-nota"> · {DE_ONDE[lugar.origem]}</span>}
            </>
          )}
        </Linha>
        <Linha rotulo="Mais amplo" vazio={!pai}>
          {pai && (
            <>
              <Link to={`/verbete/${encodeURIComponent(pai.id)}`}>{pai.rotulo}</Link>
              {paiDoPacote && lugar?.relacao && <span className="verbete-nota"> · {FRASE_DA_RELACAO[lugar.relacao]}</span>}
            </>
          )}
        </Linha>
        <Linha rotulo="Mais específicos" vazio={especificos.length === 0}>
          <ListaDeTermos termos={especificos} rotulo="termos mais específicos" />
        </Linha>
        <Linha rotulo="Interpretações" vazio={interpretacoes.length === 0}>
          <ListaDeTermos termos={interpretacoes} rotulo="interpretações" />
        </Linha>
        <Linha rotulo="Relacionados" vazio={sugeridos.length === 0}>
          <span className="verbete-nota">nenhum ainda. </span>
          {sugeridos.length === 1 ? '1 sugestão' : `${sugeridos.length.toLocaleString('pt-BR')} sugestões`} pelos objetos em comum:{' '}
          {sugeridos.slice(0, SUGERIDOS_NA_LINHA).map((t, i) => (
            <span key={t.id}>
              {i > 0 && ', '}
              <Link to={`/verbete/${encodeURIComponent(t.id)}`}>{t.rotulo}</Link> <span className="codigo verbete-especificos-n">{t.objetos.toLocaleString('pt-BR')}</span>
            </span>
          ))}
          {sugeridos.length > SUGERIDOS_NA_LINHA && '…'}
        </Linha>
        <Linha rotulo="Iconclass" vazio={iconclass.length === 0}>
          <ul>
            {iconclass.map((i) => (
              <li key={i.notacao}>
                <span className="codigo">{i.notacao}</span>
                {i.rotulo && ` · ${i.rotulo}`}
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
              </li>
            ))}
          </ul>
        </Linha>
      </dl>
      {(especificos.length > 0 || interpretacoes.length > 0) && (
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
