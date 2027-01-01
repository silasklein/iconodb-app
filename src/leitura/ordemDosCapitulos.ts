/**
 * A ordem de leitura do livro em capítulos (a Nunn; Tarefa 22 da Nunn): cada seção (os trechos corridos de um localizador,
 * «K2.B.III.2») é um passo de texto, com as notas do capítulo que ela chama e as legendas das Abb. dela; cada entrada de
 * catálogo (o selo G, a figura K com descrição) é um passo de entrada, como no IPIAO. Função pura: sem React e sem banco
 * (src/banco/leitura.ts lê as linhas do pacote e as passa aqui).
 *
 * A ordem vem dos grupos da autora, que o processamento grava na ordem de leitura (`iconodb.capitulos.grupos`): os capítulos
 * pela posição (`ordinal`), e em cada um os trechos dele fora de toda subcoleção (o texto antes da 1ª seção; o Anhang inteiro)
 * e depois as subcoleções pela posição (as seções e os blocos do catálogo), cada uma com as dela (o livro do usuário: capítulo,
 * seção, subseção; 24/12/2026). Em cada grupo:
 * 1. os trechos (`author_group_passage`, em ordem): o texto corrido abre o passo do seu localizador (ou entra no que já existe);
 *    a nota entra no passo aberto antes dela no mesmo grupo (o da seção que a chama); a nota antes de todo texto do grupo, no
 *    primeiro passo seguinte (nunca no da seção de outro grupo; revisão da Tarefa 22, m3);
 * 2. as entradas do grupo (`author_group_item`, em ordem), menos as já postas;
 * 3. os dois se intercalam pela página (as seções mantêm a ordem delas, as entradas a delas; na mesma página, a seção antes).
 * A peça que o próprio texto corrido lê, sem descrição de catálogo à parte (`lidaEm`: as publicações do usuário, a KATZ, parte do
 * YAV), não é passo: aparece entre as figuras da seção que a lê, na mesma página do texto, como no § do GGG (pedido do usuário de
 * 23/12/2026, 19:28). `lugaresDasLidas` diz onde.
 * Os trechos corridos e as notas fora de todo grupo vêm no fim, pela página. A legenda (`caption`) entra no passo da seção de
 * caminho igual ao dela; sem ele, no último passo de página ≤ a dela; sem esse, no primeiro.
 */
import type { PassoDaLeitura } from './ordem'

export interface TrechoDoCapitulo {
  id: string
  kind: 'running_text' | 'footnote' | 'caption'
  locator: string
  /** A página impressa. */
  pagina: number
  /** O caminho de títulos sem a sigla (`passage.heading_path`); [] sem ele. */
  caminho: string[]
  /** O § que o trecho abre, no livro que numera os parágrafos («§ 96 À frente…», Keel 2007); null ou ausente nos outros. */
  paragrafo?: number | null
}

export interface EntradaDoCapitulo {
  itemId: string
  numero: number
  sufixo: string
  serie: string
  /** A página impressa. */
  pagina: number
  /** O apelido de catálogo («Gl. 12», «AI/Nr. 907»), para o título do passo; null sem ele. */
  apelido: string | null
  /** Os trechos corridos que leem a peça (`passage_item 'describes'`), quando ela não tem descrição de catálogo à parte. */
  lidaEm?: readonly string[]
  /** O caminho de títulos da peça, sem a sigla (`item.heading_path`): entre os trechos que a leem, o da seção dela vem primeiro. */
  caminho?: readonly string[]
}

export interface GrupoDoCapitulo {
  id: string
  paiId: string | null
  ordinal: number
  /** Os trechos do grupo (`author_group_passage`), em ordem. */
  trechos: string[]
  /** Os itens do grupo (`author_group_item`), em ordem. */
  itens: string[]
  /**
   * O volume do grupo (`author_group.volume`): no livro em capítulos de vários volumes (o YAV, Yavneh I e II, 17/12/2026),
   * cada capítulo é de um volume, e os passos dele levam esse volume. Ausente ou '': o do livro.
   */
  volume?: string
  /** O título em português (`author_group.title_pt`), para o livro em que a seção se chama pelo nome (`pelosNomes`). */
  titulo?: string
}

export interface LivroParaOrdem {
  volume: string
  trechos: TrechoDoCapitulo[]
  /** As peças que são entradas (as de catálogo e as figuras com descrição de catálogo). */
  entradas: EntradaDoCapitulo[]
  grupos: GrupoDoCapitulo[]
  /** A língua do original (`publication.language`; src/banco/linguas.ts): a abreviatura de «capítulo». Ausente: o alemão. */
  lingua?: string
  /** O dicionário, em que cada seção é um verbete com nome (Figueras 2013: «Cesareia Marítima», «Nó de Hércules»): o título do passo é o nome dela. */
  pelosNomes?: boolean
}

const SEP = ' › '
/** O volume na frente do capítulo: «II-K4», «1972-K1». */
const RE_VOLUME = /^(?:[IVXLC]+|\d{4})-/
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/**
 * A abreviatura de «capítulo» (10/12/2026): «Kap.» na Nunn, como o livro imprime (decisão 110, q8); nos livros que não são
 * alemães (a MAQ em francês, a KATZ em inglês), «Cap.», em português (decisão do usuário, 10/12/2026, ~23:50).
 */
export const abreviaturaDoCapitulo = (lingua: string): string => (lingua === 'de' ? 'Kap.' : 'Cap.')

/**
 * O título do passo do livro em capítulos (decisão 110: q1 A, q8 «Kap.»): «Kap. 2 · B. III. 2» (o localizador `K2.B.III.2`),
 * «Kap. 2» (o texto do capítulo antes da 1ª seção), «Kap. 4 · Typ 16a», «Anhang · Tell X» (o sítio, último título do caminho),
 * «Einleitung · A» (o capítulo sem número: o 1º título do caminho). O título que o livro não numera tem no localizador um código
 * nosso («K5.x11.x5», quase toda a MAQ II), que não aparece: no lugar dele, a página («Cap. 5 · p. 183»; 23/12/2026).
 */
export function tituloDaSecao(localizador: string, caminho: readonly string[], lingua: string = 'de', pagina: number | null = null, paragrafos: readonly number[] = []): string {
  // as publicações do usuário (KLEIN): cada uma é um capítulo, com o ano e a letra («KC2026a.11.5.1» → «2026a · § 11.5.1»); o
  // resumo e os agradecimentos pelo nome («KC2026a.resumo» → «2026a · Resumo»); a seção que o artigo não numera («KC2020a.x3»), pela página
  const publicacao = /^KC(\d{4}[a-z]?)(?:\.(.+))?$/.exec(localizador)
  if (publicacao) {
    const [, ano, secao = ''] = publicacao
    // a peça que é uma seção do catálogo da tese de 2019 («KC2019.elJib.5» → «2019 · El-Jîb 5»)
    const peca = /^([A-Za-z]+)\.(\d.*)$/.exec(secao)
    const onde = /^\d/.test(secao) ? `§ ${secao}` : (NOME_DA_SECAO[secao] ?? (peca && NOME_DA_PECA[peca[1]!] ? `${NOME_DA_PECA[peca[1]!]} ${peca[2]}` : pagina ? `p. ${pagina}` : ''))
    return [ano, onde].filter(Boolean).join(' · ')
  }
  // o catálogo em que cada entrada é uma seção (Leith 1997): a peça («1997-B.1.WD7» → «WD 7», «1997-G.GRA» → «GR-A», «1997-D.WDI.3.22B»
  // → «WD I.3.22B»), e a parte dela com título próprio (o excurso), também com a página; os grupos com a letra do livro («§ B.2»), e as
  // seções da introdução, que ele não numera, pela página ou, no prefácio, pelo título
  const entrada = /^\d{4}[a-z]?-(?:[A-Z]\.)?(?:\d+\.)?(WD|GR)(I\.\d\.)?(\d*[A-Z]?)(\.\d+)?$/.exec(localizador)
  if (entrada) return [`${entrada[1]}${entrada[1] === 'GR' ? '-' : '\u00a0'}${entrada[2] ?? ''}${entrada[3]}`, entrada[4] && pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  if (/^\d{4}[a-z]?-(?:0\.\d+|A(?:\.\d+)*|[B-Z]\.\d+\.0|PL)$/.test(localizador) && caminho.length > 0) return pagina ? `p. ${pagina}` : caminho[caminho.length - 1]!
  // os amuletos de Herrmann: a entrada do catálogo pelo número dela («1994-KAT.0027» → «nº 27»), o tipo e a seção da introdução como ele os chama («1994-1.3.B.II» → «§ 1.3.B.II», «1994-I.2.J.b.1» → «§ I.2.J.b.1»);
  // «10.L» é a lista do fim de um capítulo da RRY, e fica com a página, mais abaixo
  const doAmuleto = /^\d{4}[a-z]?-(?:KAT\.0*(\d{1,4})|(?!\d+\.L$)(\d+(?:\.\d+)*\.[A-Q](?:\.[IVX]+)?(?:\.[a-z])?|I\.\d+\.[A-Z](?:\.[a-z](?:\.\d+)?)?))$/.exec(localizador)
  if (doAmuleto && caminho.length > 0) return doAmuleto[1] ? `nº ${doAmuleto[1]}` : `§ ${doAmuleto[2]}`
  // Wyssmann 2019: os números romanos do livro («2019-VI.2.1.1.a» → «§ VI.2.1.1.a»), e o subtítulo que ele não numera, também com a página
  // («2019-III.2.3.b.s2» → «§ III.2.3.b · p. 88»); no catálogo dos exemplares, o tipo de moeda, que é o começo do título («MQ 002»); os
  // índices e as listas, pela página, e o prefácio, pelo título
  // os excertos de Darby 2014, Kletter 1996 e de Hulster 2017: a entrada pela figura ou pelo número com que o título dela começa («2014-KAT.1.03»
  // → «fig. 1:3», «1996-KAT.04.01» → «nº 9», «2017-KAT.4.12e» → «Ap. 4, fig. 12e»); o apêndice, também com a página; as figuras, só por ela
  if (/^\d{4}[a-z]?-KAT\.\d+\.n?\d+[a-z]?$/.test(localizador)) {
    const numero = /^(?:(Fig\. [\d:]+)|(\d+)|((?:Ap\. \d, (?:nº|fig\.) )?[\dIVX.]+[a-z]?))\. /.exec(caminho[caminho.length - 1] ?? '')
    if (numero) return numero[1]?.replace('Fig', 'fig') ?? (numero[2] ? `nº ${numero[2]}` : numero[3]!)
  }
  const doApendice = /^\d{4}[a-z]?-Ap(\d)(?:\.\d+)*$/.exec(localizador)
  if (doApendice) return [`Apêndice ${doApendice[1]}`, pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  // os livros inteiros (1/1/2027): as tabelas de Darby («2014-ApA.12» → «Apêndice A, tabela 12») e os apêndices de Briffa («2017-AP.6.1» → «Apêndice 6.1»);
  // o resumo, os agradecimentos, as páginas iniciais, e as figuras, chaves e listas de Kletter («1996-QF.15», «1996-AP2.3»), que já dizem o que são no título, pela página
  const daTabela = /^\d{4}[a-z]?-Ap([A-Z])(?:\.(\d+))?$/.exec(localizador)
  if (daTabela) return `Apêndice ${daTabela[1]}${daTabela[2] ? `, tabela ${daTabela[2]}` : ''}`
  const doGrupo = /^\d{4}[a-z]?-Ap([A-Z])\.[\da-z.]+$/.exec(localizador)
  if (doGrupo) return [`Apêndice ${doGrupo[1]}`, pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  const numerado = /^\d{4}[a-z]?-AP\.(\d+(?:\.\d+)?)$/.exec(localizador)
  if (numerado) return `Apêndice ${numerado[1]}`
  if (/^\d{4}[a-z]?-(?:FIG(?:\.\d+)?|AP\d?(?:\.[\dA-Z]+)*|QF(?:\.T?\d+b?)?|ABS|ACK|0\.\d+)$/.test(localizador) && pagina) return `p. ${pagina}`
  const romana = /^\d{4}[a-z]?-([IVX]+(?:\.[\da-z]+)*?)(\.s\d+[a-z]?)?$/.exec(localizador)
  if (romana) return [`§ ${romana[1]}`, romana[2] && pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  // Paz 2007: a entrada do catálogo pelo código dela («2007-KAT.A05» → «A.5», «2007-KAT.C03-8» → «C.3–8»)
  const deTipo = /^\d{4}[a-z]?-KAT\.([A-C])0*(\d+)(?:-(\d+))?$/.exec(localizador)
  if (deTipo) return `${deTipo[1]}.${deTipo[2]}${deTipo[3] ? `–${deTipo[3]}` : ''}`
  // a entrada de várias peças e a que tem letra (Negbi 1976, Moorey 2005): «1976-KAT.0077-78» → «nºs 77–78», «2005-KAT.0092a» → «nº 92A»
  const deVarias = /^\d{4}[a-z]?-KAT\.0*(\d+)(?:-(\d+)|([a-z]))$/.exec(localizador)
  if (deVarias) return deVarias[2] ? `nºs ${deVarias[1]}–${deVarias[2]}` : `nº ${deVarias[1]}${deVarias[3]!.toUpperCase()}`
  if (/^\d{4}[a-z]?-(?:INT(?:\.[stk]\d+)+|CAT\.\d(?:\.[stk]\d+)*|PR|AB|IS|F\d)$/.test(localizador) && pagina) return `p. ${pagina}`
  if (/^\d{4}[a-z]?-KAT\./.test(localizador) && caminho.length > 0) return caminho[caminho.length - 1]!.split(/ = | \[/)[0]!
  if (/^\d{4}[a-z]?-(?:0|EP|P|IND(?:\.\d)?|KAT|ABK|ABB)$/.test(localizador) && caminho.length > 0) return pagina ? `p. ${pagina}` : caminho[caminho.length - 1]!
  // o volume de vários autores (Frevel, Pyschny e Cornelius 2014), com o capítulo na frente: a seção com letra («2014-7.2.2.2.a» → «§ 7.2.2.2.a»), e o
  // subtítulo, o quadro e a lista que o livro não numera, também com a página («2014-6.4.T» → «§ 6.4 · p. 174»)
  const doVolume = /^\d{4}[a-z]?-(\d+(?:\.\d+)*(?:\.[a-z](?:\.[ivx]+)?)?)(\.[A-Z])?$/.exec(localizador)
  if (doVolume && (doVolume[2] || /[a-z]$/.test(doVolume[1]!))) return [`§ ${doVolume[1]}`, doVolume[2] && pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  // o livro que numera os capítulos, em romanos, e não as seções deles (Erlich 2009): «2009-C2» → «Cap. II», e a seção, com a página
  // («2009-C2.s9» → «Cap. II · p. 14»); o que os numera em arábicos leva o número no título («6. Typology and Iconography», Press 2012: «Cap. 6 · p. 160»)
  const doLivro = /^\d{4}[a-z]?-C(\d+)((?:\.[stk]\d+)*)$/.exec(localizador)
  const emArabicos = doLivro && caminho.some((t) => t.startsWith(`${doLivro[1]}. `))
  if (doLivro) return [`${abreviaturaDoCapitulo(lingua)} ${(!emArabicos && ROMANOS[Number(doLivro[1])]) || doLivro[1]}`, doLivro[2] && pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  // o livro que numera os parágrafos, «§ 96», e não chama assim às seções (Keel 2007): a seção pelos §§ dela («§§ 97–101»); sem nenhum, «2007-G1» → «Kap. 1»,
  // «2007-G1.3» → «1.3», e o subtítulo que ele não numera, também com a página («2007-G1.3.s4» → «1.3 · p. 88»)
  // as partes sem número antes da história («Lage Jerusalems», «2007-GB.4.s1.s2»: a letra é nossa), sem § só pela página
  const comParagrafos = /^\d{4}[a-z]?-G(\d[\d.]*?|[A-E](?:\.\d+)?)((?:\.s\d+)*)$/.exec(localizador)
  if (comParagrafos && paragrafos.length > 0) return paragrafos.length > 1 ? `§§ ${paragrafos[0]}–${paragrafos.at(-1)}` : `§ ${paragrafos[0]}`
  if (comParagrafos && /^[A-E]/.test(comParagrafos[1]!)) return pagina ? `p. ${pagina}` : (caminho[caminho.length - 1] ?? localizador)
  if (comParagrafos) return [comParagrafos[1]!.includes('.') || comParagrafos[2] ? comParagrafos[1]! : `${abreviaturaDoCapitulo(lingua)} ${comParagrafos[1]}`, comParagrafos[2] && pagina ? `p. ${pagina}` : ''].filter(Boolean).join(' · ')
  // o livro que não numera nem os capítulos nem as seções (Meshorer e Qedar 1999): tudo pela página («1999-S6.5.1» → «p. 43»); no catálogo, a
  // moeda («1999-CAT.040» → «nº 40», «1999-CAT.IC3» → «IC3»)
  const daMoeda = /^\d{4}[a-z]?-CAT\.(?:0*(\d+)|(IC\d+))$/.exec(localizador)
  if (daMoeda) return daMoeda[2] ?? `nº ${daMoeda[1]}`
  if (/^\d{4}[a-z]?-(?:S\d[\d.]*|ABR|INT|FOR|COL(?:\.\d)?|DEN|CON(?:\.\d)?|CHT|CAT(?:\.IC)?)$/.test(localizador) && caminho.length > 0) return pagina ? `p. ${pagina}` : caminho[caminho.length - 1]!
  // a obra de um autor, com o ano dela na frente e as seções como ela as numera («1999-2.1» → «§ 2.1»); a lista das figuras, pela página
  const doAutor = /^\d{4}[a-z]?-(?:(\d[\d.]*)|F)$/.exec(localizador)
  if (doAutor && caminho.length > 0) return doAutor[1] ? `§ ${doAutor[1]}` : pagina ? `p. ${pagina}` : caminho[caminho.length - 1]!
  const [comVolume, ...todas] = localizador.split('.')
  const resto = todas.filter((p) => !/^x\d+$/.test(p))
  // o livro de vários volumes leva o volume na frente do capítulo («II-K4.3» = vol. II, cap. 4, seção 3; o YAV); no Keel, o ano de
  // cada livro («1972-K1.2.a»), e os capítulos dele têm número romano
  const cabeca = (comVolume ?? '').replace(RE_VOLUME, '')
  const partes = resto.map((p) => (/^Typ\d/.test(p) ? `Typ ${p.slice(3)}` : p)).join('. ')
  if (cabeca === 'ANH') {
    const sitio = caminho.length > 1 ? caminho[caminho.length - 1] : null
    return sitio ? `${caminho[0] ?? 'Anhang'} · ${sitio}` : (caminho[0] ?? 'Anhang')
  }
  const m = /^K(\d+)$/.exec(cabeca ?? '')
  const capitulo = m ? `${abreviaturaDoCapitulo(lingua)} ${/^\d{4}-/.test(localizador) ? ROMANOS[Number(m[1])] ?? m[1] : m[1]}` : (caminho[0] ?? cabeca ?? localizador)
  const onde = resto.length < todas.length && pagina !== null ? `p. ${pagina}` : ''
  return [capitulo, partes, onde].filter(Boolean).join(' · ')
}

/** As seções que as publicações do usuário têm sem número: o nome, no lugar da página. */
const NOME_DA_SECAO: Readonly<Record<string, string>> = { resumo: 'Resumo', referencias: 'Referências', agradecimentos: 'Agradecimentos', apresentacao: 'Apresentação', prefacio: 'Prefácio', apendiceA: 'Apêndice A', apendiceB: 'Apêndice B' }
/** Os sítios do catálogo da tese de 2019, como ela os escreve, e os dois apêndices. */
const NOME_DA_PECA: Readonly<Record<string, string>> = { Beitin: 'Beitin', elJib: 'El-Jîb', Nisieh: 'Kh. Nisieh', Nasbeh: 'En-Nasḅeh', Artefato: 'Artefato', apendiceA: 'Apêndice A,', apendiceB: 'Apêndice B,' }

/** A chave (e o endereço) do passo de uma entrada com série: ('G', 13, 'a') → 'G13a'. */
export function chaveDaEntradaComSerie(serie: string, numero: number, sufixo: string): string {
  return `${serie}${numero}${sufixo}`
}

/**
 * Onde o texto lê cada peça sem passo próprio (`lidaEm`): o trecho da seção dela (o mesmo caminho de títulos) ou, sem ele, o
 * primeiro na ordem de leitura. `porTrecho`: cada trecho → o índice do passo.
 */
export function lugaresDasLidas(livro: Pick<LivroParaOrdem, 'trechos' | 'entradas'>, passos: readonly PassoDaLeitura[], porTrecho: ReadonlyMap<string, number>): Map<string, string> {
  const caminhos = new Map(livro.trechos.map((t) => [t.id, t.caminho.join(SEP)]))
  const posicao = (id: string): [number, number] => {
    const i = porTrecho.get(id)!
    const p = passos[i]!
    return [i, p.tipo === 'texto' ? p.trechos.indexOf(id) : 0]
  }
  const saida = new Map<string, string>()
  for (const e of livro.entradas) {
    const lidos = (e.lidaEm ?? []).filter((id) => porTrecho.has(id)).sort((a, b) => posicao(a)[0] - posicao(b)[0] || posicao(a)[1] - posicao(b)[1])
    const daSecao = e.caminho?.length ? lidos.find((id) => caminhos.get(id) === e.caminho!.join(SEP)) : undefined
    const lugar = daSecao ?? lidos[0]
    if (lugar) saida.set(e.itemId, lugar)
  }
  return saida
}

interface SecaoAberta {
  localizador: string
  corridos: string[]
  notas: string[]
  legendas: string[]
  pagina: number
  ultima: number
  caminho: string[]
  grupo: string
  paragrafos: number[]
}

type Item = { tipo: 'secao'; s: SecaoAberta } | { tipo: 'entrada'; e: EntradaDoCapitulo; grupo: string }

export function ordemDoLivroEmCapitulos(livro: LivroParaOrdem): PassoDaLeitura[] {
  const trechos = new Map(livro.trechos.map((t) => [t.id, t]))
  // a peça lida no texto corrido fica na seção que a lê (se o trecho está no livro), e não num passo só dela
  const entradas = new Map(livro.entradas.filter((e) => !e.lidaEm?.some((id) => trechos.has(id))).map((e) => [e.itemId, e]))
  const tops = livro.grupos.filter((g) => g.paiId === null).sort((a, b) => a.ordinal - b.ordinal)
  const filhos = (id: string) => livro.grupos.filter((g) => g.paiId === id).sort((a, b) => a.ordinal - b.ordinal)
  const nosSubgrupos = new Set(livro.grupos.filter((g) => g.paiId !== null).flatMap((g) => g.itens))
  // o volume do passo: o do grupo de cima do grupo dele (o capítulo); sem ele, o do livro
  const porId = new Map(livro.grupos.map((g) => [g.id, g]))
  const volumeDo = (grupo: string): string => {
    const g = porId.get(grupo)
    let cima = g
    while (cima?.paiId && porId.has(cima.paiId)) cima = porId.get(cima.paiId)
    return cima?.volume || g?.volume || livro.volume
  }

  const secoes = new Map<string, SecaoAberta>()
  const vistos = new Set<string>()
  const postas = new Set<string>()
  const sequencia: Item[] = []
  let atual: SecaoAberta | null = null
  let notasSoltas: string[] = []

  const tomarTrecho = (t: TrechoDoCapitulo, grupo: string, novas: SecaoAberta[]) => {
    if (vistos.has(t.id) || t.kind === 'caption') return
    vistos.add(t.id)
    if (t.kind === 'footnote') {
      if (atual) atual.notas.push(t.id)
      else notasSoltas.push(t.id)
      return
    }
    let s = secoes.get(t.locator)
    if (!s) {
      s = { localizador: t.locator, corridos: [], notas: [], legendas: [], pagina: t.pagina, ultima: t.pagina, caminho: t.caminho, grupo, paragrafos: [] }
      secoes.set(t.locator, s)
      novas.push(s)
    }
    s.corridos.push(t.id)
    if (t.paragrafo) s.paragrafos.push(t.paragrafo)
    s.pagina = Math.min(s.pagina, t.pagina)
    s.ultima = Math.max(s.ultima, t.pagina)
    if (notasSoltas.length > 0) {
      s.notas.push(...notasSoltas)
      notasSoltas = []
    }
    atual = s
  }

  const tomarGrupo = (g: GrupoDoCapitulo, itens: readonly string[]) => {
    const novas: SecaoAberta[] = []
    atual = null
    for (const id of g.trechos) {
      const t = trechos.get(id)
      if (t) tomarTrecho(t, g.id, novas)
    }
    const doGrupo: EntradaDoCapitulo[] = []
    for (const id of itens) {
      const e = entradas.get(id)
      if (!e || postas.has(id)) continue
      postas.add(id)
      doGrupo.push(e)
    }
    // a intercalação pela página: as seções na ordem delas, as entradas na delas; na mesma página, a seção antes
    let i = 0
    for (const s of novas) {
      while (i < doGrupo.length && doGrupo[i]!.pagina < s.pagina) sequencia.push({ tipo: 'entrada', e: doGrupo[i++]!, grupo: g.id })
      sequencia.push({ tipo: 'secao', s })
    }
    for (; i < doGrupo.length; i++) sequencia.push({ tipo: 'entrada', e: doGrupo[i]!, grupo: g.id })
  }

  const tomarSubgrupos = (id: string) => {
    for (const sub of filhos(id)) {
      tomarGrupo(sub, sub.itens)
      tomarSubgrupos(sub.id)
    }
  }
  for (const top of tops) {
    tomarGrupo(top, top.itens.filter((id) => !nosSubgrupos.has(id)))
    tomarSubgrupos(top.id)
  }
  // os trechos fora de todo grupo, pela página (no pacote real, nenhum)
  const fora = livro.trechos.filter((t) => !vistos.has(t.id) && t.kind !== 'caption').sort((a, b) => a.pagina - b.pagina)
  if (fora.length > 0) tomarGrupo({ id: '', paiId: null, ordinal: 0, trechos: fora.map((t) => t.id), itens: [] }, [])
  const ultimaSecao = [...secoes.values()].at(-1)
  if (notasSoltas.length > 0 && ultimaSecao) ultimaSecao.notas.push(...notasSoltas)

  // as legendas: na seção de caminho igual; senão na última de página ≤ a da legenda; senão na primeira
  const emOrdem = sequencia.flatMap((x) => (x.tipo === 'secao' ? [x.s] : []))
  for (const t of livro.trechos.filter((x) => x.kind === 'caption').sort((a, b) => a.pagina - b.pagina)) {
    const chave = t.caminho.join(SEP)
    const alvo =
      emOrdem.find((s) => s.caminho.join(SEP) === chave) ?? emOrdem.filter((s) => s.pagina <= t.pagina).at(-1) ?? emOrdem[0]
    alvo?.legendas.push(t.id)
  }

  // as irmãs de cada seção (o mesmo título acima dela, no mesmo capítulo): a posição e o «bloco» (o índice do conjunto)
  const paiDe = (s: SecaoAberta) => (s.caminho.length > 1 ? s.caminho.slice(0, -1) : s.caminho).join(SEP) + `|${s.caminho.length > 1 ? '' : s.localizador}`
  const conjuntos = new Map<string, SecaoAberta[]>()
  for (const s of emOrdem) conjuntos.set(paiDe(s), [...(conjuntos.get(paiDe(s)) ?? []), s])
  const indiceDoConjunto = new Map([...conjuntos.keys()].map((k, i) => [k, i]))
  // o que a tela diz («seção 4 de 6 de «…»»): conta também a irmã que só tem subseções, como a lista do capítulo
  const filhosDe = new Map<string, string[]>()
  for (const s of emOrdem)
    for (let i = 1; i < s.caminho.length; i++) {
      const pai = s.caminho.slice(0, i).join(SEP)
      const filhos = filhosDe.get(pai) ?? []
      if (!filhos.includes(s.caminho[i]!)) filhosDe.set(pai, [...filhos, s.caminho[i]!])
    }
  const posicaoNoTitulo = (s: SecaoAberta, irmas: SecaoAberta[]) => {
    const i = irmas.indexOf(s)
    if (s.caminho.length < 2 || new Set(irmas.map((x) => x.caminho.at(-1))).size < irmas.length) return { n: i + 1, total: irmas.length }
    const filhos = filhosDe.get(s.caminho.slice(0, -1).join(SEP))!
    return { n: filhos.indexOf(s.caminho.at(-1)!) + 1, total: filhos.length }
  }

  const totalPorGrupo = new Map<string, number>()
  for (const x of sequencia) if (x.tipo === 'entrada') totalPorGrupo.set(x.grupo, (totalPorGrupo.get(x.grupo) ?? 0) + 1)
  const vistasPorGrupo = new Map<string, number>()

  return sequencia.map((x): PassoDaLeitura => {
    if (x.tipo === 'entrada') {
      const n = (vistasPorGrupo.get(x.grupo) ?? 0) + 1
      vistasPorGrupo.set(x.grupo, n)
      return {
        tipo: 'entrada',
        chave: chaveDaEntradaComSerie(x.e.serie, x.e.numero, x.e.sufixo),
        volume: volumeDo(x.grupo),
        itemId: x.e.itemId,
        numero: x.e.numero,
        sufixo: x.e.sufixo,
        grupo: x.grupo || null,
        posicao: { n, total: totalPorGrupo.get(x.grupo)! },
        serie: x.e.serie,
        apelido: x.e.apelido,
        pagina: x.e.pagina,
      }
    }
    const s = x.s
    const irmas = conjuntos.get(paiDe(s))!
    return {
      tipo: 'texto',
      chave: s.corridos[0]!,
      volume: volumeDo(s.grupo),
      pagina: s.pagina,
      trechos: [...s.corridos, ...s.notas, ...s.legendas],
      bloco: indiceDoConjunto.get(paiDe(s))!,
      grupo: s.grupo || null,
      rotulo: s.localizador.split('.')[0]!.replace(RE_VOLUME, '') === 'ANH' ? 'apendice' : 'secao',
      posicao: { n: irmas.indexOf(s) + 1, total: irmas.length },
      posicaoNoTitulo: posicaoNoTitulo(s, irmas),
      localizador: s.localizador,
      titulo: (livro.pelosNomes && porId.get(s.grupo)?.titulo) || tituloDaSecao(s.localizador, s.caminho, livro.lingua, s.pagina, s.paragrafos),
      caminho: s.caminho,
      ultimaPagina: s.ultima,
    }
  })
}
