/**
 * Camada dos nomes: as linhas da ficha do objeto com a inscrição da CSSL e os nomes pessoais dela (layout aprovado pelo
 * usuário, 03/12 22:09: https://claude.ai/artifact/TxTjYt6GHmmfd9xj7iTmrp). A inscrição em hebraico (quadrado, da direita para
 * a esquerda) e em transliteração (SBL, sempre em itálico: pedido do usuário), com as marcas das fontes como as da Data
 * (CSSL, PN, ONOM); a leitura que diverge fica lado a lado, com a marca dela. Os nomes ligados ao verbete, com o hebraico, a
 * transliteração e o elemento teofórico (que leva ao verbete do elemento e ao da divindade).
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { InscricaoCssl, LeituraDaInscricao, NomeNaInscricao, PalavraDaTraducao, RegistroCssl } from './consultas'
import { nomeDaLingua } from '../objetos-skc/inscricao'
import { MarcaDaBase } from './MarcaDaBase'
import './NomesNaFicha.css'

const ROTULO: Record<string, [string, string]> = {
  dono: ['Dono', 'Dona'],
  genitor: ['Pai', 'Mãe'],
  conjuge: ['Marido', 'Mulher'],
  senhor: ['Senhor', 'Senhora'],
  avo: ['Avô', 'Avó'],
  indeterminado: ['Nome', 'Nome'],
}
/** Os rótulos das linhas dos nomes (para ficarem sempre à vista na ficha). */
export const ROTULOS_DOS_NOMES = new Set(['Inscrição', ...Object.values(ROTULO).flat()])

const ESTADO: Record<string, string> = { alternativa: 'outra leitura', anterior: 'leitura anterior', recusada: 'leitura recusada' }
const JUIZO: Record<string, string> = { afirmada: '', possivel: 'talvez ', recusada: 'não é ' }

/** A mesma leitura, sem as siglas editoriais, os separadores e os espaços (para juntar as marcas das fontes que concordam). */
const chave = (t: string) => t.replace(/[<>‹›[\]()/·.\s?]/g, '').toLowerCase()

const Hebraico = ({ texto }: { texto: string }) => (
  <span className="nome-he" lang="he" dir="rtl">
    {texto}
  </span>
)
const Translit = ({ texto }: { texto: string }) => <i className="nome-translit">{texto}</i>

function Marcas({ fontes }: { fontes: readonly string[] }) {
  return (
    <>
      {fontes.map((f) => (
        <MarcaDaBase key={f} sigla={f} />
      ))}
    </>
  )
}

function Inscricao({ i }: { i: InscricaoCssl }) {
  const principal = i.leituras.find((l) => l.estado === 'principal')
  const pn = i.leituras.find((l) => l.fonte === 'PN')
  const onom = i.leituras.find((l) => l.fonte === 'ONOM')
  const pnIgual = !!(pn && principal && chave(pn.leitura) === chave(principal.leitura))
  // o Onomasticon só dá os nomes (sem o l- e às vezes sem o patronímico: usuário, 03/12 22:40): a marca vai à leitura da
  // CSSL quando nenhum nome diverge; a divergência aparece na linha do nome
  const onomConcorda = !!onom && i.nomes.every((n) => !n.outras.some((o) => o.fonte === 'ONOM'))
  const outras = i.leituras.filter((l) => (l.fonte === 'CSSL' || l.fonte === 'SKC') && l.estado !== 'principal')
  return (
    <span className="nome-inscricao">
      {principal?.hieroglifos && (
        <span className="nome-hieroglifos" lang="egy-Egyp" aria-label={`Hieróglifos: ${principal.leitura}`}>
          {principal.hieroglifos}
        </span>
      )}
      {principal && (
        <span className="nome-leitura">
          {principal.he && <Hebraico texto={principal.he} />} <Translit texto={principal.leitura} />{' '}
          <Marcas fontes={[principal.fonte, ...(pnIgual ? ['PN'] : []), ...(onomConcorda ? ['ONOM'] : [])]} />
        </span>
      )}
      {pn && !pnIgual && (
        <span className="nome-leitura">
          {pn.he && <Hebraico texto={pn.he} />} <Translit texto={pn.leitura} /> <Marcas fontes={['PN']} />
        </span>
      )}
      {principal?.traducao && (
        <span className="nome-traducao">
          «<Traducao texto={principal.traducao} palavras={principal.palavras ?? []} />»
        </span>
      )}
      {outras.map((l, k) => (
        <LeituraOutra key={k} l={l} />
      ))}
      {i.lingua && (
        <small className="nome-lingua">
          Língua: {lingua(i.lingua)}
          {i.linguaFonte ? ` (${i.linguaFonte})` : ''}
        </small>
      )}
    </span>
  )
}

/** A tradução com as palavras ligadas aos verbetes delas: «a filha de Menahem», «servo do rei» (pedido do usuário, 23/12/2026). */
function Traducao({ texto, palavras }: { texto: string; palavras: readonly PalavraDaTraducao[] }) {
  const partes: ReactNode[] = []
  let pos = 0
  for (const p of palavras) {
    if (p.inicio < pos || p.fim > texto.length) continue
    partes.push(texto.slice(pos, p.inicio))
    partes.push(
      <Link key={p.inicio} to={`/verbete/${encodeURIComponent(p.glId)}`}>
        {texto.slice(p.inicio, p.fim)}
      </Link>,
    )
    pos = p.fim
  }
  return (
    <>
      {partes}
      {texto.slice(pos)}
    </>
  )
}

function LeituraOutra({ l }: { l: LeituraDaInscricao }) {
  return (
    <small className="nome-outra">
      {ESTADO[l.estado] ?? l.estado}
      {l.autor ? ` (${l.autor})` : ''}: <Translit texto={l.leitura} />
    </small>
  )
}

/** O título da pessoa: as partes ligadas aos verbetes delas (achadas pela busca), ou o texto num pacote sem eles. */
function Titulo({ n }: { n: NomeNaInscricao }) {
  if (n.titulos.length === 0) return n.titulo ? <span className="nome-titulo">{n.titulo}</span> : null
  return (
    <span className="nome-titulo">
      {n.titulos.map((t, k) => (
        <span key={t.glId}>
          {k > 0 && ', '}
          <Link to={`/verbete/${encodeURIComponent(t.glId)}`}>{t.pt}</Link>
        </span>
      ))}
    </span>
  )
}

const lingua = nomeDaLingua

function Elementos({ n }: { n: NomeNaInscricao }) {
  return (
    <>
      {n.elementos.map((e) => (
        <span key={e.glId} className="nome-elemento">
          {' · '}
          <Link to={`/verbete/${encodeURIComponent(e.glId)}`}>{e.forma}</Link>
          {e.incerto ? '?' : ''}
          {e.divindade && (
            <>
              , <Link to={`/verbete/${encodeURIComponent(e.divindade.id)}`}>{e.divindade.pt}</Link>
            </>
          )}
        </span>
      ))}
    </>
  )
}

function Nome({ n }: { n: NomeNaInscricao }) {
  if (!n.glId) {
    return (
      <span className="nome-valor">
        <span className="nome-leitura">
          <Translit texto={n.leitura} /> <small className="nome-fragmento">fragmento</small>
          <Elementos n={n} />
        </span>
        <Titulo n={n} />
      </span>
    )
  }
  // as leituras das outras fontes que divergem: lado a lado, juntas quando iguais
  const divergentes = new Map<string, { he: string | null; fontes: string[] }>()
  for (const o of n.outras) {
    const d = divergentes.get(o.leitura) ?? { he: o.he, fontes: [] }
    d.fontes.push(o.fonte)
    divergentes.set(o.leitura, d)
  }
  const id = n.identificacao
  return (
    <span className="nome-valor">
      <span className="nome-leitura">
        <Link to={`/verbete/${encodeURIComponent(n.glId)}`} className="nome-pt">
          {n.pt ?? n.leitura}
        </Link>{' '}
        {n.he && <Hebraico texto={n.he} />}
        {n.leitura && (
          <>
            {' · '}
            <Translit texto={n.leitura} />
          </>
        )}
        <Elementos n={n} /> <Marcas fontes={n.fontes} />
      </span>
      {n.alternativas.length > 0 && (
        <span className="nome-leitura nome-alternativas">
          ou{' '}
          {n.alternativas.map((a, k) => (
            <span key={a.glId}>
              {k > 0 && ', '}
              <Link to={`/verbete/${encodeURIComponent(a.glId)}`}>{a.pt}</Link>
              {a.he && (
                <>
                  {' '}
                  <Hebraico texto={a.he} />
                </>
              )}
            </span>
          ))}
        </span>
      )}
      {[...divergentes].map(([leitura, d]) => (
        <span key={leitura} className="nome-leitura">
          {d.he && <Hebraico texto={d.he} />} <Translit texto={leitura} /> <Marcas fontes={d.fontes} />
        </span>
      ))}
      <Titulo n={n} />
      {id && (
        <small className="nome-identificacao">
          {JUIZO[id.juizo] ?? ''}
          {id.pessoa}
          {id.autor ? ` (segundo ${id.autor})` : ''}
        </small>
      )}
    </span>
  )
}

/** As linhas [rótulo, valor] de uma inscrição e dos nomes dela (também a de um objeto SKC, com a marca «SKC»). */
export function linhasDaInscricao(i: InscricaoCssl): [string, ReactNode][] {
  const linhas: [string, ReactNode][] = []
  if (i.leituras.length > 0) linhas.push(['Inscrição', <Inscricao i={i} />])
  for (const n of i.nomes) {
    const [m, f] = ROTULO[n.papel] ?? ROTULO.indeterminado!
    linhas.push([n.genero === 'f' ? f : m, <Nome n={n} />])
  }
  return linhas
}

/** As linhas [rótulo, valor] da inscrição e dos nomes dos registros da CSSL do objeto (a primeira inscrição de cada leitura). */
export function linhasDosNomes(registros: readonly RegistroCssl[]): [string, ReactNode][] {
  const vistas = new Set<string>()
  const linhas: [string, ReactNode][] = []
  for (const r of registros) {
    const i = r.inscricao
    if (!i) continue
    const k = i.leituras.map((l) => l.leitura).join('|')
    if (vistas.has(k)) continue
    vistas.add(k)
    linhas.push(...linhasDaInscricao(i))
  }
  return linhas
}
