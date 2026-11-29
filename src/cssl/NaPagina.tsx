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
 * O valor da ficha com o da CSSL (decisão 1 do usuário, 29/11): o do livro primeiro; o da CSSL embaixo, com a marca. Texto
 * igual: uma linha só, a do livro, com a marca «CSSL» ao lado. Sem valor no livro: só a linha da CSSL. Um registro por linha.
 */
export function ValorComCssl({
  livro,
  textoDoLivro,
  registros,
  campo,
  idioma,
}: {
  livro: ReactNode
  textoDoLivro: string | null
  registros: readonly RegistroCssl[]
  campo: CampoDaFicha
  idioma: Idioma
}) {
  const comValor = registros.filter((r) => r[campo])
  const iguais = textoDoLivro ? comValor.filter((r) => mesmoTexto(textoMostrado(r, campo, idioma), textoDoLivro)) : []
  const outros = comValor.filter((r) => !iguais.includes(r))
  // registros com o mesmo valor (Prova 7 e Prova 8 com a mesma data): uma linha, com as marcas de todos
  const grupos: RegistroCssl[][] = []
  for (const r of outros) {
    const g = grupos.find((x) => mesmoTexto(textoMostrado(x[0]!, campo, idioma), textoMostrado(r, campo, idioma)))
    if (g) g.push(r)
    else grupos.push([r])
  }
  return (
    <>
      {livro !== null && livro !== undefined && livro !== '' && (
        <span className="ficha-valor-do-livro">
          {livro}
          {iguais.map((r) => (
            <Fragment key={r.uuid}>
              {' '}
              <MarcaCssl texto={marcaDoRegistro(r, registros.length)} />
            </Fragment>
          ))}
        </span>
      )}
      {grupos.map((g) => (
        <span key={g[0]!.uuid} className="ficha-valor-cssl">
          <CampoDaCssl r={g[0]!} campo={campo} idioma={idioma} />{' '}
          <MarcaCssl texto={registros.length > 1 ? `CSSL ${g.map((r) => r.identificador).join(' · ')}` : 'CSSL'} />
        </span>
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
