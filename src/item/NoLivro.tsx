import { useId } from 'react'
import { Link } from 'react-router'
import { LinkComOrigem, OrigemDosLinks } from '../app/OrigemDosLinks'
import { lugarNoLivroEmCapitulos, passoDoItem } from '../banco/leitura'
import type { NoLivro as LugarNoLivro } from '../banco/tipos'
import { useRotaDaLeitura } from '../leitura/LerNoLivro'
import { LIVROS_DE_AUTOR, rotuloDoLivro } from '../leitura/rotulos'
import { Icon } from '../ui/Icon'
import { useCarregar } from '../ui/useCarregar'
import { chaveDaObra, rotuloDaObra, tituloDoGrupo, type TituloDoLivro as Titulo } from '../telas/obras'
import { rotuloDaSubcolecao } from '../ui/tituloDoGrupo'
import type { Idioma } from './Leitura'
import { LINGUA_PADRAO, linguaDaObra } from '../banco/linguas'
import './NoLivro.css'

/**
 * O título da subcoleção no caminho: o número do sumário e o título («1.2–1.3 Figuras de prova e sinais de teste»; «1. Selos
 * de prova…» na seção do livro em parágrafos), pela regra do caminho da página do § (`rotuloDaSubcolecao`, Tarefa 6).
 */
function tituloDaSubcolecao(s: NonNullable<LugarNoLivro['subcolecao']>, idioma: Idioma, lingua: string = LINGUA_PADRAO): Titulo {
  return { texto: rotuloDaSubcolecao(s.numero, idioma === 'de' ? s.tituloDe : s.titulo), ...(idioma === 'de' ? { lang: lingua } : {}) }
}

/**
 * O caminho de um lugar do livro em parágrafos como «No livro» o mostra, em texto («III. … › 1. …»): a voz da figura não
 * repete o caminho do § quando é este (auditoria de UI de 04/12/2026, O-3).
 */
export function caminhoNoLivroEmTexto(l: LugarNoLivro, idioma: Idioma): string {
  return [tituloDoGrupo(l.grupo, idioma).texto, ...(l.subcolecao ? [tituloDaSubcolecao(l.subcolecao, idioma).texto] : [])].join(' › ')
}

/**
 * «No livro» (quadro `Objeto`): uma linha por lugar do objeto nos livros. A linha começa com o nome do livro em texto
 * («IPIAO III · …», decisões 83 e 87), para distinguir as linhas quando o objeto está em mais de um livro, e segue com o
 * caminho em links: o período (a obra nas Coleções) › o grupo › a subcoleção, quando há. Sem período, o link já mostra o
 * nome do livro, que então não se repete. Com o original alemão ligado, os títulos do livro em alemão; o nome do livro e o
 * período não têm original no pacote e ficam como estão. Sem lugar (objeto fora de grupo), nada.
 * A linha do livro em parágrafos (o GGG, Tarefa 26) não tem período: «GGG · III. capítulo › 1. seção», com o capítulo e a seção
 * em links (o capítulo é o grupo de cima).
 * A linha do catálogo leva, no fim, o livro aberto (Tarefa 5 da leitura; só o ícone desde 24/12/2026): o passo da entrada do item
 * na leitura da obra. Numa peça de três livros são três ícones, um por linha, cada um com o nome do seu livro.
 * `origens`: o rótulo de cada item do objeto («TESTE I: 3»), a origem que o botão leva à leitura.
 */
export function NoLivro({
  lugares,
  idioma,
  origens,
  compacto = false,
}: {
  lugares: readonly LugarNoLivro[]
  idioma: Idioma
  origens?: ReadonlyMap<string, string | null>
  /** No celular (22/12/2026): uma linha por livro. */
  compacto?: boolean
}) {
  const id = useId()
  if (lugares.length === 0) return null
  if (compacto)
    return (
      <section className="no-livro no-livro-compacto" aria-label="No livro">
        {lugares.map((l) => (
          <LinhaCompacta key={`${l.grupo.id}|${l.subcolecao?.id ?? ''}`} lugar={l} idioma={idioma} origem={origens?.get(l.itemId) ?? null} />
        ))}
      </section>
    )
  return (
    <section className="no-livro" aria-labelledby={id}>
      <h2 className="no-livro-rotulo" id={id}>
        No livro
      </h2>
      {lugares.map((l) => {
        // o original na língua da obra (o francês da MAQ, o inglês da KATZ; src/banco/linguas.ts)
        const lingua = linguaDaObra(l.publicacao)
        const grupo = tituloDoGrupo(l.grupo, idioma, lingua)
        const sub = l.subcolecao ? { id: l.subcolecao.id, ...tituloDaSubcolecao(l.subcolecao, idioma, lingua) } : null
        // Um período vazio ('' no pacote) conta como sem período: o nome do livro vira o link, sem repetir.
        const periodo = l.periodo?.trim() || null
        if (l.emCapitulos) return <LugarNoLivroEmCapitulos key={`${l.grupo.id}|${l.subcolecao?.id ?? ''}`} lugar={l} origem={origens?.get(l.itemId) ?? null} />
        if (l.emParagrafos) {
          return (
            <p className="no-livro-caminho" key={`${l.grupo.id}|${l.subcolecao?.id ?? ''}`}>
              <span className="no-livro-livro">{rotuloDaObra(l.publicacao, l.volume)}</span>
              <span className="no-livro-sep" aria-hidden="true">
                {' · '}
              </span>
              <Link to={`/grupo/${encodeURIComponent(l.grupo.id)}`} lang={grupo.lang}>
                {grupo.texto}
              </Link>
              {sub && (
                <>
                  <Separador />
                  <Link to={`/grupo/${encodeURIComponent(sub.id)}`} lang={sub.lang}>
                    {sub.texto}
                  </Link>
                </>
              )}
            </p>
          )
        }
        return (
          <div className="no-livro-lugar" key={`${l.grupo.id}|${l.subcolecao?.id ?? ''}`}>
            <p className="no-livro-caminho">
              {periodo && (
                <>
                  <span className="no-livro-livro">{rotuloDaObra(l.publicacao, l.volume)}</span>
                  <span className="no-livro-sep" aria-hidden="true">
                    {' · '}
                  </span>
                </>
              )}
              <Link to={`/colecoes?obra=${encodeURIComponent(chaveDaObra(l.publicacao, l.volume))}`}>{periodo ?? rotuloDaObra(l.publicacao, l.volume)}</Link>
              <Separador />
              <Link to={`/grupo/${encodeURIComponent(l.grupo.id)}`} lang={grupo.lang}>
                {grupo.texto}
              </Link>
              {sub && (
                <>
                  <Separador />
                  <Link to={`/grupo/${encodeURIComponent(sub.id)}`} lang={sub.lang}>
                    {sub.texto}
                  </Link>
                </>
              )}
            </p>
            <LerAEntrada itemId={l.itemId} livro={rotuloDaObra(l.publicacao, l.volume)} origem={origens?.get(l.itemId) ?? null} />
          </div>
        )
      })}
    </section>
  )
}

/**
 * Uma linha por livro, no celular (22/12/2026): o livro aberto abre a leitura no passo da peça, a sigla diz qual é o livro e o
 * link leva ao grupo onde a peça está (o mais fundo; o caminho inteiro está na página dele). O livro sem leitura por passos (o
 * GGG) fica sem o ícone, na mesma coluna.
 */
function LinhaCompacta({ lugar: l, idioma, origem }: { lugar: LugarNoLivro; idioma: Idioma; origem: string | null }) {
  const carga = useCarregar(
    async () => {
      if (l.emParagrafos) return null
      if (l.emCapitulos) return (await lugarNoLivroEmCapitulos(l.itemId))?.rota ?? null
      return passoDoItem(l.itemId)
    },
    `${l.itemId}|${l.grupo.id}`,
  )
  const rota = carga.fase === 'ok' ? carga.dados : null
  const lingua = linguaDaObra(l.publicacao)
  const livro = l.emCapitulos ? livroEmCapitulos(l) : rotuloDaObra(l.publicacao, l.volume)
  const lugar = l.subcolecao ? { id: l.subcolecao.id, ...tituloDaSubcolecao(l.subcolecao, idioma, lingua) } : { id: l.grupo.id, ...tituloDoGrupo(l.grupo, idioma, lingua) }
  return (
    <div className="no-livro-linha">
      <span className="no-livro-abrir">
        {rota && (
          <AbrirNoLivro rota={rota} livro={livro} origem={origem} className="tip-start" />
        )}
      </span>
      <span className="no-livro-livro">{livro}</span>
      <Link className="no-livro-grupo" to={`/grupo/${encodeURIComponent(lugar.id)}`} lang={lugar.lang}>
        {lugar.texto}
      </Link>
    </div>
  )
}

/**
 * «Ler no livro» da linha do catálogo (Tarefa 5 da leitura, desenho 3): abre o passo da entrada do item na leitura da obra,
 * levando a origem (decisão 85) com o rótulo do item («TESTE I: 3»): a leitura mostra «‹ TESTE I: 3». O livro em parágrafos
 * (o GGG) não tem passo de leitura: a linha dele fica sem o botão.
 */
function LerAEntrada({ itemId, livro, origem }: { itemId: string; livro: string; origem: string | null }) {
  const leitura = useRotaDaLeitura(passoDoItem, itemId)
  return leitura ? <AbrirNoLivro rota={leitura} livro={livro} origem={origem} /> : null
}

/** O livro aberto: a peça no livro, com a origem que a leitura mostra no «‹». */
function AbrirNoLivro({ rota, livro, origem, className = '' }: { rota: string; livro: string; origem: string | null; className?: string }) {
  return (
    <OrigemDosLinks rotulo={origem}>
      <LinkComOrigem className={`icon-button ${className}`.trim()} to={rota} aria-label={`Ler no livro: ${livro}`} data-tip="Ler no livro">
        <Icon name="livro" size={20} />
      </LinkComOrigem>
    </OrigemDosLinks>
  )
}

/** O livro em capítulos: o de um autor diz de qual obra se trata («ÄAPI II», «Leith 1997»; 28/12/2026); os outros, só a sigla. */
const livroEmCapitulos = (l: Pick<LugarNoLivro, 'publicacao' | 'volume'>) => (LIVROS_DE_AUTOR.includes(l.publicacao) ? rotuloDaObra(l.publicacao, l.volume) : rotuloDoLivro(l.publicacao))

/**
 * A linha do livro em capítulos (telas 2 e 3 da Nunn): o nome do livro («Nunn») e o caminho da peça como a leitura o mostra (os
 * grupos em links, os títulos do livro em português), e «Ler no livro», que abre o passo dela (a entrada do selo, ou a seção que
 * discute a figura). Antes de chegar o caminho, os grupos do lugar.
 */
function LugarNoLivroEmCapitulos({ lugar, origem }: { lugar: LugarNoLivro; origem: string | null }) {
  const carga = useCarregar(() => lugarNoLivroEmCapitulos(lugar.itemId), lugar.itemId)
  const dados = carga.fase === 'ok' ? carga.dados : null
  const partes = dados
    ? dados.trilha
    : [
        { rotulo: tituloDoGrupo(lugar.grupo).texto, grupo: lugar.grupo.id },
        ...(lugar.subcolecao ? [{ rotulo: rotuloDaSubcolecao(lugar.subcolecao.numero, lugar.subcolecao.titulo), grupo: lugar.subcolecao.id }] : []),
      ]
  return (
    <div className="no-livro-lugar">
      <p className="no-livro-caminho">
        <span className="no-livro-livro">{livroEmCapitulos(lugar)}</span>
        <span className="no-livro-sep" aria-hidden="true">
          {' · '}
        </span>
        {partes.map((t, i) => (
          <span key={i}>
            {i > 0 && <Separador />}
            {'grupo' in t && t.grupo ? (
              <Link to={`/grupo/${encodeURIComponent(t.grupo)}`}>{t.rotulo}</Link>
            ) : 'rota' in t && t.rota ? (
              <Link to={t.rota} lang={'lang' in t ? t.lang : undefined}>
                {t.rotulo}
              </Link>
            ) : (
              <span lang={'lang' in t ? t.lang : undefined}>{t.rotulo}</span>
            )}
          </span>
        ))}
      </p>
      {dados && <AbrirNoLivro rota={dados.rota} livro={livroEmCapitulos(lugar)} origem={origem} />}
    </div>
  )
}

function Separador() {
  return (
    <span className="no-livro-sep" aria-hidden="true">
      {' › '}
    </span>
  )
}
