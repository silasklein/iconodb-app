/**
 * O sinal «Os livros divergem» na página da peça (23/12/2026): o ícone e, ao lado, a leitura de cada livro numa linha, com o link ao
 * parágrafo dele. Fica antes das leituras. Nas outras peças, nada.
 */
import { LinkComOrigem, OrigemDosLinks } from '../app/OrigemDosLinks'
import { leiturasDivergentes } from '../banco/divergencias'
import { fonteDoTrecho, rotuloDoLivro } from '../leitura/rotulos'
import { Icon } from '../ui/Icon'
import { useCarregar } from '../ui/useCarregar'
import './LivrosDivergem.css'

const TITULO = 'Os livros divergem'

export function LivrosDivergem({ itens, origens, rotulo }: { itens: readonly string[]; /** O rótulo de cada item no livro dele («IPIAO IV: 1347»). */ origens: ReadonlyMap<string, string | null>; /** A origem que os links levam. */ rotulo: string }) {
  const carga = useCarregar(() => leiturasDivergentes(itens), itens.join('|'))
  if (carga.fase !== 'ok' || carga.dados.length === 0) return null
  return (
    <OrigemDosLinks rotulo={rotulo}>
      <div className="divergem" role="group" aria-label={TITULO} title={TITULO}>
        <Icon name="divergem" />
        <ul>
          {carga.dados.map((l, i) => {
            const livro = l.rotulo ?? (l.paragrafo === null ? fonteDoTrecho(l.itemId, origens.get(l.itemId) ?? rotuloDoLivro(l.sigla), l.pagina) : `${rotuloDoLivro(l.sigla)} § ${l.paragrafo}`)
            const linha = (
              <>
                <span className="divergem-livro">{livro}</span>{' '}
                <span className="divergem-texto">{l.texto}</span>
              </>
            )
            return <li key={i}>{l.rota === null ? <span className="divergem-aqui">{linha}</span> : <LinkComOrigem to={l.rota}>{linha}</LinkComOrigem>}</li>
          })}
        </ul>
      </div>
    </OrigemDosLinks>
  )
}
