/** Os verbetes e a hierarquia deles. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { maisCerta } from '../certeza'
import { aoReabrir, executar, geracaoDoBanco, publicacoesAbertas } from '../cliente'
import type {
  FacetaDoGlossario,
  Hipotese,
  LugarNoTesauro,
  Modalidade,
  ObjetoResumo,
  OrigemDaFaceta,
  RelacaoComPai,
  TermoComObjetos,
  Verbete,
  VerbeteDaLista,
  VerbeteResumo,
} from '../tipos'
import { EM_IDS, esquemasComTipo, json, type L, linhasPorPublicacao, n, porPublicacao, s, SQL_PECAS_DO_TIPO, temElementosNosFragmentos, temPalavrasNasInscricoes, temTitulosComoVerbetes } from './base'
import { ALVO_ITEM, hipotesesOnde, pecasDosTipos, temHipotesesDaCssl } from './hipoteses'
import { nomePessoalDe, temNomesNoPacote } from './nomes'
import { tabelaDosObjetos } from './regioes'
import { numerosDosItens, resumosDosItens } from './resumos'


// ---------------------------------------------------------------------------
// Glossário, bibliografia, sítios e regiões
// ---------------------------------------------------------------------------

/** O mesmo que `localeCompare(…, 'pt')`, muito mais depressa numa lista de milhares. */
const COLACAO = new Intl.Collator('pt')

function verbeteResumoDe(l: L): VerbeteResumo {
  return {
    id: s(l.id)!,
    tipo: s(l.kind) as VerbeteResumo['tipo'],
    pt: s(l.pt),
    de: s(l.de),
    status: s(l.status) as VerbeteResumo['status'],
  }
}

/** Para os verbetes com hipótese da CSSL: quantos objetos, os dos livros (`pares`) e os da CSSL juntos, cada um uma vez. */
async function objetosDosVerbetesPelaCssl(pares: string | null): Promise<Map<string, number>> {
  if (!(await temHipotesesDaCssl())) return new Map()
  const daCssl = await executar<L>(
    `SELECT DISTINCT ht.glossary_id AS gl, l.objeto AS numero FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht
       JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
       JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid AND l.objeto IS NOT NULL
      WHERE h.modality <> 'questioned'`,
  ).catch((): L[] => [])
  const porVerbete = new Map<string, Set<string>>()
  for (const l of daCssl) {
    const gl = s(l.gl)
    if (gl) porVerbete.set(gl, (porVerbete.get(gl) ?? new Set()).add(s(l.numero)!))
  }
  if (porVerbete.size === 0) return new Map()
  if (pares) {
    const doLivro = await executar<L>(
      `SELECT DISTINCT p.gl, coalesce(om.object_id, p.item_id) AS numero FROM (${pares}) p
         LEFT JOIN main.object_member om ON om.item_id = p.item_id WHERE p.item_id IS NOT NULL AND p.gl IN (SELECT value FROM json_each($gls))`,
      { $gls: JSON.stringify([...porVerbete.keys()]) },
    )
    for (const l of doLivro) porVerbete.get(s(l.gl)!)?.add(s(l.numero)!)
  }
  return new Map([...porVerbete].map(([gl, numeros]) => [gl, numeros.size]))
}

/** Os pares (verbete, peça) dos livros: as hipóteses e o sítio de achado. */
const paresDosLivros = async () => {
  const comTipo = await esquemasComTipo()
  return porPublicacao(
    await publicacoesAbertas(),
    (esq) => `SELECT ht.glossary_id AS gl, ${ALVO_ITEM} AS item_id
              FROM ${esq}.hypothesis_term ht JOIN ${esq}.hypothesis h ON h.id = ht.hypothesis_id
              LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
              WHERE h.modality <> 'questioned'
              UNION ALL
              SELECT st.name_entry_id, a.subject_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
              WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id IS NOT NULL${
                comTipo.has(esq)
                  ? `
              UNION ALL
              SELECT ht.glossary_id, pecas.item_id FROM (${SQL_PECAS_DO_TIPO(esq)}) pecas JOIN ${esq}.hypothesis h ON h.id = pecas.hypothesis_id
              JOIN ${esq}.hypothesis_term ht ON ht.hypothesis_id = h.id WHERE h.modality <> 'questioned'`
                  : ''
              }`,
  )
}

/**
 * Quantos objetos cada verbete tem, pelos livros e pela CSSL (a segunda passada; B-1, 04/12/2026: a lista contava 24 e a página 27 para
 * JHWH). É a parte demorada da lista do Glossário (segundos no telefone): só a pede quem mostra o número.
 */
export async function objetosDosVerbetes(): Promise<Map<string, number>> {
  const pares = await paresDosLivros()
  const linhas = pares
    ? await executar<L>(
        `SELECT p.gl, count(DISTINCT coalesce(om.object_id, p.item_id)) AS objetos FROM (${pares}) p
           LEFT JOIN main.object_member om ON om.item_id = p.item_id WHERE p.gl IS NOT NULL AND p.item_id IS NOT NULL GROUP BY p.gl`,
      )
    : []
  const contagem = new Map(linhas.map((l) => [s(l.gl)!, n(l.objetos) ?? 0] as const))
  // os verbetes que a CSSL toca contam pela união dos objetos das duas
  for (const [gl, quantos] of await objetosDosVerbetesPelaCssl(pares)) contagem.set(gl, quantos)
  return contagem
}

/** Os verbetes do pacote como a lista do Glossário os usa, sem a contagem de objetos (`objetosDosVerbetes`): uma consulta leve. */
export async function verbetesSemContagem(): Promise<Omit<VerbeteDaLista, 'objetos'>[]> {
  // g.*: o árabe, o hebraico, as outras línguas (pacote 10; um pacote 5–9 não tem a coluna) e as variantes entram no filtro
  const linhas = await executar<L>('SELECT g.* FROM main.glossary_entry g')
  return linhas
    .map((l) => ({
      ...verbeteResumoDe(l),
      en: s(l.en),
      faceta: s(l.facet),
      pai: s(l.parent_id),
      relacao: s(l.broader_type) as RelacaoComPai | null,
      formas: [s(l.ar), s(l.he), ...outrasFormas(l.other_forms).map((o) => o.forma), ...json<unknown[]>(l.variants, []).filter((x): x is string => typeof x === 'string')].filter((x): x is string => !!x),
    }))
    .sort((x, y) => COLACAO.compare(x.pt ?? x.de ?? '', y.pt ?? y.de ?? ''))
}

/**
 * Todos os verbetes, em ordem alfabética da forma em português, cada um com o inglês e a
 * contagem de objetos (a mesma da página do verbete: hipótese no termo, ou achado no sítio de mesmo nome; a peça que só tem
 * hipóteses questionadas pela fonte fica de fora, como lá: 22/12/2026).
 */
export async function verbetes(): Promise<VerbeteDaLista[]> {
  const [lista, objetos] = await Promise.all([verbetesSemContagem(), objetosDosVerbetes()])
  return lista.map((v) => ({ ...v, objetos: objetos.get(v.id) ?? 0 }))
}

/**
 * O `pt` (a forma de verbete, a etiqueta, que pode levar glosa) e o `pt_text` (a de texto corrido, quando há) de cada
 * verbete do pacote. A forma em uso do usuário (Tarefa 11) compara-se com estas (src/glossario/exibirTermo.ts).
 */
export async function formasDosVerbetes(): Promise<{ id: string; pt: string | null; ptTexto: string | null }[]> {
  const linhas = await executar<L>('SELECT id, pt, pt_text FROM main.glossary_entry')
  return linhas.map((l) => ({ id: s(l.id)!, pt: s(l.pt), ptTexto: s(l.pt_text) }))
}

export async function verbete(glId: string): Promise<Verbete | null> {
  const [l] = await executar<L>(
    `SELECT g.*, pai.pt AS pai_pt,
       (SELECT json_group_array(json_array(j.value, ic.pt, ic.de, ic.en)) FROM json_each(g.iconclass) j
          LEFT JOIN main.iconclass ic ON ic.notation = j.value) AS iconclass_json,
       (SELECT json_group_array(json_array(j.value, ss.label_en)) FROM json_each(g.sssl) j
          LEFT JOIN main.sssl ss ON ss.code = j.value) AS sssl_json
     FROM main.glossary_entry g LEFT JOIN main.glossary_entry pai ON pai.id = g.parent_id
     WHERE g.id = $id`,
    { $id: glId },
  )
  if (!l) return null
  const hipoteses = await hipotesesOnde((esq) => `h.id IN (SELECT hypothesis_id FROM ${esq}.hypothesis_term WHERE glossary_id = $id)`, {
    $id: glId,
  }, { cssl: true })
  const noSitio = await linhasPorPublicacao(
    (esq) => `SELECT DISTINCT a.subject_id AS item_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
              WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id = $id`,
    { $id: glId },
  )
  // os itens de todas as ligações dos registros da CSSL com o verbete (um registro pode ligar-se a dois objetos)
  const daCssl = (await temHipotesesDaCssl())
    ? await executar<L>(
        `SELECT DISTINCT l.item_id, h.modality FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
           JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid WHERE ht.glossary_id = $id`,
        { $id: glId },
      )
    : []
  // os objetos onde o nome está (o verbete de nome pessoal) ou onde há nome com o elemento (o verbete do elemento); o
  // verbete da divindade não junta os objetos dos nomes à grade dele: lista os nomes (`nomesComElemento`)
  const [nomes, doNome] = await Promise.all([
    nomePessoalDe(glId),
    (async () => {
      if (!(await temNomesNoPacote())) return []
      const linhas = await executar<L>(
        `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.nome_na_inscricao ni JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = ni.uuid
          WHERE ni.gl_id = $id OR ni.gl_id IN (SELECT gl_id FROM main.nome_elemento WHERE elemento_gl = $id)
             OR EXISTS (SELECT 1 FROM json_each(ni.alternativas) a WHERE a.value = $id)
             ${(await temElementosNosFragmentos()) ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.elementos, '[]')) e WHERE e.value = $id)` : ''}
             ${(await temTitulosComoVerbetes()) ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.titulos, '[]')) t WHERE t.value = $id)` : ''}`,
        { $id: glId },
      )
      const dasPalavras = (await temPalavrasNasInscricoes())
        ? await executar<L>(
            `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.palavra_na_inscricao p JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = p.uuid WHERE p.gl_id = $id`,
            { $id: glId },
          )
        : []
      return [...new Set([...linhas, ...dasPalavras].map((x) => s(x.item_id)))]
    })(),
  ])
  // o que o livro diz de um tipo inteiro vale para todas as peças dele
  const modalidadeDe = new Map(hipoteses.filter((h) => h.doTipo).map((h) => [h.id, h.modalidade] as const))
  const dosTipos = modalidadeDe.size > 0 ? await pecasDosTipos(`dt.hypothesis_id IN ${EM_IDS}`, { $ids: JSON.stringify([...modalidadeDe.keys()]) }) : []
  const itens = [...hipoteses.map((h) => h.alvo.itemId), ...dosTipos.map((x) => x.item), ...noSitio.map((x) => s(x.item_id)), ...daCssl.map((x) => s(x.item_id)), ...doNome].filter(
    (x): x is string => x !== null,
  )
  // a certeza com que cada peça está no verbete (22/12/2026): a da hipótese mais certa; o achado no sítio e o nome na
  // inscrição são dados da peça, sem dúvida de interpretação
  const certezas = await certezaPorObjeto([
    ...hipoteses.map((h) => [h.alvo.itemId, h.modalidade] as const),
    ...dosTipos.map((x) => [x.item, modalidadeDe.get(x.hipotese)!] as const),
    ...daCssl.map((x) => [s(x.item_id), s(x.modality) as Modalidade] as const),
    ...[...noSitio.map((x) => s(x.item_id)), ...doNome].map((i) => [i, 'asserted'] as const),
  ])
  return {
    ...nomes,
    ...verbeteResumoDe(l),
    ptTexto: s(l.pt_text),
    ptProposta: s(l.pt_proposed),
    genero: s(l.pt_gender) as Verbete['genero'],
    numeroGramatical: s(l.pt_number) as Verbete['numeroGramatical'],
    en: s(l.en),
    ar: s(l.ar),
    he: s(l.he),
    variantes: json<string[]>(l.variants, []),
    outras: outrasFormas(l.other_forms),
    definicao: s(l.definition),
    pai: s(l.parent_id) ? { id: s(l.parent_id)!, pt: s(l.pai_pt) } : null,
    iconclass: json<[string, string | null, string | null, string | null][]>(l.iconclass_json, []).map(([notacao, pt, de, en]) => ({ notacao, pt, de, en })),
    sssl: json<[string, string | null][]>(l.sssl_json, []).map(([codigo, rotulo]) => ({ codigo, rotulo })),
    hipoteses,
    objetos: (await resumosDosItens(itens, 'fonte')).map((o) => {
      const c = certezas.get(o.numero)
      return c && c !== 'asserted' ? { ...o, certezaDoTermo: c } : o
    }),
  }
}

/** O que a conferência por peso mostra de um verbete (plano 6): até `quantos` desenhos de traço e uma frase da fonte. */
export interface AmostraDoVerbete {
  id: string
  de: string | null
  en: string | null
  objetos: ObjetoResumo[]
  hipotese: Hipotese | null
}

/**
 * Uma amostra leve do verbete: só as primeiras hipóteses de cada banco (um verbete pode ter duas mil), as afirmadas antes das
 * outras. O nome de um lugar não tem hipótese: a amostra dele são as peças achadas ali.
 */
export async function amostraDoVerbete(glId: string, quantos = 3): Promise<AmostraDoVerbete> {
  const [l] = await executar<L>('SELECT pt, pt_text, de, en FROM main.glossary_entry WHERE id = $id', { $id: glId })
  const hipoteses = await hipotesesOnde(
    (esq) =>
      `h.id IN (SELECT t.hypothesis_id FROM ${esq}.hypothesis_term t JOIN ${esq}.hypothesis x ON x.id = t.hypothesis_id
                WHERE t.glossary_id = $id AND x.modality <> 'questioned' ORDER BY x.modality <> 'asserted' LIMIT 40)`,
    { $id: glId },
    { cssl: true },
  )
  let itens = [...new Set(hipoteses.map((h) => h.alvo.itemId).filter((x): x is string => x !== null))]
  if (itens.length === 0) {
    const achadas = await linhasPorPublicacao(
      (esq) => `SELECT item_id FROM (SELECT DISTINCT a.subject_id AS item_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
                WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id = $id LIMIT 40)`,
      { $id: glId },
    )
    itens = achadas.map((x) => s(x.item_id)!)
  }
  const resumos = await resumosDosItens(itens, 'dada')
  // uma peça de dois livros é uma só
  const objetos = resumos.filter((o, i) => resumos.findIndex((x) => x.numero === o.numero) === i)
  const desenhos = objetos.filter((o) => o.miniatura && o.display_mode === 'traco')
  const lista = desenhos.length > 0 ? desenhos : objetos
  // a frase: de uma das peças que têm desenho (que passa a ser o primeiro), com a própria palavra e em duas ou três linhas
  const raiz = (s(l?.pt_text) ?? s(l?.pt) ?? '').toLowerCase().slice(0, 7)
  const naLista = new Set(lista.map((o) => o.itemId))
  const nota = (h: Hipotese) =>
    Math.abs(h.citacaoPt!.length - 90) + (raiz && h.citacaoPt!.toLowerCase().includes(raiz) ? 0 : 400) + (h.alvo.itemId && naLista.has(h.alvo.itemId) ? 0 : 1000)
  const hipotese = hipoteses.filter((h) => h.citacaoPt).sort((x, y) => nota(x) - nota(y))[0] ?? null
  // de obras diferentes, enquanto houver: a mesma palavra vista em três livros confere melhor do que três vezes num só
  const obra = (o: ObjetoResumo) => o.itemId.split('-')[0]!
  const daFrase = lista.find((o) => o.itemId === hipotese?.alvo.itemId)
  const emOrdem = daFrase ? [daFrase, ...lista.filter((o) => o !== daFrase)] : lista
  const escolhidos = emOrdem.filter((o, i) => emOrdem.findIndex((x) => obra(x) === obra(o)) === i).slice(0, quantos)
  for (const o of emOrdem) if (escolhidos.length < quantos && !escolhidos.includes(o)) escolhidos.push(o)
  return { id: glId, de: s(l?.de), en: s(l?.en), objetos: escolhidos, hipotese }
}

/** Por objeto (o número), a certeza da hipótese mais certa entre as dos itens dele. */
async function certezaPorObjeto(pares: readonly (readonly [string | null, Modalidade])[]): Promise<Map<string, Modalidade>> {
  const numeros = await numerosDosItens([...new Set(pares.map(([i]) => i).filter((i): i is string => i !== null))])
  const saida = new Map<string, Modalidade>()
  for (const [item, certeza] of pares) {
    if (item === null) continue
    const numero = numeros.get(item) ?? item
    saida.set(numero, maisCerta(saida.get(numero), certeza))
  }
  return saida
}

/** As formas em outras línguas (`other_forms`, pacote 10: `[{"lingua", "forma"}]`); só as bem formadas; [] sem a coluna. */
function outrasFormas(texto: unknown): { lingua: string; forma: string }[] {
  const lista = json<unknown>(texto, [])
  if (!Array.isArray(lista)) return []
  return lista.flatMap((x) =>
    x && typeof x === 'object' && typeof (x as Record<string, unknown>).lingua === 'string' && typeof (x as Record<string, unknown>).forma === 'string'
      ? [{ lingua: (x as { lingua: string }).lingua, forma: (x as { forma: string }).forma }]
      : [],
  )
}

/** Primeira citação curta de bib_entry.short_cites ({"TESTE": ["Autor 1999"]}). */
export function citadaComoDe(texto: unknown): Record<string, string[]> {
  const dados = json<Record<string, unknown>>(texto, {})
  return Object.fromEntries(
    Object.entries(dados).map(([sigla, v]) => [sigla, Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []]),
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// A hierarquia do glossário (busca hierárquica, 18/12/2026)
// ---------------------------------------------------------------------------------------------------------------------

/** O pai que vale de cada verbete (`ef`): o do pacote, ou o termo mais amplo escolhido pela pessoa (`pais`). */
const EF = (pais?: ReadonlyMap<string, string>) =>
  pais && pais.size > 0
    ? `ef(id, parent_id) AS (SELECT g.id, coalesce(j.value, g.parent_id) FROM main.glossary_entry g LEFT JOIN json_each($pais) j ON j.key = g.id)`
    : `ef(id, parent_id) AS (SELECT id, parent_id FROM main.glossary_entry)`
const paramDosPais = (pais?: ReadonlyMap<string, string>): Record<string, string> => (pais && pais.size > 0 ? { $pais: JSON.stringify(Object.fromEntries(pais)) } : {})

/**
 * Cada verbete abaixo de `ids` na hierarquia do glossário (o `parent_id` do pacote), em qualquer profundidade, com a raiz (o
 * de `ids` de que desce) e o rótulo. O UNION (e não UNION ALL) para num ciclo: cada par (raiz, verbete) entra uma vez.
 */
export async function abaixoNaHierarquia(ids: readonly string[], pais?: ReadonlyMap<string, string>): Promise<{ raiz: string; id: string; rotulo: string }[]> {
  if (ids.length === 0) return []
  // `pais`: o termo mais amplo que a pessoa escolheu no app (`termoMaisAmplo`, 19/12/2026) vale sobre o do pacote
  const linhas = await executar<L>(
    `WITH RECURSIVE ${EF(pais)},
     arv(raiz, id) AS (
       SELECT parent_id, id FROM ef WHERE parent_id IN (SELECT value FROM json_each($ids))
       UNION SELECT a.raiz, e.id FROM ef e JOIN arv a ON e.parent_id = a.id)
     SELECT a.raiz, a.id, coalesce(g.pt, g.de, g.id) AS rotulo FROM arv a JOIN main.glossary_entry g ON g.id = a.id`,
    { $ids: JSON.stringify(ids), ...paramDosPais(pais) },
  )
  return linhas.map((l) => ({ raiz: s(l.raiz)!, id: s(l.id)!, rotulo: s(l.rotulo)! }))
}

/**
 * Os objetos de cada verbete de `ids` pelas hipóteses (dos livros e da CSSL): verbete → números de objeto (o próprio item,
 * se ainda não tem número). Para contar e ordenar os termos mais específicos; a busca acha os objetos por `itensDosTermos`.
 * `semQuestionadas`: sem as que o livro só questiona, como na página do verbete.
 */
export async function objetosDosTermos(ids: readonly string[], semQuestionadas = false): Promise<Map<string, Set<string>>> {
  const mapa = new Map<string, Set<string>>()
  if (ids.length === 0) return mapa
  const p = { $ids: JSON.stringify(ids) }
  const certas = semQuestionadas ? " AND h.modality <> 'questioned'" : ''
  const dosLivros = await linhasPorPublicacao(
    (esq) => `SELECT ht.glossary_id AS gl,
        CASE WHEN h.target_type = 'item' THEN h.target_id WHEN h.target_type = 'element' AND e.target_type = 'item' THEN e.target_id END AS item_id
      FROM ${esq}.hypothesis_term ht JOIN ${esq}.hypothesis h ON h.id = ht.hypothesis_id
      LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
      WHERE ht.glossary_id IN (SELECT value FROM json_each($ids))${certas}`,
    p,
  )
  const daCssl = (await temHipotesesDaCssl())
    ? await executar<L>(
        `SELECT ht.glossary_id AS gl, l.item_id FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
           JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid WHERE ht.glossary_id IN (SELECT value FROM json_each($ids))${certas}`,
        p,
      )
    : []
  const comTipo = [...(await esquemasComTipo())]
  const dosTipos = comTipo.length
    ? await executar<L>(
        comTipo
          .map(
            (esq) => `SELECT ht.glossary_id AS gl, pecas.item_id FROM (${SQL_PECAS_DO_TIPO(esq)}) pecas JOIN ${esq}.hypothesis h ON h.id = pecas.hypothesis_id
              JOIN ${esq}.hypothesis_term ht ON ht.hypothesis_id = h.id WHERE ht.glossary_id IN (SELECT value FROM json_each($ids))${certas}`,
          )
          .join('\nUNION ALL\n'),
        p,
      )
    : []
  const linhas = [...dosLivros, ...dosTipos, ...daCssl].filter((l) => s(l.item_id))
  const itens = [...new Set(linhas.map((l) => s(l.item_id)!))]
  const objeto = new Map<string, string>()
  if (itens.length > 0) {
    for (const l of await executar<L>(`SELECT item_id, object_id FROM main.object_member WHERE item_id IN (SELECT value FROM json_each($ids))`, { $ids: JSON.stringify(itens) }))
      objeto.set(s(l.item_id)!, s(l.object_id)!)
    const soDaCssl = itens.filter((i) => i.startsWith('CSSL-') && !objeto.has(i))
    if (soDaCssl.length > 0 && (await tabelaDosObjetos()) !== 'main.object')
      for (const l of await executar<L>(`SELECT item_id, objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN (SELECT value FROM json_each($ids)) AND objeto IS NOT NULL`, {
        $ids: JSON.stringify(soDaCssl),
      }))
        objeto.set(s(l.item_id)!, s(l.objeto)!)
  }
  for (const l of linhas) {
    const gl = s(l.gl)!
    const it = s(l.item_id)!
    let c = mapa.get(gl)
    if (!c) mapa.set(gl, (c = new Set()))
    c.add(objeto.get(it) ?? it)
  }
  return mapa
}

export interface TermoMaisEspecifico {
  id: string
  rotulo: string
  /** Os objetos do termo com os dos termos abaixo dele. */
  objetos: number
  /** Quantos termos há abaixo dele. */
  abaixo: number
}

/** Os termos logo abaixo de um verbete (os filhos), cada um com os objetos dele e dos de baixo, do que tem mais objetos ao que tem menos. */
export async function termosMaisEspecificos(glId: string, pais?: ReadonlyMap<string, string>): Promise<TermoMaisEspecifico[]> {
  const filhos = (await abaixoNaHierarquia([glId], pais)).filter((x) => x.raiz === glId)
  const semInterpretacoes = (await temFacetas()) ? ` AND coalesce(g.broader_type, '') <> 'interpreta'` : ''
  const diretos = (
    await executar<L>(`WITH ${EF(pais)} SELECT e.id FROM ef e JOIN main.glossary_entry g ON g.id = e.id WHERE e.parent_id = $id${semInterpretacoes}`, {
      $id: glId,
      ...paramDosPais(pais),
    })
  ).map((l) => s(l.id)!)
  if (diretos.length === 0) return []
  const debaixo = await abaixoNaHierarquia(diretos, pais)
  const objetos = await objetosDosTermos(filhos.map((x) => x.id))
  const rotulo = new Map(filhos.map((x) => [x.id, x.rotulo] as const))
  return diretos
    .map((id) => {
      const arvore = [id, ...debaixo.filter((x) => x.raiz === id).map((x) => x.id)]
      const todos = new Set(arvore.flatMap((x) => [...(objetos.get(x) ?? [])]))
      return { id, rotulo: rotulo.get(id) ?? id, objetos: todos.size, abaixo: arvore.length - 1 }
    })
    .sort((a, b) => b.objetos - a.objetos || a.rotulo.localeCompare(b.rotulo, 'pt'))
}

let facetasGuardadas: { motor: number; pedido: Promise<boolean> } | null = null
aoReabrir(() => {
  facetasGuardadas = null
})

/** O pacote tem as facetas do glossário (`glossary_facet` e as colunas `facet`, `facet_source`, `broader_type`; 18/12/2026)? */
export function temFacetas(): Promise<boolean> {
  const motor = geracaoDoBanco()
  if (facetasGuardadas?.motor !== motor) {
    const pedido = executar<L>(
      `SELECT (SELECT count(*) FROM main.sqlite_master WHERE type = 'table' AND name = 'glossary_facet')
            + (SELECT count(*) FROM pragma_table_info('glossary_entry', 'main') WHERE name IN ('facet', 'facet_source', 'broader_type')) AS n`,
    ).then(([l]) => n(l?.n) === 4)
    facetasGuardadas = { motor, pedido }
    pedido.catch(() => {
      if (facetasGuardadas?.pedido === pedido) facetasGuardadas = null
    })
  }
  return facetasGuardadas.pedido
}

/** As facetas e subfacetas do glossário, na ordem do pacote; nenhuma num pacote sem facetas. */
export async function facetasDoGlossario(): Promise<FacetaDoGlossario[]> {
  if (!(await temFacetas())) return []
  const ls = await executar<L>('SELECT code, label, parent, ordinal FROM main.glossary_facet ORDER BY ordinal')
  return ls.map((l) => ({ codigo: s(l.code)!, rotulo: s(l.label)!, pai: s(l.parent), ordem: n(l.ordinal) ?? 0 }))
}

/**
 * O lugar de um verbete do pacote no tesauro (facetas do glossário, 18/12/2026): a faceta (e a de cima), de onde ela veio, o
 * tipo da relação com o termo mais amplo, os termos acima (para a trilha), as interpretações abaixo e os relacionados
 * sugeridos pelos objetos em comum. Num pacote sem facetas: só os termos acima.
 */
export async function lugarNoTesauro(glId: string): Promise<LugarNoTesauro> {
  const comFacetas = await temFacetas()
  const acima = await executar<L>(
    `WITH RECURSIVE sobe(id, nivel) AS (
       SELECT parent_id, 1 FROM main.glossary_entry WHERE id = $id AND parent_id IS NOT NULL
       UNION SELECT g.parent_id, s.nivel + 1 FROM main.glossary_entry g JOIN sobe s ON g.id = s.id WHERE g.parent_id IS NOT NULL AND s.nivel < 12)
     SELECT s.id, coalesce(g.pt, g.de, g.id) AS rotulo FROM sobe s JOIN main.glossary_entry g ON g.id = s.id ORDER BY s.nivel DESC`,
    { $id: glId },
  )
  const ancestrais = acima.map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)! }))
  if (!comFacetas) return { faceta: null, origem: null, relacao: null, ancestrais, interpretacoes: [], sugeridos: [], ligadosNoPacote: [] }
  const [eu] = await executar<L>(
    `SELECT g.facet, g.facet_source, g.broader_type, f.label, f.parent, fp.label AS label_de_cima
       FROM main.glossary_entry g LEFT JOIN main.glossary_facet f ON f.code = g.facet LEFT JOIN main.glossary_facet fp ON fp.code = f.parent
      WHERE g.id = $id`,
    { $id: glId },
  )
  const codigo = s(eu?.facet)
  const faceta = codigo
    ? { codigo, rotulo: s(eu?.label) ?? codigo, acima: s(eu?.parent) ? { codigo: s(eu?.parent)!, rotulo: s(eu?.label_de_cima) ?? s(eu?.parent)! } : null }
    : null
  const filhos = await executar<L>(`SELECT id, coalesce(pt, de, id) AS rotulo FROM main.glossary_entry WHERE parent_id = $id AND broader_type = 'interpreta'`, { $id: glId })
  const temRelacionados = n((await executar<L>("SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'glossary_related'"))[0]?.n) === 1
  const rel = temRelacionados
    ? await executar<L>(
        `SELECT CASE WHEN r.a = $id THEN r.b ELSE r.a END AS id, coalesce(g.pt, g.de, g.id) AS rotulo, r.objetos, r.origem
           FROM main.glossary_related r JOIN main.glossary_entry g ON g.id = CASE WHEN r.a = $id THEN r.b ELSE r.a END
          WHERE r.a = $id OR r.b = $id ORDER BY r.objetos DESC, rotulo`,
        { $id: glId },
      )
    : []
  const objetos = await objetosDosTermos(filhos.map((l) => s(l.id)!))
  const interpretacoes: TermoComObjetos[] = filhos
    .map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)!, objetos: objetos.get(s(l.id)!)?.size ?? 0 }))
    .sort((a, b) => b.objetos - a.objetos || a.rotulo.localeCompare(b.rotulo, 'pt'))
  return {
    faceta,
    origem: s(eu?.facet_source) as OrigemDaFaceta | null,
    relacao: s(eu?.broader_type) as RelacaoComPai | null,
    ancestrais,
    interpretacoes,
    sugeridos: rel.filter((l) => s(l.origem) !== 'usuario').map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)!, objetos: n(l.objetos) ?? 0 })),
    ligadosNoPacote: rel.filter((l) => s(l.origem) === 'usuario').map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)!, objetos: n(l.objetos) ?? 0 })),
  }
}
