import { Fragment } from 'react'
import { Link } from 'react-router'
import { rotaDoTrecho } from '../banco/leitura'
import type { VersaoDaSecao } from './versaoNova'
import './OutraVersao.css'

/**
 * O capítulo do livro que é a versão nova de um artigo do usuário, ou de dois (24/12/2026): no começo dele, o artigo, o que o sinal «≠» diz e
 * o que mudou no geral; no artigo, o lugar do livro em que está a versão nova.
 */
export function OutraVersao({ v, sigla }: { v: VersaoDaSecao; sigla: string }) {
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
