/**
 * As peças da CSSL na cabeça, na ficha e na bibliografia da página do objeto (auditoria de 29/11/2026, seção 3): cada dado da
 * CSSL fica no lugar do seu tipo, com a marca «CSSL» (a etiqueta contornada que o app já usa para «do texto» e «do capítulo»).
 * A marca é texto, não só estilo: o leitor de tela diz de onde vem o dado.
 */
import { Fragment, useId, type ReactNode } from 'react'
import { htmlComItalico, TextoComTermos } from '../item/Secoes'
import type { Idioma } from '../item/Leitura'
import type { MetaCssl, RegistroCssl } from './consultas'
import { linguaDoCampo, marcaDoRegistro, mesmoTexto, textoMostrado, type CampoDaFicha, type LinhaDaBibliografiaCssl } from './integracao'
import './Integracao.css'

/** A marca da fonte: «CSSL», ou «CSSL Prova 7» quando a peça tem mais de um registro. */
export function MarcaCssl({ texto = 'CSSL' }: { texto?: string }) {
  return (
    <small className="item-ficha-do-texto marca-cssl" data-testid="marca-cssl">
      <span className="marca-skc">{texto}</span>
    </small>
  )
}

/**
 * Os identificadores da CSSL nos «números nas fontes» da cabeça (C-3): «CSSL Teste-CSSL 7», com o DOI (aba nova; o mesmo
 * nome acessível e o mesmo `title` da seção de antes) e, na ligação deduzida no processamento, a marca «a confirmar» com o
 * motivo (dica real e `aria-describedby`; C-11).
 */
export function CsslNaCabeca({ registros }: { registros: readonly RegistroCssl[] }) {
  const id = useId()
  if (registros.length === 0) return null
  return (
    <span className="cabeca-cssl" data-testid="cssl-na-cabeca">
      <span aria-hidden="true"> · </span>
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
export function CampoDaCssl({ r, campo, idioma }: { r: RegistroCssl; campo: CampoDaFicha; idioma: Idioma }) {
  const pt = idioma === 'pt' ? r.pt[campo] : undefined
  const links = r.links[campo]
  if (pt)
    return (
      <span lang="pt-BR">
        <TextoComTermos texto={pt.texto} termos={pt.termos} links={links?.pt} />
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
}

/**
 * O valor da ficha com as fontes (decisões do usuário, 29/11): cada valor na MESMA linha, com a marca da fonte no fim
 * («Período persa (séc. 6–4 aEC) [NUNN] Período persa (final do séc. 6–…). [CSSL]»); o do livro primeiro. O valor da CSSL
 * igual ao de um livro não se repete: o do livro leva as duas marcas. Registros da CSSL com o mesmo valor: um valor, com as
 * marcas de todos.
 */
export function ValorComFontes({
  doLivro,
  registros,
  campo,
  idioma,
}: {
  doLivro: readonly ValorDoLivro[]
  registros: readonly RegistroCssl[]
  campo: CampoDaFicha | null
  idioma: Idioma
}) {
  const comValor = campo ? registros.filter((r) => r[campo]) : []
  const iguais = new Map<string, RegistroCssl[]>()
  const grupos: RegistroCssl[][] = []
  for (const r of comValor) {
    const t = textoMostrado(r, campo!, idioma)
    const doMesmo = doLivro.find((v) => mesmoTexto(v.texto, t))
    if (doMesmo) {
      iguais.set(doMesmo.chave, [...(iguais.get(doMesmo.chave) ?? []), r])
      continue
    }
    const g = grupos.find((x) => mesmoTexto(textoMostrado(x[0]!, campo!, idioma), t))
    if (g) g.push(r)
    else grupos.push([r])
  }
  const marcaCssl = (rs: readonly RegistroCssl[]) => (registros.length > 1 ? `CSSL ${rs.map((r) => r.identificador).join(' · ')}` : 'CSSL')
  const pecas: ReactNode[] = [
    ...doLivro.map((v) => (
      <span key={v.chave} className="ficha-valor ficha-valor-do-livro">
        {v.conteudo} <MarcaDaFonte texto={v.marca} dica={v.dica} testId={v.testId} />
        {iguais.has(v.chave) && (
          <>
            {' '}
            <MarcaCssl texto={marcaCssl(iguais.get(v.chave)!)} />
          </>
        )}
      </span>
    )),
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
  const nomes = [...new Map(registros.filter((r) => r.sitio).map((r) => [r.sitio, r] as const)).values()]
  return (
    <>
      {nomes.map((r) => (
        <span key={r.sitio} className="ficha-sitio-cssl">
          {r.sitio} <MarcaCssl texto={nomes.length > 1 || registros.length > 1 ? marcaDoRegistro(r, registros.length) : 'CSSL'} />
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
