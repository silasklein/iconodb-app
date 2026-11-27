/**
 * A seção «CSSL» da página do objeto: cada registro da CSSL ligado a um item do objeto, com o identificador (e o DOI),
 * a descrição iconográfica em português (com o original ao lado, pelo idioma da página) e os dados da fonte (objeto,
 * datação, contexto, acervo, bibliografia). A ligação «a confirmar» (o item deduzido no processamento) aparece marcada.
 * No pé, o crédito do corpus e as licenças.
 */
import { Fragment } from 'react'
import { TextoComTermos } from '../item/Secoes'
import type { Idioma } from '../item/Leitura'
import type { MetaCssl, RegistroCssl, TextoPt } from './consultas'
import './SecaoCssl.css'

const NOME_DA_LINGUA: Record<string, string> = { de: 'alemão', en: 'inglês', fr: 'francês' }
const LANG: Record<string, string> = { de: 'de', en: 'en', fr: 'fr' }

/** O campo: em português quando há tradução e o idioma da página é o português; senão o original. */
function Campo({ pt, original, idioma, lingua }: { pt: TextoPt | undefined; original: string; idioma: Idioma; lingua: string }) {
  if (idioma === 'pt' && pt) return <span lang="pt-BR"><TextoComTermos texto={pt.texto} termos={pt.termos} /></span>
  return <span lang={lingua}>{original}</span>
}

export function SecaoCssl({ registros, meta, idioma }: { registros: readonly RegistroCssl[]; meta: MetaCssl | null; idioma: Idioma }) {
  if (registros.length === 0) return <p className="secao-vazia">Nenhum registro da CSSL.</p>
  return (
    <div className="cssl">
      {registros.map((r) => (
        <RegistroDaCssl key={r.uuid} r={r} idioma={idioma} />
      ))}
      {meta && (
        <p className="cssl-credito">
          {meta.credito}. Dados: {meta.licencaDados}; imagens: {meta.licencaMidia}, sem alteração (só o tamanho).
        </p>
      )}
    </div>
  )
}

function RegistroDaCssl({ r, idioma }: { r: RegistroCssl; idioma: Idioma }) {
  const aConfirmar = r.ligacoes.filter((l) => l.estado === 'a_confirmar')
  const lingua = r.lingua ?? 'de'
  const iconografiaPt = idioma === 'pt' ? r.pt.iconografia : undefined
  const campos: [string, keyof RegistroCssl['pt'] | null, string | null][] = [
    ['Objeto', 'objeto', r.objeto],
    ['Datação', 'datacao', r.datacao],
    ['Contexto', 'contexto', r.contexto],
    ['Acervo', 'acervo', r.acervo],
    ['Bibliografia', null, r.bibliografia],
  ]
  return (
    <article className="cssl-registro" aria-label={`CSSL ${r.identificador}`}>
      <h3 className="cssl-identificador">
        <span className="cssl-sigla">CSSL</span>{' '}
        {r.doi ? (
          <a href={r.doi} target="_blank" rel="noopener noreferrer" title={`Abrir ${r.identificador} na CSSL (${r.doi})`}>
            {r.identificador}
          </a>
        ) : (
          r.identificador
        )}
        {aConfirmar.length > 0 && (
          <span className="cssl-a-confirmar" title={aConfirmar.map((l) => l.motivo).filter(Boolean).join('; ') || undefined}>
            ligação a confirmar
          </span>
        )}
      </h3>
      {r.iconografia && (
        <div className="cssl-iconografia">
          {iconografiaPt ? (
            <p lang="pt-BR">
              <TextoComTermos texto={iconografiaPt.texto} termos={iconografiaPt.termos} />
              {iconografiaPt.desatualizada && <span className="cssl-aviso"> (tradução de uma versão anterior do texto)</span>}
            </p>
          ) : (
            <>
              {idioma === 'pt' && <p className="cssl-aviso">Sem tradução ainda; o original, em {NOME_DA_LINGUA[lingua] ?? lingua}.</p>}
              <p lang={LANG[lingua] ?? lingua}>{r.iconografia}</p>
            </>
          )}
        </div>
      )}
      <dl className="catalogo cssl-dados">
        {campos
          .filter(([, , valor]) => valor)
          .map(([rotulo, campo, valor]) => (
            <Fragment key={rotulo}>
              <dt>{rotulo}</dt>
              <dd>
                <Campo pt={campo ? r.pt[campo] : undefined} original={valor!} idioma={idioma} lingua="en" />
              </dd>
            </Fragment>
          ))}
        <dt>Citada em</dt>
        <dd>
          <ul className="cssl-notas">
            {r.ligacoes.flatMap((l) => l.notas.map((nota) => <li key={`${l.itemId}|${nota}`}>{nota}</li>))}
          </ul>
        </dd>
      </dl>
    </article>
  )
}
