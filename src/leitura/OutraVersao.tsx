import { Fragment } from 'react'
import { Link } from 'react-router'
import { rotaDoTrecho } from '../banco/leitura'
import { A_OBRA, NA_OBRA, type CapituloParalelo, type VersaoDaSecao } from './versaoNova'
import './OutraVersao.css'

/**
 * O capítulo do livro que é a versão nova de um artigo do usuário, ou de dois (24/12/2026): no começo dele, o artigo, o que o sinal «≠» diz e
 * o que mudou no geral; no artigo, o lugar do livro em que está a versão nova.
 * Entre duas obras inteiras que dizem quase o mesmo (a tese e o livro), o capítulo da outra, nas duas.
 */
export function OutraVersao({ v, paralelos = [], sigla }: { v?: VersaoDaSecao | null; paralelos?: readonly CapituloParalelo[]; sigla: string }) {
  return (
    <>
      {v && <DaVersao v={v} sigla={sigla} />}
      {paralelos.map((p) => (
        <Paralelo key={p.grupo} p={p} />
      ))}
    </>
  )
}

const ESTA = { obra: 'Esta obra', capitulo: 'Este capítulo', secao: 'Esta seção' } as const

function Paralelo({ p }: { p: CapituloParalelo }) {
  const link = (
    <Link to={`/grupo/${encodeURIComponent(p.grupo)}`}>
      <span className="codigo">{p.obra}</span> · {p.titulo}
    </Link>
  )
  return (
    <div className="ler-versao" role="note">
      <p>
        {p.nivel === 'obra' ? (
          <>
            {ESTA.obra} e {A_OBRA[p.nome]} {link} dizem quase o mesmo. O sinal <span className="ler-versao-sinal">≠</span> abre, nas duas, o que a outra diz de outro modo.
          </>
        ) : (
          <>
            {ESTA[p.nivel]} está também {NA_OBRA[p.nome]} {link}. O sinal <span className="ler-versao-sinal">≠</span> abre o que {A_OBRA[p.nome]} diz de outro modo.
          </>
        )}
      </p>
      {p.geral.length > 0 && (
        <details>
          <summary>O que muda no geral</summary>
          <ul>
            {p.geral.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function DaVersao({ v, sigla }: { v: VersaoDaSecao; sigla: string }) {
  if (v.tipo === 'antiga')
    return (
      <p className="ler-versao" role="note">
        Há uma versão nova deste texto em{' '}
        <Link to={v.trecho ? rotaDoTrecho(sigla, v.trecho) : `/grupo/${encodeURIComponent(v.grupo)}`}>
          <span className="codigo">{v.obra}</span> · {v.titulo}
        </Link>
      </p>
    )
  const varios = v.artigos.length > 1
  return (
    <div className="ler-versao" role="note">
      <p>
        {varios ? 'Versão nova dos artigos ' : 'Versão nova do artigo '}
        {v.artigos.map((a, i) => (
          <Fragment key={a.artigo}>
            {i > 0 && (i === v.artigos.length - 1 ? ' e ' : ', ')}
            <Link to={`/grupo/${encodeURIComponent(a.grupo)}`}>
              <span className="codigo">{a.artigo}</span> · {a.titulo}
            </Link>
          </Fragment>
        ))}
        . O sinal <span className="ler-versao-sinal">≠</span> abre o que {varios ? 'eles dizem' : 'o artigo diz'} de outro modo.
      </p>
      <details>
        <summary>O que mudou no geral</summary>
        {v.artigos.map((a) => (
          <Fragment key={a.artigo}>
            {varios && <p className="codigo ler-versao-de">{a.artigo}</p>}
            <ul>
              {a.geral.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </Fragment>
        ))}
      </details>
    </div>
  )
}
