/**
 * O sítio no Anhang do livro em capítulos, na página do sítio (a Nunn; Tarefa 24b da Nunn, tela 4 aprovada,
 * 04-sitio-anhang.html; decisão 110, q4 A): a seção «No livro: Nunn, Anhang», com as páginas, «Ler no livro», a chave
 * «Mostrar o alemão», a bibliografia como impressa, as partes («a · Localização», «Achados») e as notas. O texto é o da
 * leitura (`apendiceDosSitios`): no português, com os termos; as peças que a linha «Achados» (e o resto do texto) cita viram
 * links ao objeto, em negrito como impressas (`linksDaSecao`). Um sítio com dois trechos no Anhang (um nome repetido no Anhang,
 * três vezes no livro real) tem uma seção para cada, com o cabeçalho impresso que os distingue. Sem trecho, nada aparece.
 */
import { comArtigo, linguaDaObra } from '../banco/linguas'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { apendiceDosSitios } from '../banco/leitura'
import type { SecaoDetalhe } from '../banco/tipos'
import { BotaoDaLeitura } from '../leitura/LerNoLivro'
import { CitacoesNoTexto } from '../item/CitacoesNoTexto'
import { linksDaSecao } from '../leitura/linksDaSecao'
import { rotuloDoLivro } from '../leitura/rotulos'
import { Salto, saltosDasNotas, TextoNaLingua, useCartaoDoLido } from '../telas/Paragrafo'
import { useCarregar } from '../ui/useCarregar'
import { linhasDoSitio, trechoDaLinha } from './apendice'

/** O bloco impresso não liga peças. */
const semLinks = () => []

/** «p. 208», «pp. 238–239». */
const paginasDaSecao = ({ primeira, ultima }: SecaoDetalhe['paginas']): string | null =>
  primeira === null ? null : ultima === null || ultima === primeira ? `p. ${primeira}` : `pp. ${primeira}–${ultima}`

/** As seções do Anhang destes sítios (`ids`: o da página e os mesclados nele). Nada enquanto carrega, sem trecho ou com erro. */
export function NoApendice({ ids }: { ids: readonly string[] }) {
  const chave = ids.join(',')
  const carga = useCarregar(() => apendiceDosSitios(chave.split(',')), chave, { manter: true })
  if (carga.fase !== 'ok' || carga.dados.length === 0) return null
  const porLivro = new Map<string, number>()
  for (const s of carga.dados) porLivro.set(s.sigla, (porLivro.get(s.sigla) ?? 0) + 1)
  return (
    <>
      {carga.dados.map((s) => (
        <CitacoesNoTexto key={`${s.sigla}|${s.localizador}`} unidades={[...s.trechos, ...s.notas].map((t) => t.id)}>
          <SecaoDoSitio secao={s} comCabecalho={porLivro.get(s.sigla)! > 1} />
        </CitacoesNoTexto>
      ))}
    </>
  )
}

type Lingua = 'pt' | 'de'

function SecaoDoSitio({ secao, comCabecalho }: { secao: SecaoDetalhe; comCabecalho: boolean }) {
  const traduzido = secao.trechos.some((t) => t.portugues !== null)
  const [alemao, setAlemao] = useState(false)
  const lingua: Lingua = traduzido && !alemao ? 'pt' : 'de'
  // `'de'` é a chave do original; a língua dele é a do livro (o alemão da Nunn; src/banco/linguas.ts)
  const original = linguaDaObra(secao.sigla)
  const raiz = useRef<HTMLDivElement>(null)
  const cartao = useCartaoDoLido(raiz)
  const idNotas = useId()
  const rotulo = `No livro: ${rotuloDoLivro(secao.sigla)}, Anhang`
  const paginas = paginasDaSecao(secao.paginas)
  const links = useCallback((texto: string, trechoId: string) => linksDaSecao(texto, secao.referencias, secao.remissoes, { trechoId, obra: rotuloDoLivro(secao.sigla) }), [secao])

  // cada trecho em linhas; o trecho de cada linha, para o desenho do § (os termos, os links, as chamadas)
  const linhas = useMemo(
    () =>
      secao.trechos.flatMap((t) => {
        const texto = lingua === 'pt' && t.portugues !== null ? t.portugues : t.texto
        const outro = lingua === 'pt' ? t.texto : t.portugues
        return linhasDoSitio(texto, outro).map((linha, i) => ({ linha, trecho: trechoDaLinha(t, lingua, linha, i) }))
      }),
    [secao.trechos, lingua],
  )
  const notas = useMemo(() => secao.notas.map((n) => n.ordinal), [secao.notas])
  // as linhas com chamadas de nota possíveis: as partes, o texto e o bloco impresso (a chamada pode fechar a bibliografia)
  const corridas = useMemo(() => linhas.filter((l) => l.linha.tipo !== 'cabecalho').map((l) => l.trecho), [linhas])
  const saltos = useMemo(() => saltosDasNotas(corridas, lingua, notas, idNotas), [corridas, lingua, notas, idNotas])

  return (
    <section className="detalhe-secao sitio-anhang" aria-label={rotulo}>
      <div className="detalhe-secao-topo">
        <h2>{rotulo}</h2>
        {paginas && <span className="codigo">{paginas}</span>}
      </div>
      <div className="sitio-anhang-acoes">
        <BotaoDaLeitura para={secao.rota} rotulo="Ler no livro" />
        {traduzido && (
          <button type="button" role="switch" aria-checked={alemao} className="paragrafo-chave" onClick={() => setAlemao((a) => !a)}>
            <span className="paragrafo-chave-trilho" aria-hidden="true" />
            Mostrar {comArtigo(original)}
          </button>
        )}
      </div>
      <div className="sitio-anhang-texto" ref={raiz} lang={lingua === 'de' ? original : undefined}>
        {!traduzido && (
          <p className="sitio-anhang-aviso" lang="pt-BR">
            <small className="paragrafo-sem-traducao">sem tradução ainda; o original:</small>
          </p>
        )}
        {linhas.map(({ linha, trecho }) => {
          if (linha.tipo === 'cabecalho')
            return comCabecalho ? (
              <p key={trecho.id} className="sitio-anhang-cabecalho" lang={original}>
                {linha.texto}
              </p>
            ) : null
          if (linha.tipo === 'impresso')
            // como impresso: sem links a peças (um «Tf.» da bibliografia é de outro livro), só a chamada de nota
            return (
              <TextoNaLingua
                key={trecho.id}
                t={trecho}
                lingua={lingua}
                referencias={secao.referencias}
                corrigido={false}
                cartao={cartao}
                classe="sitio-anhang-bib"
                lang={original}
                notas={notas}
                saltos={saltos}
                links={semLinks}
                chamadaEmSup
                original={original}
              />
            )
          return (
            <TextoNaLingua
              key={trecho.id}
              t={trecho}
              lingua={lingua}
              referencias={secao.referencias}
              corrigido={false}
              cartao={cartao}
              classe="sitio-anhang-linha"
              notas={notas}
              saltos={saltos}
              links={links}
              chamadaEmSup
              original={original}
              antes={
                linha.etiqueta ? (
                  <span className="ler-etiqueta" lang={lingua === 'pt' ? undefined : original}>
                    {linha.etiqueta}
                  </span>
                ) : undefined
              }
            />
          )
        })}
        {secao.notas.length > 0 && (
          <ol className="sitio-anhang-notas" aria-label="Notas">
            {secao.notas.map((t) => (
              <li key={t.id} className="paragrafo-nota" id={saltos.nota(t.ordinal)} tabIndex={-1}>
                {saltos.primeiraChamada.has(t.ordinal) ? (
                  <Salto alvo={saltos.chamada(t.ordinal)} className="paragrafo-nota-volta" rotulo={`Voltar à chamada da nota ${t.ordinal}`}>
                    {t.ordinal}
                  </Salto>
                ) : (
                  <b>{t.ordinal}</b>
                )}{' '}
                <TextoNaLingua t={t} lingua={lingua} referencias={secao.referencias} corrigido={false} cartao={cartao} classe="paragrafo-nota-texto" nota links={links} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
