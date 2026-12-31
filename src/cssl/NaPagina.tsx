/**
 * As peças da CSSL na cabeça, na ficha e na bibliografia da página do objeto (auditoria de 29/11/2026, seção 3): cada dado da
 * CSSL fica no lugar do seu tipo, com a marca «CSSL» (a etiqueta contornada que o app já usa para «do texto» e «do capítulo»).
 * A marca é texto, não só estilo: o leitor de tela diz de onde vem o dado.
 */
import { createContext, Fragment, useContext, useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useSitiosVivos } from '../sitios/doUsuario'
import { htmlComItalico, TextoComTermos } from '../item/Secoes'
import { mesmaMedida, temUnidade } from '../item/ficha'
import type { Idioma } from '../item/Leitura'
import type { Termo } from '../banco/tipos'
import type { MetaCssl, ObraCitadaCssl, RegistroCssl } from './consultas'
import { cabeEm, dataCabeEm, frases, frasesRepetidas, linguaDoCampo, marcaDoRegistro, mesmoTexto, recortar, textoMostrado, type Trecho, type CampoDaFicha, type LinhaDaBibliografiaCssl } from './integracao'
import './Integracao.css'

/**
 * A fonte única do objeto («CSSL», «NUNN»…), quando ele tem uma só: a cabeça já diz de onde vem, e a ficha não repete a
 * marca em cada linha (decisão do usuário, 04/12/2026, O-8). A marca que diz mais que o nome da fonte (outro registro, uma
 * dica de onde veio o dado) fica.
 */
export const FonteUnica = createContext<string | null>(null)
const marcaRedundante = (unica: string | null, texto: string, dica?: string) => unica !== null && texto === unica && !dica

/** A marca da fonte: «CSSL», ou «CSSL Prova 7» quando a peça tem mais de um registro. */
export function MarcaCssl({ texto = 'CSSL', dica }: { texto?: string; dica?: string }) {
  if (marcaRedundante(useContext(FonteUnica), texto, dica)) return null
  return (
    <small className="item-ficha-do-texto marca-cssl" data-testid="marca-cssl">
      <span className={`marca-skc${dica ? ' tip-start' : ''}`} data-tip={dica}>
        {texto}
      </span>
      {dica && <span className="so-leitor"> ({dica})</span>}
    </small>
  )
}

/**
 * Os identificadores da CSSL nos «números nas fontes» da cabeça (C-3): «CSSL Teste-CSSL 7», com o DOI (aba nova; o mesmo
 * nome acessível e o mesmo `title` da seção de antes) e, na ligação deduzida no processamento, a marca «a confirmar» com o
 * motivo (dica real e `aria-describedby`; C-11).
 */
export function CsslNaCabeca({ registros, separador = true }: { registros: readonly RegistroCssl[]; separador?: boolean }) {
  const id = useId()
  if (registros.length === 0) return null
  return (
    <span className="cabeca-cssl" data-testid="cssl-na-cabeca">
      {separador && <span aria-hidden="true"> · </span>}
      CSSL{' '}
      {registros.map((r, i) => {
        const aConfirmar = r.ligacoes.filter((l) => l.estado === 'a_confirmar')
        const motivo = aConfirmar
          .map((l) => l.motivo)
          .filter(Boolean)
          .join('; ')
        const idDoMotivo = `${id}-${i}`
        return (
          <Fragment key={r.uuid}>
            {i > 0 && ', '}
            {r.doi ? (
              <a href={r.doi} target="_blank" rel="noopener noreferrer" title={`Abrir ${r.identificador} na CSSL (${r.doi})`} className="item-ficha-link">
                {r.identificador}
              </a>
            ) : (
              r.identificador
            )}
            {aConfirmar.length > 0 && (
              <>
                {' '}
                <span
                  className="cssl-a-confirmar"
                  tabIndex={motivo ? 0 : undefined}
                  data-tip={motivo || undefined}
                  aria-describedby={motivo ? idDoMotivo : undefined}
                >
                  ligação a confirmar
                </span>
                {motivo && (
                  <span id={idDoMotivo} className="so-leitor">
                    Motivo: {motivo}
                  </span>
                )}
              </>
            )}
          </Fragment>
        )
      })}
    </span>
  )
}

/** O campo da CSSL como a página o mostra: o português (com verbetes e links) ou o original, com o `lang` certo. */
export function CampoDaCssl({ r, campo, idioma, fora }: { r: RegistroCssl; campo: CampoDaFicha; idioma: Idioma; fora?: readonly Trecho[] }) {
  const pt = idioma === 'pt' ? r.pt[campo] : undefined
  const links = r.links[campo]
  if (fora && fora.length > 0) {
    // sem as frases que o livro já diz (mesclagem por frase): o resto, com os verbetes e os links que ficam inteiros
    const c = pt ? recortar(pt.texto, fora, pt.termos, links?.pt) : recortar(r[campo]!, fora, [], links?.original)
    return (
      <span lang={pt ? 'pt-BR' : linguaDoCampo(r, campo)}>
        <TextoComTermos texto={c.texto} termos={c.termos} links={c.links} portugues={!!pt} />
      </span>
    )
  }
  if (pt)
    return (
      <span lang="pt-BR">
        <TextoComTermos texto={pt.texto} termos={pt.termos} links={links?.pt} portugues />
      </span>
    )
  return (
    <span lang={linguaDoCampo(r, campo)}>
      <TextoComTermos texto={r[campo]!} termos={[]} links={links?.original} />
    </span>
  )
}

/**
 * A marca da fonte de um dado da ficha («IPIAO», «GGG», «NUNN», «CSSL»; pedido do usuário, 29/11): a etiqueta contornada
 * no fim do valor. `dica`: de onde, dentro da fonte, o dado veio («do texto do capítulo»), na dica ao passar o mouse e para o
 * leitor de tela.
 */
export function MarcaDaFonte({ texto, dica, testId = 'marca-da-fonte' }: { texto: string; dica?: string; testId?: string }) {
  if (marcaRedundante(useContext(FonteUnica), texto, dica)) return null
  return (
    <small className="item-ficha-do-texto marca-da-fonte" data-testid={testId}>
      <span className={`marca-skc${dica ? ' tip-start' : ''}`} data-tip={dica}>
        {texto}
      </span>
      {dica && <span className="so-leitor"> ({dica})</span>}
    </small>
  )
}

/** Um valor de um livro na ficha: o que se mostra, o texto para comparar com a CSSL, a marca do livro e, se há, a dica. */
export interface ValorDoLivro {
  chave: string
  conteudo: ReactNode
  /** O texto como mostrado (para comparar com o da CSSL); null quando não se compara. */
  texto: string | null
  marca: string
  dica?: string
  testId?: string
  /** O texto com os verbetes, para a mesclagem por frase poder tirar uma frase dele (sem isto, ele fica inteiro). */
  fonte?: { texto: string; termos: readonly Termo[]; lang: string }
  /** É uma medida: a igualdade é a das medidas (`mesmaMedida`), e a que tem a unidade é a que se lê. */
  medida?: boolean
  /** Os outros livros com o mesmo dado (`juntarIguais`): só a marca deles aparece. */
  tambem?: readonly ValorDoLivro[]
}

/** O mesmo dado em mais de um livro (a peça que ÄAPI II publica de novo, 28/12/2026): uma vez, no lugar do primeiro, com as marcas de todos. */
function juntarIguais(vs: readonly ValorDoLivro[]): ValorDoLivro[] {
  const out: ValorDoLivro[] = []
  for (const v of vs) {
    const i = out.findIndex((x) => (x.medida && v.medida && x.texto && v.texto ? mesmaMedida(x.texto, v.texto) : mesmoTexto(x.texto, v.texto)))
    if (i < 0) out.push(v)
    else if (v.medida && !temUnidade(out[i]!.texto ?? '') && temUnidade(v.texto ?? '')) out[i] = { ...out[i]!, conteudo: v.conteudo, texto: v.texto, fonte: v.fonte, tambem: [...(out[i]!.tambem ?? []), v] }
    else out[i] = { ...out[i]!, tambem: [...(out[i]!.tambem ?? []), v] }
  }
  return out
}

/** A marca do livro de um valor e, quando outros livros dizem o mesmo, as deles. */
function MarcasDoLivro({ v }: { v: ValorDoLivro }) {
  return (
    <>
      {[v, ...(v.tambem ?? [])]
        .filter((x, i, xs) => xs.findIndex((y) => y.marca === x.marca && y.dica === x.dica) === i)
        .map((x, i) => (
          <Fragment key={x.chave}>
            {i > 0 && ' '}
            <MarcaDaFonte texto={x.marca} dica={x.dica} testId={x.testId} />
          </Fragment>
        ))}
    </>
  )
}

/**
 * O valor da ficha com as fontes (pedidos do usuário, 29/11): cada valor na MESMA linha, com a marca da fonte no fim; o do
 * livro primeiro. Mescla:
 * - valor igual: uma vez, com as marcas das duas fontes;
 * - um cabe inteiro no outro (toda palavra de conteúdo de um está no outro: «Período persa (séc. 6–4 aEC)» e «Período persa
 *   (final do séc. 6–final do séc. 4 aEC)»): fica só o mais diferenciado, com a marca da fonte dele; a marca da outra fonte
 *   vem ao lado, com o texto dela na dica (nada se perde);
 * - senão, os dois. Registros da CSSL com o mesmo valor: um valor, com as marcas de todos.
 */
export function ValorComFontes({
  doLivro: valores,
  registros,
  campo,
  idioma,
}: {
  doLivro: readonly ValorDoLivro[]
  registros: readonly RegistroCssl[]
  campo: CampoDaFicha | null
  idioma: Idioma
}) {
  const doLivro = juntarIguais(valores)
  const comValor = campo ? registros.filter((r) => r[campo]) : []
  const texto = (r: RegistroCssl) => textoMostrado(r, campo!, idioma) ?? ''
  const cabe = campo === 'datacao' ? dataCabeEm : cabeEm
  // por valor do livro: os registros iguais; os mais diferenciados (que tomam o lugar dele); os que cabem nele
  const iguais = new Map<string, RegistroCssl[]>()
  const maiores = new Map<string, RegistroCssl[]>()
  const menores = new Map<string, RegistroCssl[]>()
  const grupos: RegistroCssl[][] = []
  const parciais = new Map<string, { rs: RegistroCssl[]; daCssl: Trecho[]; doLivro: Trecho[] }>()
  // as frases do livro que cabem numa frase MAIS rica da CSSL (as de mesmo conteúdo saem da CSSL, não do livro)
  const livroFora = (l: string, c: string): Trecho[] => {
    const deC = frases(c).map((f) => c.slice(f.inicio, f.fim))
    return frasesRepetidas(l, c, cabe).filter((f) => {
      const frase = l.slice(f.inicio, f.fim)
      return deC.some((x) => cabe(frase, x) && !cabe(x, frase))
    })
  }
  const trechosDe = (t: string, fs: readonly Trecho[]) => fs.map((f) => t.slice(f.inicio, f.fim).trim()).join(' ')
  const junto = (m: Map<string, RegistroCssl[]>, k: string, r: RegistroCssl) => m.set(k, [...(m.get(k) ?? []), r])
  for (const r of comValor) {
    const t = texto(r)
    const igual = doLivro.find((v) => mesmoTexto(v.texto, t))
    if (igual) {
      junto(iguais, igual.chave, r)
      continue
    }
    // o maior tem de ter o MESMO texto nos registros que tomam o lugar (senão, cada um fica no seu grupo)
    const cabeNaCssl = doLivro.find((v) => cabe(v.texto, t) && (!maiores.get(v.chave) || mesmoTexto(texto(maiores.get(v.chave)![0]!), t)))
    if (cabeNaCssl) {
      junto(maiores, cabeNaCssl.chave, r)
      continue
    }
    const cabeNoLivro = doLivro.find((v) => cabe(t, v.texto))
    if (cabeNoLivro) {
      junto(menores, cabeNoLivro.chave, r)
      continue
    }
    // por frase: as frases de um que já estão numa frase do outro saem dele (a da CSSL, quando as duas dizem o mesmo)
    const parcial = doLivro.find((v) => v.texto && !parciais.has(v.chave) && (frasesRepetidas(t, v.texto, cabe).length > 0 || (v.fonte && livroFora(v.texto, t).length > 0)))
    if (parcial) {
      parciais.set(parcial.chave, { rs: [r], daCssl: frasesRepetidas(t, parcial.texto!, cabe), doLivro: parcial.fonte ? livroFora(parcial.texto!, t) : [] })
      continue
    }
    const g = grupos.find((x) => mesmoTexto(texto(x[0]!), t))
    if (g) g.push(r)
    else grupos.push([r])
  }
  const marcaCssl = (rs: readonly RegistroCssl[]) => (registros.length > 1 ? `CSSL ${rs.map((r) => r.identificador).join(' · ')}` : 'CSSL')
  const dicaDoLivro = (v: ValorDoLivro) => `${v.marca}${v.dica ? `, ${v.dica}` : ''}: ${v.texto ?? ''}`.trim()
  const pecas: ReactNode[] = [
    ...doLivro.map((v) => {
      const maior = maiores.get(v.chave)
      if (maior) {
        // o da CSSL é mais diferenciado: ele fica, e a marca do livro vem ao lado, com o texto do livro na dica
        return (
          <span key={v.chave} className="ficha-valor ficha-valor-mesclado">
            <CampoDaCssl r={maior[0]!} campo={campo!} idioma={idioma} /> <MarcaCssl texto={marcaCssl(maior)} />{' '}
            <MarcaDaFonte texto={v.marca} dica={dicaDoLivro(v)} testId={v.testId} />
            {iguais.has(v.chave) && (
              <>
                {' '}
                <MarcaCssl texto={marcaCssl(iguais.get(v.chave)!)} />
              </>
            )}
          </span>
        )
      }
      const p = parciais.get(v.chave)
      if (p) {
        const r = p.rs[0]!
        const t = texto(r)
        const corte = p.doLivro.length && v.fonte ? recortar(v.fonte.texto, p.doLivro, v.fonte.termos) : null
        return (
          <Fragment key={v.chave}>
            <span className="ficha-valor ficha-valor-do-livro">
              {corte ? (
                <span lang={v.fonte!.lang}>
                  <TextoComTermos texto={corte.texto} termos={corte.termos} portugues={v.fonte!.lang === 'pt-BR'} />
                </span>
              ) : (
                v.conteudo
              )}{' '}
              <MarcasDoLivro v={v} />
              {p.daCssl.length > 0 && (
                <>
                  {' '}
                  <MarcaCssl texto={marcaCssl(p.rs)} dica={`${marcaCssl(p.rs)}: ${trechosDe(t, p.daCssl)}`} />
                </>
              )}
            </span>{' '}
            <span className="ficha-valor ficha-valor-cssl">
              <CampoDaCssl r={r} campo={campo!} idioma={idioma} fora={p.daCssl} /> <MarcaCssl texto={marcaCssl(p.rs)} />
              {p.doLivro.length > 0 && (
                <>
                  {' '}
                  <MarcaDaFonte texto={v.marca} dica={`${v.marca}: ${trechosDe(v.fonte!.texto, p.doLivro)}`} />
                </>
              )}
            </span>
          </Fragment>
        )
      }
      return (
        <span key={v.chave} className="ficha-valor ficha-valor-do-livro">
          {v.conteudo} <MarcasDoLivro v={v} />
          {iguais.has(v.chave) && (
            <>
              {' '}
              <MarcaCssl texto={marcaCssl(iguais.get(v.chave)!)} />
            </>
          )}
          {(menores.get(v.chave) ?? []).map((r) => (
            <Fragment key={r.uuid}>
              {' '}
              <MarcaCssl texto={marcaCssl([r])} dica={`${marcaCssl([r])}: ${texto(r)}`} />
            </Fragment>
          ))}
        </span>
      )
    }),
    ...grupos.map((g) => (
      <span key={g[0]!.uuid} className="ficha-valor ficha-valor-cssl">
        <CampoDaCssl r={g[0]!} campo={campo!} idioma={idioma} /> <MarcaCssl texto={marcaCssl(g)} />
      </span>
    )),
  ]
  return (
    <>
      {pecas.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {p}
        </Fragment>
      ))}
    </>
  )
}

/** Os sítios da CSSL (decisão 2, opção A): quando o objeto está «sem sítio», o nome que a CSSL dá, com a marca. */
export function SitiosDaCssl({ registros }: { registros: readonly RegistroCssl[] }) {
  // O sítio do cadastro (N-1, 04/12/2026): o nome de agora (o do livro, quando a CSSL e um livro têm o mesmo sítio; o corrigido
  // pela pessoa), com o link à página dele; o mesmo sítio por dois registros, uma vez.
  const vivos = useSitiosVivos()
  const nomeDe = (r: RegistroCssl) => (r.sitioId ? (vivos.nome(r.sitioId, r.sitio) ?? r.sitio) : r.sitio)
  const nomes = [...new Map(registros.filter((r) => r.sitio).map((r) => [r.sitioId ?? r.sitio, r] as const)).values()]
  return (
    <>
      {nomes.map((r) => (
        <span key={r.sitioId ?? r.sitio} className="ficha-sitio-cssl">
          {r.sitioId ? (
            <Link className="item-ficha-link" to={`/sitio/${encodeURIComponent(r.sitioId)}`}>
              {nomeDe(r)}
            </Link>
          ) : (
            nomeDe(r)
          )}{' '}
          <MarcaCssl texto={nomes.length > 1 || registros.length > 1 ? marcaDoRegistro(r, registros.length) : 'CSSL'} />
        </span>
      ))}
    </>
  )
}

/**
 * Uma linha da bibliografia da CSSL (C-6, C-8): a citação como impressa, com os links que já tinha, a marca do registro e,
 * quando foi esta citação que ligou a peça à CSSL, «ligou esta peça à CSSL». `chicago`: a forma Chicago da obra (não se
 * repete quando a linha fica embaixo da mesma obra do livro).
 */
export function LinhaDaCssl({ linha, comChicago }: { linha: LinhaDaBibliografiaCssl; comChicago: boolean }) {
  return (
    <>
      <span className="bibliografia-linha">
        <span className="bibliografia-citacao bibliografia-citacao-cssl">
          <TextoComTermos texto={linha.texto} termos={[]} links={linha.links} />
        </span>
        <span className="marca-skc bibliografia-fonte">CSSL {linha.identificadores.join(' · ')}</span>
        {linha.ligou && <span className="bibliografia-sua">ligou esta peça à CSSL</span>}
      </span>
      {comChicago && (linha.chicagoHtml || linha.chicago) && (
        <span className="bibliografia-chicago">{linha.chicagoHtml ? htmlComItalico(linha.chicagoHtml) : linha.chicago}</span>
      )}
    </>
  )
}

/** As obras citadas no meio da descrição da CSSL, depois das publicações da peça: a citação leva à obra. */
export function CitadasNaDescricao({ obras }: { obras: readonly ObraCitadaCssl[] }) {
  const id = useId()
  if (obras.length === 0) return null
  return (
    <section className="cssl-citadas" aria-labelledby={id}>
      <h3 className="cssl-fontes-titulo" id={id}>
        Citadas na descrição
      </h3>
      <ul className="bibliografia-item">
        {obras.map((o) => (
          <li key={o.bibId} className="bibliografia-obra" data-obra={o.bibId}>
            <span className="bibliografia-linha">
              <Link to={`/obra/${encodeURIComponent(o.bibId)}`} className="bibliografia-citacao">
                {o.curta}
              </Link>
            </span>
            {(o.chicagoHtml || o.chicago) && <span className="bibliografia-chicago">{o.chicagoHtml ? htmlComItalico(o.chicagoHtml) : o.chicago}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** «Fontes e licenças» no pé da Bibliografia: o crédito do corpus e as licenças, com o texto de antes (do pé da seção CSSL). */
export function FontesELicencas({ meta }: { meta: MetaCssl }) {
  return (
    <div className="cssl-fontes" data-testid="fontes-e-licencas">
      <h3 className="cssl-fontes-titulo">Fontes e licenças</h3>
      <p className="cssl-credito">
        {meta.credito}. Dados: {meta.licencaDados}; imagens: {meta.licencaMidia}, sem alteração (só o tamanho).
      </p>
    </div>
  )
}
