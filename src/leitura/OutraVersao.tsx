import { Link } from 'react-router'
import { rotaDoTrecho } from '../banco/leitura'
import type { VersaoDaSecao } from './versaoNova'
import './OutraVersao.css'

/**
 * O capítulo do livro que é a versão nova de um artigo do usuário (24/12/2026): no começo dele, o artigo, o que o sinal «≠» diz e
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
  return (
    <div className="ler-versao" role="note">
      <p>
        Versão nova do artigo{' '}
        <Link to={`/grupo/${encodeURIComponent(v.grupo)}`}>
          <span className="codigo">{v.artigo}</span> · {v.titulo}
        </Link>
        . O sinal <span className="ler-versao-sinal">≠</span> abre o que o artigo diz de outro modo.
      </p>
      <details>
        <summary>O que mudou no geral</summary>
        <ul>
          {v.geral.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}
