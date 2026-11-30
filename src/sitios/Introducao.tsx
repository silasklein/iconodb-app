/**
 * A introdução do sítio no catálogo (CSAPI I–V, CSAJ, CSSL VI), na página do sítio (pedido do usuário, 30/11/2026: a
 * introdução ao sítio associada ao sítio, quando se entra pelo mapa). Uma seção por introdução (o sítio e os mesclados nele):
 * «Introdução ao sítio» com o livro e a página, o texto em português e a chave «Mostrar o original» (alemão ou inglês). O
 * texto vem em parágrafos (linha em branco entre eles) e as tabelas de estratos em Markdown (`| … |`). Sem introdução, nada.
 */
import { useState } from 'react'
import { introducoesDosSitios, type IntroducaoDoSitio } from '../banco/consultas'
import { useCarregar } from '../ui/useCarregar'

/** A obra de cada sigla, como o projeto a cita. */
const OBRA: Record<string, string> = {
  'CSAPI I': 'Keel 1997',
  'CSAPI II': 'Keel 2010',
  'CSAPI III': 'Keel 2010a',
  'CSAPI IV': 'Keel 2013',
  'CSAPI V': 'Keel 2017',
  CSAJ: 'Eggler/Keel 2006',
  'CSSL VI': 'CSSL VI (2025)',
}

export function fonteDaIntroducao(i: Pick<IntroducaoDoSitio, 'livro' | 'pagina'>): string {
  const obra = OBRA[i.livro]
  const livro = obra && obra !== i.livro && !obra.startsWith(i.livro) ? `${obra} (${i.livro})` : (obra ?? i.livro)
  return i.pagina === null ? livro : `${livro}, p. ${i.pagina}`
}

export type Bloco = { tipo: 'paragrafo'; texto: string } | { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] }

const celulas = (l: string) =>
  l
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())

/** O texto em blocos: parágrafos (separados por linha em branco) e tabelas Markdown (linhas que começam com «|»). */
export function blocosDoTexto(texto: string): Bloco[] {
  const saida: Bloco[] = []
  let tabela: string[] = []
  let paragrafo: string[] = []
  const fecharParagrafo = () => {
    const t = paragrafo.join(' ').replace(/\s+/g, ' ').trim()
    if (t) saida.push({ tipo: 'paragrafo', texto: t })
    paragrafo = []
  }
  const fecharTabela = () => {
    if (tabela.length === 0) return
    const separador = (cs: string[]) => cs.every((c) => /^:?-{2,}:?$/.test(c))
    const brutas = tabela.map(celulas)
    // com a linha «| --- |» na segunda posição, a primeira é o cabeçalho (vazio quando o livro não tem cabeçalho)
    const comCabecalho = brutas.length > 1 && separador(brutas[1]!)
    const corpo = (comCabecalho ? brutas.slice(2) : brutas).filter((cs) => !separador(cs) && !cs.every((c) => c === ''))
    const cabecalho = comCabecalho && !brutas[0]!.every((c) => c === '') ? brutas[0]! : []
    if (corpo.length > 0 || cabecalho.length > 0) saida.push({ tipo: 'tabela', cabecalho, linhas: corpo })
    tabela = []
  }
  for (const linha of texto.split('\n')) {
    if (linha.trim().startsWith('|')) {
      fecharParagrafo()
      tabela.push(linha)
    } else {
      fecharTabela()
      if (linha.trim() === '') fecharParagrafo()
      else paragrafo.push(linha)
    }
  }
  fecharTabela()
  fecharParagrafo()
  return saida
}

function Blocos({ texto, lang }: { texto: string; lang?: string }) {
  return (
    <>
      {blocosDoTexto(texto).map((b, i) =>
        b.tipo === 'paragrafo' ? (
          <p key={i} lang={lang}>
            {b.texto}
          </p>
        ) : (
          <div key={i} className="sitio-intro-tabela" lang={lang}>
            <table>
              {b.cabecalho.length > 0 && (
                <thead>
                  <tr>
                    {b.cabecalho.map((c, j) => (
                      <th key={j} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {b.linhas.map((l, j) => (
                  <tr key={j}>
                    {l.map((c, k) => (
                      <td key={k}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      )}
    </>
  )
}

const NOME_DA_LINGUA = { de: 'o alemão', en: 'o inglês' } as const

function Introducao({ intro, comNome }: { intro: IntroducaoDoSitio; comNome: boolean }) {
  const [original, setOriginal] = useState(false)
  const traduzida = intro.textoPt !== null
  const verOriginal = !traduzida || original
  const rotulo = comNome ? `Introdução ao sítio: ${intro.nome}` : 'Introdução ao sítio'
  return (
    <section className="detalhe-secao sitio-anhang sitio-intro" aria-label={rotulo}>
      <div className="detalhe-secao-topo">
        <h2>{rotulo}</h2>
        <span className="codigo">{fonteDaIntroducao(intro)}</span>
      </div>
      {traduzida && (
        <div className="sitio-anhang-acoes">
          <button type="button" role="switch" aria-checked={original} className="paragrafo-chave" onClick={() => setOriginal((o) => !o)}>
            <span className="paragrafo-chave-trilho" aria-hidden="true" />
            Mostrar {NOME_DA_LINGUA[intro.lingua]}
          </button>
        </div>
      )}
      <div className="sitio-anhang-texto">
        {!traduzida && (
          <p className="sitio-anhang-aviso" lang="pt-BR">
            <small className="paragrafo-sem-traducao">sem tradução ainda; o original:</small>
          </p>
        )}
        {verOriginal ? <Blocos texto={intro.original} lang={intro.lingua} /> : <Blocos texto={intro.textoPt!} />}
      </div>
    </section>
  )
}

/** As introduções destes sítios (`ids`: o da página e os mesclados nele). Nada enquanto carrega, sem introdução ou com erro. */
export function IntroducoesDoSitio({ ids }: { ids: readonly string[] }) {
  const chave = ids.join(',')
  const carga = useCarregar(() => introducoesDosSitios(chave.split(',')), chave, { manter: true })
  if (carga.fase !== 'ok' || carga.dados.length === 0) return null
  const nomes = new Set(carga.dados.map((i) => i.nome))
  return (
    <>
      {carga.dados.map((i) => (
        <Introducao key={i.numero} intro={i} comNome={carga.dados.length > 1 && nomes.size > 1} />
      ))}
    </>
  )
}
