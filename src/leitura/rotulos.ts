/**
 * As etiquetas do tipo do passo da leitura de uma obra de catálogo (plano «O IPIAO lido no formato do §»): junto do título e
 * no pé da página de leitura (Tarefa 4) e na linha da página de introdução achada pela busca (Tarefa 5, desenho 3).
 */
import { abreviarReferencia } from './abreviaturas'
import type { TipoDeTexto } from './ordem'

export const ROTULO_DO_TIPO: Record<TipoDeTexto | 'entrada' | 'nota', string> = {
  'introducao-geral': 'Introdução geral',
  panorama: 'Panorama do período',
  grupo: 'Introdução do grupo',
  subcolecao: 'Introdução da subcoleção',
  capitulo: 'Capítulo',
  secao: 'Seção',
  apendice: 'Apêndice',
  entrada: 'Entrada do catálogo',
  nota: 'Nota',
}

/** O nome de cada campo do catálogo, pela categoria dele. */
export const ROTULO_DO_CAMPO: Record<number, string> = {
  0: 'Aparato',
  3: 'Sítio e achado',
  4: 'Datação',
  5: 'Descrição',
  6: 'Medidas',
  7: 'Acervo e publicação',
  8: 'Paralelos',
  9: 'Peso',
  10: 'Estado de conservação',
  11: 'Material',
  12: 'Exemplares',
}

/**
 * O nome do livro onde uma pessoa o lê (Tarefa 23 da Nunn): os títulos, a trilha e as linhas da fonte da leitura. A Nunn é
 * «Nunn», como nas telas aprovadas, não a sigla `NUNN`; o MAQ II (Muller 2016) é «MAQ II», com espaço (pedido do usuário,
 * 17/12/2026), não a sigla `MAQII`; os outros livros são a sigla (no pacote sintético, o `TESTEN` faz as
 * vezes da Nunn e fica `TESTEN`). Os livros só de Othmar Keel são «Keel» (pedido do usuário, 24/12/2026), cada um um volume, pelo ano.
 * Os amuletos de Herrmann são «ÄAPI» (Ägyptische Amulette aus Palästina/Israel), Meshorer e Qedar «SC» (Samarian Coinage) e o volume de
 * Frevel, Pyschny e Cornelius «RRY» (A “Religious Revolution” in Yehûd?): pedidos dele de 27/12/2026. Erlich é «AHP» (The Art of Hellenistic
 * Palestine) e o Keel de 1972, «AOBP» (28/12/2026). A bibliografia mantém a citação completa.
 */
const NOME_DO_LIVRO: Record<string, string> = {
  NUNN: 'Nunn',
  KEEL: 'Keel',
  MAQII: 'MAQ II',
  KLEIN: 'SKC',
  UEHLINGER: 'Uehlinger',
  LEITH: 'Leith',
  WYSSMANN: 'Wyssmann',
  FREVEL: 'RRY',
  ERLICH: 'AHP',
  MESHORER: 'SC',
  HERRMANN: 'ÄAPI',
  FIGUERAS: 'Figueras',
  BECK: 'Beck',
  BENSHLOMO: 'Ben-Shlomo',
  PRESS: 'Ashkelon 4',
  PAZ: 'Paz',
  NEGBI: 'Negbi',
  MOOREY: 'Moorey',
  BRIFFA: 'Briffa',
  DARBY: 'Darby',
  KLETTER: 'Kletter',
  HULSTER: 'de Hulster',
  KEELII: 'Keel 2007',
}

/**
 * As obras de que o app traz só uma parte (pedido do usuário, 31/12/2026, 10:44 e 10:51): as páginas lidas, que as Coleções mostram com a
 * palavra «excerto», para que ninguém tome a parte pelo livro.
 */
const EXCERTO: Readonly<Record<string, string>> = {
  BRIFFA: 'pp. 25–27 e 310–401',
  DARBY: 'pp. 1–33, 303–366 e 398–407',
  KLETTER: 'pp. 4–9, 29–36, 73–81 e as peças desenhadas',
  HULSTER: 'pp. 1–17, 139–141, 165–195 e 207–220',
}
export const excertoDoLivro = (sigla: string): string | null => EXCERTO[sigla] ?? null

/** As publicações do próprio usuário no pacote (cada uma é um capítulo): aparecem como «SKC» (pedido dele, 23/12/2026), na aba SKC. */
export const PUBLICACOES_SKC = 'KLEIN'

/**
 * Os livros de um autor (ou de um volume organizado), em que cada obra é um volume, pelo ano: Keel (24/12/2026) e as obras dos períodos
 * persa e helenístico (26/12/2026).
 */
export const LIVROS_DE_AUTOR: readonly string[] = ['KEEL', 'UEHLINGER', 'LEITH', 'WYSSMANN', 'FREVEL', 'ERLICH', 'MESHORER', 'HERRMANN', 'FIGUERAS', 'BECK', 'KEELII', 'BENSHLOMO', 'PRESS', 'PAZ', 'NEGBI', 'MOOREY', 'BRIFFA', 'DARBY', 'KLETTER', 'HULSTER']

/** Os livros em que cada seção é um verbete com nome, e não um número (28/12/2026: Figueras 2013): a leitura chama-a pelo nome. */
export const LIVROS_PELOS_NOMES: readonly string[] = ['FIGUERAS']

/**
 * A peça de outro livro que o texto lê, citada pela publicação em que saiu (30/12/2026): o rótulo diz as páginas e a citação («Leith 1997, p. 211, 215
 * (Crowfoot 15.42)»); ao lado de um trecho, só a página dele («Leith 1997, p. 215»).
 */
export const fonteDoTrecho = (itemId: string, origem: string, pagina: number | null): string =>
  pagina !== null && /-Q\d+$/.test(itemId) ? origem.replace(/, p\. \d[\d, ]* \(.*\)$/, `, p. ${pagina}`) : origem

/**
 * O lugar de um trecho de um livro que não tem a peça, só a cita («Beck 2002, p. 55», «IPIAO III, p. 18»): o volume vem do id do trecho («PA-BECK-2002-…», «PA-YAV-I-…»), senão do que se passa.
 */
export function lugarNoOutroLivro(trecho: string, pagina: number | null, volume: string | null = null): string {
  const sigla = trecho.split('-')[1]!
  const doId = /^PA-[A-Z]+-((?:19|20)\d\d[a-z]?|I{1,3}|IV)(?=[-.])/.exec(trecho)?.[1] ?? volume
  const nota = /-nota-(\d+[a-z]?)$/.exec(trecho)?.[1]
  return `${livroComVolume(sigla, doId)}${pagina === null ? '' : `, p. ${pagina}`}${nota ? `, n. ${nota}` : ''}`
}

/** Num livro por autor, cada volume é uma obra separada («Leith 1997», «Leith 2000»): as setas da leitura não passam de uma para a outra. */
export const outraObraDoAutor = (sigla: string, de: string, para: string): boolean => de !== para && LIVROS_DE_AUTOR.includes(sigla)

/** Os livros em que a linha «Tipo» da ficha traz, depois do tipo, o que o autor diz do objeto («Escaraboide, vidro azulado. Sem linha de borda; …»; 26/12/2026). */
export const comObjetoNoTipo = (sigla: unknown): boolean => typeof sigla === 'string' && sigla !== 'KEEL' && LIVROS_DE_AUTOR.includes(sigla)

/**
 * Os livros em que as figuras citadas vêm todas marcadas do pacote (`citacao_de_peca`): no Keel, o número em itálico, sem «Abb.», nas
 * três línguas; em Uehlinger, o número em negrito. O texto deles não é lido à procura de «fig. 4».
 */
export const FIGURAS_MARCADAS: ReadonlySet<string> = new Set(LIVROS_DE_AUTOR)

export const rotuloDoLivro = (sigla: string): string => NOME_DO_LIVRO[sigla] ?? sigla

/** A marca de um livro na ficha: a sigla; nas publicações do usuário, «SKC», e não «KLEIN»; nos livros de um autor, o nome dele. */
export const marcaDoLivro = (sigla: string): string => (sigla === PUBLICACOES_SKC || LIVROS_DE_AUTOR.includes(sigla) ? rotuloDoLivro(sigla) : sigla)

/** O número de um sítio ou de uma figura como se lê na tela, com o nome do livro: «SKC-91», e não «KLEIN-91» (24/12/2026). */
export const numeroNaTela = (id: string): string => id.replace(/^[A-Z]+(?=-)/, rotuloDoLivro)

/**
 * O livro de que uma publicação do pacote é um volume (pedido do usuário, 23/12/2026, 22:03): o MAQ II (Muller 2016) tem banco
 * próprio, mas nas Coleções é o segundo volume da MAQ; e os livros de Keel que entraram depois do de 1972 (o banco `KEELII`) ficam no quadro
 * «Keel», pelo ano (29/12/2026). As outras são o seu próprio livro.
 */
const VOLUME_DE: Record<string, { livro: string; volume: string }> = { MAQ: { livro: 'MAQ', volume: 'I' }, MAQII: { livro: 'MAQ', volume: 'II' }, KEELII: { livro: 'KEEL', volume: '2007' } }
export const livroDaPublicacao = (sigla: string): string => VOLUME_DE[sigla]?.livro ?? sigla
/**
 * O volume que é um ano nos dados e outra coisa na tela (27/12/2026): os amuletos de Herrmann, pelo número do volume («ÄAPI I», e não «ÄAPI
 * 1994»; o artigo de 2007 não é um volume e fica pelo ano); os livros de uma obra só, sem nada («SC», «RRY»).
 */
const VOLUME_NA_TELA: Record<string, Record<string, string>> = { HERRMANN: { 1994: 'I', 2002: 'II', 2006: 'III', 2016: 'IV' }, MESHORER: { 1999: '' }, FREVEL: { 2014: '' }, ERLICH: { 2009: '' }, KEELII: { 2007: '' }, PRESS: { 2012: '' } }
const volumeNaTela = (sigla: string, volume: string): string => VOLUME_NA_TELA[sigla]?.[volume] ?? volume
/**
 * As obras de um autor que têm abreviatura própria (28/12/2026): *Die Welt der altorientalischen Bildsymbolik*, de Keel, é «AOBP» (nas Coleções fica
 * no cartão «Keel», ao lado das outras dele, pelo ano).
 */
const SIGLA_DA_OBRA: Record<string, Record<string, string>> = { KEEL: { 1972: 'AOBP' } }
const siglaDaObra = (sigla: string, volume: string | null | undefined): string | null => SIGLA_DA_OBRA[sigla]?.[volume ?? ''] ?? null
/** A marca, numa peça, dos livros cuja obra tem abreviatura própria («KEEL» → «AOBP»): pela referência da peça («AOBP, fig. 9»). */
export const marcasDasObras = (itens: readonly { publicacao: string; origem: string }[]): ReadonlyMap<string, string> =>
  new Map(itens.flatMap((i) => Object.values(SIGLA_DA_OBRA[i.publicacao] ?? {}).filter((x) => i.origem.startsWith(x)).map((x) => [i.publicacao, x] as const)))
/** As peças de Uadi Daliyeh, como a literatura as cita: «WD 45», sem o livro (pedido do usuário, 28/12/2026). */
const pecaDeDaliyeh = (sigla: string, volume: string, resto: string) => sigla === 'LEITH' && volume === '1997' && resto.startsWith('WD ')

/** O volume (o ano, nos dados) do número romano que a pessoa escreve: «ÄAPI II» → «2002». */
export const volumeDoRomano = (sigla: string, romano: string): string | null => Object.entries(VOLUME_NA_TELA[sigla] ?? {}).find(([, v]) => v !== '' && v === romano)?.[0] ?? null

/** O número do volume no seletor da página da obra: «I», «II». */
export const volumeNoLivro = (sigla: string, volume: string): string => siglaDaObra(sigla, volume) ?? (volumeNaTela(sigla, volume) || (VOLUME_DE[sigla]?.volume ?? ''))

/** O livro com o volume, como se lê na tela: «IPIAO IV», «AOBP», «Leith 1997», «ÄAPI I», «SC». */
export const livroComVolume = (sigla: string, volume: string | null): string => siglaDaObra(sigla, volume) ?? `${rotuloDoLivro(sigla)} ${volumeNaTela(sigla, volume ?? '')}`.trim()

/**
 * A peça como o livro a chama, com o livro na frente: «Nunn Gl. 12», «AOBP, fig. 9», «ÄAPI I, nº 24», «RRY, cap. 9, fig. 28». A moeda leva só o
 * número, como na literatura («SC 40»), e a bula de Uadi Daliyeh nem o livro («WD 45»). O apelido traz às vezes o volume («1972, fig. 9», «I Fig. 1.1»), que não se diz duas vezes.
 */
export function pecaNoLivro(sigla: string, volume: string, doLivro: string): string {
  const apelido = abreviarReferencia(doLivro) // «Tf. 9,1» → «pr. 9,1» (decisão de 28/12/2026)
  const semVolume = volume && apelido.startsWith(`${volume}, `) ? apelido.slice(volume.length + 2) : null
  if (semVolume && pecaDeDaliyeh(sigla, volume, semVolume)) return semVolume
  if (semVolume && (VOLUME_NA_TELA[sigla]?.[volume] !== undefined || siglaDaObra(sigla, volume))) {
    const resto = semVolume
    return sigla === 'MESHORER' && /^(?:nº \d|IC\d)/.test(resto) ? `${livroComVolume(sigla, volume)} ${resto.replace(/^nº /, '')}` : `${livroComVolume(sigla, volume)}, ${resto}`
  }
  const comEle = volume !== '' && (apelido.startsWith(`${volume} `) || apelido.startsWith(`${volume}, `))
  return `${comEle ? rotuloDoLivro(sigla) : livroComVolume(sigla, volume)} ${apelido}`
}

/** A referência «AOBP, fig. 9» ou «WD 45», em que o livro não vem pelo nome dele: a marca e o resto; null nas outras. */
export function partesDaObra(fonte: string, sigla: string): { sigla: string; resto: string } | null {
  if (pecaDeDaliyeh(sigla, '1997', fonte)) return { sigla: livroComVolume(sigla, '1997'), resto: fonte }
  const obra = Object.values(SIGLA_DA_OBRA[sigla] ?? {}).find((x) => fonte === x || fonte.startsWith(`${x},`))
  return obra ? { sigla: obra, resto: fonte.slice(obra.length + 2) } : null
}

/** As siglas que não são a do pacote, como a pessoa as escreve na busca: «SC 40» (e «MQ 40», como em Wyssmann), «ÄAPI 24», «RRY», «AOBP 9», «WD 45». */
const ESCRITAS: Record<string, string> = { SC: 'MESHORER', MQ: 'MESHORER', ÄAPI: 'HERRMANN', AAPI: 'HERRMANN', AEAPI: 'HERRMANN', RRY: 'FREVEL', AHP: 'ERLICH', AOBP: 'KEEL', AOBPS: 'KEEL', WD: 'LEITH' }
export const siglaEscrita = (sigla: string): string => ESCRITAS[sigla.normalize('NFC').toUpperCase()] ?? sigla

/** O «nº», a «fig.» e a «p.» não se separam do número no fim da linha: «Uehlinger 1999, nº 2» quebra depois da vírgula (26/12/2026). */
export const semQuebraNoNumero = (rotulo: string): string => rotulo.replace(/\b(nº|figs?\.|Abb\.|Tf\.|pp?\.) (?=[A-Z]?\d)/g, '$1\u00a0')

/** O título embaixo do número do passo não o repete: «WD 7» e, embaixo, «Jovem grego nu com clâmide», e não «WD 7. Jovem grego…» (26/12/2026). */
export function semORotulo(titulo: string, rotulo: string): string {
  const numero = `${rotulo.replace(/\u00a0/g, ' ')}. `
  return titulo.replace(/\u00a0/g, ' ').startsWith(numero) ? titulo.slice(numero.length) : titulo
}
