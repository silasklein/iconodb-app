/**
 * Camada dos nomes: as linhas da ficha do objeto com a inscrição da CSSL e os nomes pessoais dela (layout aprovado pelo
 * usuário, 03/12 22:09: https://claude.ai/artifact/TxTjYt6GHmmfd9xj7iTmrp). A inscrição em hebraico (quadrado, da direita para
 * a esquerda) e em transliteração (SBL, sempre em itálico: pedido do usuário), com as marcas das fontes como as da Data
 * (PN, CSSL, ONOM); a leitura que diverge fica noutra linha, com a marca dela, a do PN primeiro. Os nomes ligados ao verbete, com o hebraico, a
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

/**
 * A ordem das leituras de um selo epigráfico (pedidos do usuário, 31/12/2026, 13:27 e 13:48): o Paleographic Networks, com o que o
 * Onomasticon confirma, e então a CSSL; a leitura dele próprio (SKC) fica sempre em primeiro lugar. As que concordam ficam numa linha só.
 */
function Inscricao({ i, semLingua = false }: { i: InscricaoCssl; semLingua?: boolean }) {
  const principal = i.leituras.find((l) => l.estado === 'principal')
  const pn = i.leituras.find((l) => l.fonte === 'PN')
  const onom = i.leituras.find((l) => l.fonte === 'ONOM')
  const pnIgual = !!(pn && principal && chave(pn.leitura) === chave(principal.leitura))
  // o Onomasticon só dá os nomes (sem o l- e às vezes sem o patronímico: usuário, 03/12 22:40): a marca vai à leitura com que
  // todos os nomes concordam; a divergência aparece na linha do nome
  const outra = (n: NomeNaInscricao, fonte: string) => n.outras.find((o) => o.fonte === fonte)?.leitura ?? null
  const onomComACssl = !!onom && i.nomes.every((n) => outra(n, 'ONOM') === null)
  const onomComOPn = !!onom && !!pn && i.nomes.every((n) => outra(n, 'ONOM') === outra(n, 'PN'))
  const outras = i.leituras.filter((l) => (l.fonte === 'CSSL' || l.fonte === 'SKC') && l.estado !== 'principal')
  const linhas: { l: LeituraDaInscricao; fontes: string[] }[] = []
  if (principal && (!pn || pnIgual)) {
    const dele = principal.fonte === 'SKC'
    linhas.push({ l: pn && !dele ? pn : principal, fontes: [...(dele ? ['SKC'] : []), ...(pn ? ['PN'] : []), ...(dele ? [] : [principal.fonte]), ...(onomComACssl ? ['ONOM'] : [])] })
  } else {
    if (principal) linhas.push({ l: principal, fontes: [principal.fonte, ...(onomComACssl && !onomComOPn ? ['ONOM'] : [])] })
    if (pn) linhas[principal?.fonte === 'SKC' ? 'push' : 'unshift']({ l: pn, fontes: ['PN', ...(onomComOPn ? ['ONOM'] : [])] })
  }
  return (
    <span className="nome-inscricao">
      {principal?.hieroglifos && (
        <span className="nome-hieroglifos" lang="egy-Egyp" aria-label={`Hieróglifos: ${principal.leitura}`}>
          {principal.hieroglifos}
        </span>
      )}
      {linhas.map(({ l, fontes }) => (
        <span key={l.fonte} className="nome-leitura">
          {l.he && <Hebraico texto={l.he} />} <Translit texto={l.leitura} /> <Marcas fontes={fontes} />
        </span>
      ))}
      {principal?.traducao && (
        <span className="nome-traducao">
          «<Traducao texto={principal.traducao} palavras={principal.palavras ?? []} />»
        </span>
      )}
      {outras.map((l, k) => (
        <LeituraOutra key={k} l={l} />
      ))}
      {i.lingua && !semLingua && (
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

/** As marcas das fontes que concordam: a leitura dele, o Paleographic Networks e as outras. */
const comOPnPrimeiro = (fontes: readonly string[]) => [...fontes].sort((a, b) => posicaoDaFonte(a) - posicaoDaFonte(b))
const posicaoDaFonte = (f: string) => ({ SKC: 0, PN: 1, CSSL: 2 })[f] ?? 3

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
  // as leituras das outras fontes que divergem, juntas quando iguais; a do Paleographic Networks vem em primeiro lugar, com o verbete dela
  // quando a CSSL a dá como a outra leitura («Uza», e não «Aza»), a não ser que o nome seja lido pelo próprio usuário (31/12/2026)
  const divergentes = new Map<string, { he: string | null; fontes: string[] }>()
  for (const o of n.outras) {
    const d = divergentes.get(o.leitura) ?? { he: o.he, fontes: [] }
    d.fontes[o.fonte === 'PN' ? 'unshift' : 'push'](o.fonte)
    divergentes.set(o.leitura, d)
  }
  const doPn = n.fontes.includes('SKC') ? undefined : [...divergentes].find(([, d]) => d.fontes.includes('PN'))
  const verbeteDoPn = doPn && n.alternativas.find((a) => a.he !== null && a.he === doPn[1].he)
  const proprio = { glId: n.glId, pt: n.pt ?? n.leitura }
  const primeiro = verbeteDoPn ?? proprio
  const alternativas = n.alternativas.filter((a) => a !== verbeteDoPn)
  const id = n.identificacao
  const lido = (he: string | null, leitura: string) => (
    <>
      {he && <Hebraico texto={he} />}
      {leitura && (
        <>
          {' · '}
          <Translit texto={leitura} />
        </>
      )}
    </>
  )
  return (
    <span className="nome-valor">
      <span className="nome-leitura">
        <Link to={`/verbete/${encodeURIComponent(primeiro.glId)}`} className="nome-pt">
          {primeiro.pt}
        </Link>{' '}
        {doPn ? lido(doPn[1].he, doPn[0]) : lido(n.he, n.leitura)}
        <Elementos n={n} /> <Marcas fontes={doPn ? doPn[1].fontes : comOPnPrimeiro(n.fontes)} />
      </span>
      {doPn && (
        <span className="nome-leitura">
          {verbeteDoPn && (
            <>
              <Link to={`/verbete/${encodeURIComponent(proprio.glId)}`}>{proprio.pt}</Link>{' '}
            </>
          )}
          {n.he && <Hebraico texto={n.he} />} <Translit texto={n.leitura} /> <Marcas fontes={n.fontes} />
        </span>
      )}
      {alternativas.length > 0 && (
        <span className="nome-leitura nome-alternativas">
          ou{' '}
          {alternativas.map((a, k) => (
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
      {[...divergentes]
        .filter(([leitura]) => leitura !== doPn?.[0])
        .map(([leitura, d]) => (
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
export function linhasDaInscricao(i: InscricaoCssl, semLingua = false): [string, ReactNode][] {
  const linhas: [string, ReactNode][] = []
  if (i.leituras.length > 0) linhas.push(['Inscrição', <Inscricao i={i} semLingua={semLingua} />])
  for (const n of i.nomes) {
    const [m, f] = ROTULO[n.papel] ?? ROTULO.indeterminado!
    linhas.push([n.genero === 'f' ? f : m, <Nome n={n} />])
  }
  return linhas
}

/** As linhas [rótulo, valor] da inscrição e dos nomes dos registros da CSSL do objeto (a primeira inscrição de cada leitura). */
export function linhasDosNomes(registros: readonly RegistroCssl[]): [string, ReactNode][] {
  const vistas = new Set<string>()
  const linguas = new Set<string>()
  const linhas: [string, ReactNode][] = []
  for (const r of registros) {
    const i = r.inscricao
    if (!i) continue
    const k = i.leituras.map((l) => l.leitura).join('|')
    if (vistas.has(k)) continue
    vistas.add(k)
    // a mesma língua, da mesma fonte, aparece uma vez só (os registros de um selo que está duas vezes na CSSL)
    const daLingua = `${i.lingua}|${i.linguaFonte}`
    linhas.push(...linhasDaInscricao(i, linguas.has(daLingua)))
    linguas.add(daLingua)
  }
  return linhas
}
