import { abreviarReferencia } from '../leitura/abreviaturas'
import { linguaDaObra } from '../banco/linguas'
import { Fragment, useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { LinkComOrigem, OrigemDosLinks } from '../app/OrigemDosLinks'
import { paragrafosQueCitam } from '../banco/consultas'
import { secoesQueCitam } from '../banco/leitura'
import { rotuloDoLivro } from '../leitura/rotulos'
import { caminhoDoParagrafo, rotuloDoParagrafo, destaqueDaFigura, destaqueDaForma } from '../banco/paragrafos'
import type { CampoDoCatalogo, ItemDaFonte, LugarDoAchado, ObjetoResumo, ParagrafoQueCita, ReferenciaBibliografica, SecaoQueCita, SitioDoItem } from '../banco/tipos'
import { Icon } from '../ui/Icon'
import { useCarregar } from '../ui/useCarregar'
import { Pedaco, TextoEmItalico } from '../texto/Italico'
import { acharLinks } from './links'
import { montarTrechos } from './trechos'
import '../imagens-usuario/MarcaSkc.css'
import './Figura.css'

/**
 * A página da figura (Etapa 4, Tarefa 24; tela 1 aprovada, decisão 91): as peças do item sem os campos do catálogo, a figura
 * de um livro em parágrafos (`ItemDaFonte.tipo === 'figura'`, o GGG).
 */

/** Os itens de figura do objeto, na ordem das fontes. */
export const figurasDe = (itens: readonly ItemDaFonte[]): ItemDaFonte[] => itens.filter((i) => i.tipo === 'figura')

/**
 * A Abbildung do livro em capítulos aberta sozinha (Tarefa 25b da Nunn; decisão 106): o item `intro_figure` sem objeto (o número é o
 * id dele). Ela não é peça: a página mostra o rótulo impresso («Nunn Abb. 5») e nenhuma parte de objeto. null em qualquer outro caso
 * (as figuras de introdução do IPIAO são peças).
 */
export function abbildungDe(d: { numero: string; itens: readonly ItemDaFonte[] }): ItemDaFonte | null {
  const [i] = d.itens
  return d.itens.length === 1 && i!.tipo === 'intro_figure' && i!.emCapitulos === true && d.numero === i!.id ? i! : null
}

/** O número da figura no livro, sem a sigla: «1a», «2». */
export const numeroDaFigura = (f: Pick<ItemDaFonte, 'referencia'>): string => `${f.referencia.numero ?? ''}${f.referencia.sufixo ?? ''}`

/** O campo do crédito (o Quellennachweis, categoria 7) de uma figura; null sem crédito. */
export const campoDoCredito = (catalogo: readonly CampoDoCatalogo[], f: Pick<ItemDaFonte, 'id'>): CampoDoCatalogo | null =>
  catalogo.find((c) => c.itemId === f.id && c.categoria === 7) ?? null

/** «1a-b », «1a–c », «3a, c », «2 »: o número da figura e as letras do Quellennachweis, no começo do crédito. */
const PREFIXO = /^(\d+)([a-z](?:\s*(?:[-–]|,|und)\s*[a-z])*)?\s+(?=\S)/

/** As letras de «a-c», «a, c», «a und b». */
function letrasDe(grupo: string): Set<string> {
  const letras = new Set<string>()
  for (const parte of grupo.split(/\s*(?:,|und)\s*/)) {
    const [de, ate = de] = parte.split(/\s*[-–]\s*/)
    if (!de || !ate) continue
    for (let c = de.charCodeAt(0); c <= ate.charCodeAt(0); c++) letras.add(String.fromCharCode(c))
  }
  return letras
}

/**
 * O crédito sem o prefixo da figura («1a-b Autor 1999: …» → «Autor 1999: …»), como no desenho aprovado: só quando o
 * prefixo começa pelo número da própria figura e, se traz letras, a letra dela está entre elas. Senão, como está.
 */
export function semPrefixoDaFigura(texto: string, ref: Pick<ItemDaFonte['referencia'], 'numero' | 'sufixo'>): string {
  const m = PREFIXO.exec(texto)
  if (!m || Number(m[1]) !== ref.numero) return texto
  if (m[2] && ref.sufixo && !letrasDe(m[2]).has(ref.sufixo)) return texto
  return texto.slice(m[0].length)
}

/**
 * O crédito da figura (o Quellennachweis), em português quando há, senão como impresso, sem o prefixo da figura
 * (`semPrefixoDaFigura`; `comPrefixo`: inteiro, como na voz da peça juntada), com cada citação resolvida da figura ligada
 * à obra, como no texto das leituras (`acharLinks`).
 */
export function CreditoDaFigura({
  campo,
  item,
  bibliografia,
  comPrefixo = false,
}: {
  campo: CampoDoCatalogo
  item: ItemDaFonte
  bibliografia: readonly ReferenciaBibliografica[]
  comPrefixo?: boolean
}) {
  const pt = campo.texto !== null
  const impresso = campo.texto ?? abreviarReferencia(campo.literal)
  const texto = comPrefixo ? impresso : semPrefixoDaFigura(impresso, item.referencia)
  const links = acharLinks(texto, [], { fonte: item.origem, itemId: item.id, bibliografia, remissoes: [] })
  return (
    <span className="figura-credito" lang={pt ? 'pt-BR' : undefined}>
      {montarTrechos(texto, { links }).map((p, i) =>
        p.tipo === 'link' ? (
          <Link key={i} className="item-ficha-link" to={p.destino} aria-label={p.rotulo}>
            {p.texto}
          </Link>
        ) : (
          <Fragment key={i}>{p.tipo === 'ancora' ? p.partes.map((x) => x.texto).join('') : p.texto}</Fragment>
        ),
      )}
    </span>
  )
}

/**
 * O título de «Discutida em N §§» ou «N seções». `fechada` (no celular, quando a peça tem outras leituras; 22/12/2026): um botão
 * que abre a lista aqui mesmo.
 */
export function Discutida({ titulo, fechada, classe = 'discutida', children }: { titulo: string; fechada: boolean; classe?: string; children: ReactNode }) {
  const id = useId()
  const [aberta, setAberta] = useState(false)
  if (!fechada)
    return (
      <>
        <p className="discutida-titulo" id={id}>
          {titulo}
        </p>
        <ul className={classe} aria-labelledby={id}>
          {children}
        </ul>
      </>
    )
  return (
    <>
      <button type="button" className="discutida-abrir" id={id} aria-expanded={aberta} aria-controls={aberta ? `${id}-lista` : undefined} onClick={() => setAberta((a) => !a)}>
        {titulo}
        <Icon name={aberta ? 'recolher' : 'expandir'} size={16} />
      </button>
      {aberta && (
        <ul className={classe} id={`${id}-lista`} aria-labelledby={id}>
          {children}
        </ul>
      )}
    </>
  )
}

const quantosParagrafos = (n: number) => `${n} ${n === 1 ? '§' : '§§'}`

/** Uma frase com um trecho destacado e, em português, as palavras estrangeiras em itálico. */
export function FraseComDestaque({ frase, destaque: d, portugues }: { frase: string; destaque: { inicio: number; fim: number } | null; portugues: boolean }) {
  return (
    <TextoEmItalico texto={portugues ? frase : null}>
      {d ? (
        <>
          <Pedaco texto={frase.slice(0, d.inicio)} b={0} />
          <span className="discutida-fig">
            <Pedaco texto={frase.slice(d.inicio, d.fim)} b={d.inicio} />
          </span>
          <Pedaco texto={frase.slice(d.fim)} b={d.fim} />
        </>
      ) : (
        <Pedaco texto={frase} b={0} />
      )}
    </TextoEmItalico>
  )
}

/** A frase com a referência à figura destacada («(fig. 3b)», tela 1; `destaqueDaFigura`), ou inteira se não a acha. */
function FraseComAFigura({ frase, figura, portugues }: { frase: string; figura: Pick<ItemDaFonte['referencia'], 'numero' | 'sufixo'> | null; portugues: boolean }) {
  return <FraseComDestaque frase={frase} destaque={figura?.numero ? destaqueDaFigura(frase, figura.numero, figura.sufixo ?? '') : null} portugues={portugues} />
}

/**
 * «Discutida em N §§» (decisão 91, a3): cada § que cita a figura, com a frase que a cita (no português, ou no original
 * quando a tradução não deixou achar a frase) e a referência à figura destacada, o caminho do § em português (sem o livro,
 * que é o da figura) e o link à página do §, que leva a origem (decisão 85) quando a tela a dá (`OrigemDosLinks`).
 */
export function DiscutidaEm({
  citacoes,
  figura = null,
  caminhoDoNoLivro = null,
  fechada = false,
}: {
  citacoes: readonly ParagrafoQueCita[]
  figura?: Pick<ItemDaFonte['referencia'], 'numero' | 'sufixo'> | null
  /** O caminho que «No livro» já mostra («III. … › 1. …»): o § que está nele não o repete (O-3, 04/12/2026). */
  caminhoDoNoLivro?: string | null
  fechada?: boolean
}) {
  const mesmo = (c: ParagrafoQueCita) => caminhoDoNoLivro !== null && normalizarCaminho(c.caminho.slice(1).join(' › ')) === normalizarCaminho(caminhoDoNoLivro)
  if (citacoes.length === 0) return <p className="discutida-vazia">Nenhum § cita esta figura.</p>
  return (
    <Discutida titulo={`Discutida em ${quantosParagrafos(citacoes.length)}`} fechada={fechada}>
        {citacoes.map((c) => (
          <li key={`${c.sigla}|${c.numero}`}>
            <LinkComOrigem to={caminhoDoParagrafo(c.sigla, c.numero)}>
              <span className="discutida-paragrafo">{rotuloDoParagrafo(c.numero)}</span>
              <span className="discutida-texto">
                <span className="discutida-frase" lang={c.lingua === 'pt' ? 'pt-BR' : linguaDaObra(c.sigla)}>
                  <FraseComAFigura frase={c.frase} figura={figura} portugues={c.lingua === 'pt'} />
                </span>
                {c.caminho.length > 1 && !mesmo(c) && <span className="discutida-onde">{c.caminho.slice(1).join(' › ')}</span>}
              </span>
            </LinkComOrigem>
          </li>
        ))}
    </Discutida>
  )
}

const normalizarCaminho = (s: string) => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt')

const quantasSecoes = (n: number) => `${n} ${n === 1 ? 'seção' : 'seções'}`

/** A frase com a menção da peça destacada («(Tf. 9,1–2)»; `destaqueDaForma`), ou inteira se não a acha. */
function FraseComAPeca({ frase, formas, portugues }: { frase: string; formas: readonly string[]; portugues: boolean }) {
  return <FraseComDestaque frase={frase} destaque={destaqueDaForma(frase, formas)} portugues={portugues} />
}

/**
 * «Discutida em N seções» do livro em capítulos (tela 3 da Nunn; decisão 110, q3 A): cada seção (ou sítio do Anhang) que cita a
 * figura, com o lugar («Kap. 2 · B. III. 2», «Anhang · Tell X») numa linha própria acima da frase, a frase com a menção
 * destacada, o caminho em português embaixo e o link à leitura rolada até o trecho (com a origem, decisão 85).
 */
export function DiscutidaEmSecoes({
  citacoes,
  formas,
  oQue = 'esta figura',
  fechada = false,
}: {
  citacoes: readonly SecaoQueCita[]
  formas: readonly string[]
  /** «esta figura» ou «esta peça» (a peça do catálogo, 29/11/2026). */
  oQue?: string
  fechada?: boolean
}) {
  if (citacoes.length === 0) return <p className="discutida-vazia">Nenhuma seção cita {oQue}.</p>
  return (
    <Discutida titulo={`Discutida em ${quantasSecoes(citacoes.length)}`} fechada={fechada} classe="discutida discutida-secoes">
        {citacoes.map((c) => (
          <li key={`${c.sigla}|${c.localizador}`}>
            <LinkComOrigem to={c.rota}>
              <span className="discutida-paragrafo">{c.titulo}</span>
              <span className="discutida-texto">
                <span className="discutida-frase" lang={c.lingua === 'pt' ? 'pt-BR' : linguaDaObra(c.sigla)}>
                  <FraseComAPeca frase={c.frase} formas={formas} portugues={c.lingua === 'pt'} />
                </span>
                {c.trilha.length > 0 && <span className="discutida-onde">{c.trilha.join(' › ')}</span>}
              </span>
            </LinkComOrigem>
          </li>
        ))}
    </Discutida>
  )
}

/**
 * A voz da figura entre as leituras (tela 1; decisão 91, a2): a sigla e o número do livro à esquerda, como nas leituras, e
 * «Discutida em» à direita. `credito`: na peça juntada (o objeto que também está noutro livro), o crédito da figura vem aqui,
 * porque a ficha é a do outro livro.
 */
export function VozDaFigura({ item, credito = null, caminhoDoNoLivro = null, fechada = false }: { item: ItemDaFonte; credito?: ReactNode; caminhoDoNoLivro?: string | null; fechada?: boolean }) {
  if (item.emCapitulos) return <VozDaFiguraDoCapitulo item={item} credito={credito} fechada={fechada} />
  return <VozDaFiguraDosParagrafos item={item} credito={credito} caminhoDoNoLivro={caminhoDoNoLivro} fechada={fechada} />
}

/** O número da peça sem o nome do livro, que já está em cima: «Nunn Gl. 12» → «Gl. 12», «Figueras 2013, fig. 618» → «fig. 618»; null quando a referência não começa por ele. */
const semOLivro = (origem: string, livro: string): string | null => (origem.startsWith(livro) ? (/^,? (.+)$/.exec(origem.slice(livro.length))?.[1] ?? null) : null)

/** A figura do livro em capítulos (tela 3 da Nunn): «Nunn» e «Tf. 9,1» à esquerda, «Discutida em N seções» à direita. */
function VozDaFiguraDoCapitulo({ item, credito, fechada }: { item: ItemDaFonte; credito: ReactNode; fechada: boolean }) {
  const carga = useCarregar(() => secoesQueCitam(item.id), item.id)
  const livro = rotuloDoLivro(item.publicacao)
  const numero = semOLivro(item.origem, livro) ?? numeroDaFigura(item)
  return (
    <OrigemDosLinks rotulo={rotuloDaOrigem(item)}>
      <div className="leitura figura-voz" role="group" aria-label={item.origem}>
        <div className="leitura-fonte" data-testid="leitura-fonte">
          <span className="leitura-sigla">{livro}</span>
          <span className="leitura-numero">{numero}</span>
        </div>
        <div className="leitura-corpo" aria-busy={carga.fase === 'carregando' || undefined}>
          {carga.fase === 'ok' && <DiscutidaEmSecoes citacoes={carga.dados} formas={item.apelidos} fechada={fechada} />}
          {carga.fase === 'erro' && <p className="discutida-vazia">Não foi possível ler as seções que citam esta figura.</p>}
          {credito && <p className="figura-voz-credito">Crédito: {credito}</p>}
        </div>
      </div>
    </OrigemDosLinks>
  )
}

/**
 * A peça do catálogo do livro em capítulos (a Glíptica da Nunn; pedido do usuário, 29/11/2026): o catálogo só dá achado, tipo,
 * medidas e bibliografia, e a Nunn discute a peça no texto dos capítulos. A voz é a da figura: «Nunn» e «Gl. 12» à esquerda,
 * «Discutida em N seções» à direita, com a frase de cada seção e o link a ela. Nas peças com descrição no catálogo, vem
 * depois da descrição.
 */
export function VozDaPecaDoCapitulo({ item, fechada = false, junto = false, temLeitura = false }: { item: ItemDaFonte; fechada?: boolean; /** O livro já lê a peça, em cima: sem outra seção que a cite, nada (em vez da frase). */ temLeitura?: boolean; /** Dentro da leitura do mesmo livro (no celular, 22/12/2026): só a linha «Discutida em», sem repetir a sigla. */ junto?: boolean }) {
  const carga = useCarregar(() => secoesQueCitam(item.id), item.id)
  const livro = rotuloDoLivro(item.publicacao)
  const numero = semOLivro(item.origem, livro) ?? item.origem
  // o texto cita a peça pela prancha («Tf. 43,12») ou pelo número do catálogo («Nr. 12»), como `secoesQueCitam` acha a frase
  const formas = [...item.apelidos, ...(item.referencia.numero ? [`Nr. ${item.referencia.numero}${item.referencia.sufixo ?? ''}`] : [])]
  if (junto)
    return carga.fase === 'ok' && carga.dados.length > 0 ? (
      <OrigemDosLinks rotulo={item.origem}>
        <div className="discutida-junto" role="group" aria-label={`${item.origem}: discutida no texto`}>
          <DiscutidaEmSecoes citacoes={carga.dados} formas={formas} oQue="esta peça" fechada={fechada} />
        </div>
      </OrigemDosLinks>
    ) : null
  if (temLeitura && carga.fase === 'ok' && carga.dados.length === 0) return null
  return (
    <OrigemDosLinks rotulo={item.origem}>
      <div className="leitura figura-voz" role="group" aria-label={`${item.origem}: discutida no texto`}>
        <div className="leitura-fonte" data-testid="leitura-fonte">
          <span className="leitura-sigla">{livro}</span>
          <span className="leitura-numero">{numero}</span>
        </div>
        <div className="leitura-corpo" aria-busy={carga.fase === 'carregando' || undefined}>
          {carga.fase === 'ok' && <DiscutidaEmSecoes citacoes={carga.dados} formas={formas} oQue="esta peça" fechada={fechada} />}
          {carga.fase === 'erro' && <p className="discutida-vazia">Não foi possível ler as seções que citam esta peça.</p>}
        </div>
      </div>
    </OrigemDosLinks>
  )
}

/** As peças do catálogo de um livro em capítulos (a voz «Discutida em»; 29/11/2026). */
export const pecasDoCapituloDe = (itens: readonly ItemDaFonte[]): ItemDaFonte[] => itens.filter((i) => i.tipo === 'catalog' && i.emCapitulos === true)

/** A figura do livro em parágrafos (o GGG): «Discutida em N §§». */
function VozDaFiguraDosParagrafos({ item, credito, caminhoDoNoLivro, fechada }: { item: ItemDaFonte; credito: ReactNode; caminhoDoNoLivro: string | null; fechada: boolean }) {
  const carga = useCarregar(() => paragrafosQueCitam(item.id), item.id)
  return (
    <OrigemDosLinks rotulo={rotuloDaOrigem(item)}>
      <div className="leitura figura-voz" role="group" aria-label={item.origem}>
        <div className="leitura-fonte" data-testid="leitura-fonte">
          <span className="leitura-sigla">{item.referencia.obra || item.publicacao}</span>
          <span className="leitura-numero">{numeroDaFigura(item)}</span>
        </div>
        <div className="leitura-corpo" aria-busy={carga.fase === 'carregando' || undefined}>
          {carga.fase === 'ok' && <DiscutidaEm citacoes={carga.dados} figura={item.referencia} caminhoDoNoLivro={caminhoDoNoLivro} fechada={fechada} />}
          {carga.fase === 'erro' && <p className="discutida-vazia">Não foi possível ler os §§ que citam esta figura.</p>}
          {credito && <p className="figura-voz-credito">Crédito: {credito}</p>}
        </div>
      </div>
    </OrigemDosLinks>
  )
}

/** A origem que os links da figura ao § levam (decisão 85): «‹ Figura TESTEG: 1a» na página do §. */
export const rotuloDaOrigem = (f: Pick<ItemDaFonte, 'origem'>): string => `Figura ${f.origem}`

/** A sigla do livro do sítio («TESTEG-9» → «TESTEG»): o id do sítio de um livro é `<SIGLA>-<n>`. */
const siglaDoSitio = (id: string) => id.slice(0, id.lastIndexOf('-'))

/** A linha que explica a marca «do texto» onde ela aparece em cartões (a página do sítio; Tarefa 26, tela 7). */
export const EXPLICACAO_DO_TEXTO = '«do texto»: o lugar vem da frase do § que cita a figura (ou do crédito dela), não de um campo do catálogo.'

/**
 * A mesma linha para o achado «do texto» do livro em capítulos (Tarefa 25a da Nunn): o lugar é o nome que o livro imprime na
 * entrada do catálogo (a linha do achado) ou na seção; a linha do livro em parágrafos diria «não de um campo do catálogo».
 */
export const EXPLICACAO_DO_TEXTO_NO_CAPITULO = '«do texto»: o lugar vem do nome que o livro imprime na entrada do catálogo ou na seção que trata da peça.'

/**
 * A linha do achado do livro em capítulos tirado só do crédito (Tarefa 25b da Nunn): o livro não tem §§, e a linha do livro em
 * parágrafos («a frase do § que cita a figura») não serve; ela fala do texto do capítulo.
 */
export const EXPLICACAO_DO_CREDITO_NO_CAPITULO = '«do texto · pelo crédito»: o lugar vem do crédito da figura; o texto do capítulo não diz o lugar.'

/** A marca do achado do livro em capítulos tirado só do crédito, na ficha (Tarefa 25b; a do livro em parágrafos fala de um §). */
export const CREDITO_NO_CAPITULO = 'pelo crédito; o texto do capítulo não diz o lugar'

/**
 * A explicação da marca para estes achados: a do livro em parágrafos, a do livro em capítulos (o lugar da entrada ou da seção) e a
 * do livro em capítulos tirado só do crédito, as que houver, nessa ordem; null sem achado do texto.
 */
export function explicacaoDoTexto(achados: readonly (ObjetoResumo['achadoDoTexto'] | undefined)[]): string | null {
  const linhas = [
    achados.some((a) => a && !a.noCapitulo && !a.emCapitulos) ? EXPLICACAO_DO_TEXTO : null,
    achados.some((a) => a?.noCapitulo) ? EXPLICACAO_DO_TEXTO_NO_CAPITULO : null,
    achados.some((a) => a?.emCapitulos && !a.noCapitulo) ? EXPLICACAO_DO_CREDITO_NO_CAPITULO : null,
  ].filter((l): l is string => l !== null)
  return linhas.length > 0 ? linhas.join(' ') : null
}

/** «em Kap. 4 · Typ 1a» (a seção) ou «na entrada Nunn Gl. 1» (a linha do achado da entrada), com o link ao passo da leitura. */
function OndeNoCapitulo({ lugar }: { lugar: LugarDoAchado }) {
  return (
    <>
      {lugar.tipo === 'secao' ? 'em ' : 'na entrada '}
      <LinkComOrigem className="item-ficha-link" to={lugar.rota}>
        {lugar.titulo}
      </LinkComOrigem>
    </>
  )
}

/**
 * A marca do achado «do texto» sob o cartão de um objeto (a página do sítio; Tarefa 26, tela 7): «do texto · pelo § 3», com o
 * link ao §, ou «do texto · pelo crédito», sem link (o achado tirado só do crédito).
 */
export function MarcaDoTextoNoCartao({ achado }: { achado: NonNullable<ObjetoResumo['achadoDoTexto']> }) {
  return (
    <small className="cartao-do-texto" data-testid="marca-do-texto">
      <span className="marca-skc">do texto</span>{' '}
      <span className="cartao-do-texto-onde">
        {achado.noCapitulo ? (
          <OndeNoCapitulo lugar={achado.noCapitulo} />
        ) : achado.paragrafo === null ? (
          'pelo crédito'
        ) : (
          <>
            pelo{' '}
            <LinkComOrigem className="item-ficha-link" to={caminhoDoParagrafo(achado.sigla, achado.paragrafo)}>
              § {achado.paragrafo}
            </LinkComOrigem>
          </>
        )}
      </span>
    </small>
  )
}

/**
 * A marca do achado «do texto» na ficha (decisão 90.1): a etiqueta contornada que o app já tem (a da marca SKC) e de onde o
 * lugar veio: «pela fig. 3b no § 29», com o link ao §, ou, quando o achado foi tirado só do crédito, «pelo crédito; nenhum §
 * diz o lugar» (no livro em capítulos, «pelo crédito; o texto do capítulo não diz o lugar»), sem link. No achado comum, nada.
 */
export function MarcaDoTexto({ sitio, figura }: { sitio: Pick<SitioDoItem, 'id' | 'doTexto' | 'paragrafo' | 'noCapitulo' | 'emCapitulos'>; figura: ItemDaFonte | null }) {
  if (!sitio.doTexto) return null
  const n = sitio.paragrafo
  return (
    <OrigemDosLinks rotulo={figura ? rotuloDaOrigem(figura) : null}>
      <small className="item-ficha-do-texto" data-testid="marca-do-texto">
        <span className="marca-skc">do texto</span>{' '}
        {sitio.noCapitulo ? (
          <OndeNoCapitulo lugar={sitio.noCapitulo} />
        ) : n === null ? (
          // o livro em capítulos não tem §§ (Tarefa 25b): a frase fala do texto do capítulo
          sitio.emCapitulos ? CREDITO_NO_CAPITULO : 'pelo crédito; nenhum § diz o lugar'
        ) : (
          <>
            {figura ? `pela fig. ${numeroDaFigura(figura)} no ` : 'pelo '}
            <LinkComOrigem className="item-ficha-link" to={caminhoDoParagrafo(siglaDoSitio(sitio.id), n)}>
              § {n}
            </LinkComOrigem>
          </>
        )}
      </small>
    </OrigemDosLinks>
  )
}
