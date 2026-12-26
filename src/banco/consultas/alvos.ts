/** Os alvos das notas e os trechos das peças. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { executar, publicacoesAbertas } from '../cliente'
import { normalizarLingua } from '../linguas'
import { correcoesEmUtf16 } from '../paragrafos'
import { chaveDaFonte, type ReferenciaDeFonte } from '../referencias'
import type { Numero, TrechoDaFonte, TrechoDoParagrafo } from '../tipos'
import {
  b,
  caminhoDoTrecho,
  colunaDoCaminho,
  EM_IDS,
  ids,
  json,
  type L,
  linhasComCaminho,
  linhasPorPublicacao,
  n,
  referenciaDe,
  s,
  temSubcolecoes,
  temTabela,
  termos,
} from './base'
import { citadaComoDe } from './glossario'
import { rotuloDoGrupoDaLinha, SQL_COLUNAS_DA_SUBCOLECAO } from './grupos'
import { membros } from './item'
import { curtaDaObra, tituloDoCsl } from './obras'
import { correcoesDosTrechos } from './paragrafos'
import { numerosDosItens, resumosDosItens } from './resumos'


// ---------------------------------------------------------------------------
// Citações no texto do usuário (decisão 40)
// ---------------------------------------------------------------------------

/** As obras de cada publicação aberta, com o volume ("TESTE I"), como as referências de origem as escrevem. */
export async function obrasDoPacote(): Promise<string[]> {
  const linhas = await linhasPorPublicacao(
    (esq) => `SELECT DISTINCT i.publication AS sigla, coalesce(i.volume, p.volume) AS volume FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication`,
  )
  return [...new Set(linhas.map((l) => `${s(l.sigla) ?? ''} ${s(l.volume) ?? ''}`.trim()).filter(Boolean))]
}

/**
 * O objeto de cada referência de livro citada (decisão 40), pela `chaveDaFonte`: a mesma correspondência da busca exata
 * (obra com o volume, número, letra, Abb.). Uma referência sem item no pacote fica de fora. Uma consulta só, pelos números.
 */
export async function objetosDasFontes(refs: readonly Pick<ReferenciaDeFonte, 'obra' | 'numero' | 'sufixo' | 'abb'>[]): Promise<Map<string, Numero>> {
  const pedidas = new Set(refs.map((r) => chaveDaFonte(r.obra, r.numero, r.sufixo ?? '', !!r.abb)))
  const achados = new Map<string, Numero>()
  if (pedidas.size === 0) return achados
  const linhas = await linhasPorPublicacao(
    (esq) => `SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume
              FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
              WHERE i.kind IN ('catalog', 'intro_figure', 'figura') AND i.number IN (SELECT value FROM json_each($numeros))`,
    { $numeros: JSON.stringify([...new Set(refs.map((r) => r.numero))]) },
  )
  const doItem = new Map<string, string>()
  for (const l of linhas) {
    const r = referenciaDe(l)
    const chave = chaveDaFonte(r.obra, r.numero, r.sufixo ?? '', !!r.abb)
    if (pedidas.has(chave) && !doItem.has(chave)) doItem.set(chave, s(l.id)!)
  }
  const numeros = await numerosDosItens([...doItem.values()])
  for (const chave of pedidas) {
    const item = doItem.get(chave)
    if (item) achados.set(chave, numeros.get(item)!)
  }
  return achados
}

// ---------------------------------------------------------------------------
// Notas SKC (Parte 2B, Tarefa 6): o que as notas precisam saber do pacote
// ---------------------------------------------------------------------------

/** O que uma nota pode ligar no pacote. */
export type TipoDeAlvoDoPacote = 'verbete' | 'obra' | 'objeto' | 'sitio' | 'grupo'

export interface AlvoDoPacote {
  ref: string
  tipo: TipoDeAlvoDoPacote
  /** Como o alvo se chama: o verbete, a citação da obra, o tipo do objeto, o sítio, o título do grupo. */
  rotulo: string
  /** Objetos: o número (CA00001), em fonte de código; null nos outros. */
  codigo: string | null
}

/**
 * Dos ids dados (`GL-…`, `BIB-…`, número de objeto em maiúsculas, `<SIGLA>-<n>` de sítio, id de grupo), os que existem
 * no pacote, com o rótulo de cada um. Um id que não está no mapa não existe: a nota o mostra como texto, sem link.
 * Uma consulta por tipo, todas em paralelo; nada é lido além do rótulo.
 */
export async function alvosDoPacote(refs: readonly string[]): Promise<Map<string, AlvoDoPacote>> {
  const unicos = [...new Set(refs)]
  const achados = new Map<string, AlvoDoPacote>()
  if (unicos.length === 0) return achados
  const p = { $ids: ids(unicos) }
  const sub = await temSubcolecoes()
  const [verbetesL, obrasL, objetosL, sitiosL, gruposL] = await Promise.all([
    executar<L>(`SELECT id, coalesce(pt, de, id) AS rotulo FROM main.glossary_entry WHERE id IN ${EM_IDS}`, p),
    executar<L>(`SELECT id, csl_json, short_cites FROM main.bib_entry WHERE id IN ${EM_IDS}`, p),
    executar<L>(`SELECT object_id, min(item_id) AS item_id FROM main.object_member WHERE object_id IN ${EM_IDS} GROUP BY object_id`, p),
    linhasPorPublicacao(
      (esq, sigla) => `SELECT '${sigla}-' || st.id AS id, coalesce(g.pt, st.literal_name) AS rotulo FROM ${esq}.site st
                       LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id WHERE '${sigla}-' || st.id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT g.id, g.title_pt, g.title_de, ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)} FROM ${esq}.author_group g WHERE g.id IN ${EM_IDS}`,
      p,
    ),
  ])
  for (const l of verbetesL) achados.set(s(l.id)!, { ref: s(l.id)!, tipo: 'verbete', rotulo: s(l.rotulo)!, codigo: null })
  for (const l of obrasL) {
    const csl = json<Record<string, unknown> | null>(l.csl_json, null)
    const rotulo = curtaDaObra(citadaComoDe(l.short_cites), csl) ?? tituloDoCsl(csl) ?? s(l.id)!
    achados.set(s(l.id)!, { ref: s(l.id)!, tipo: 'obra', rotulo, codigo: null })
  }
  if (objetosL.length > 0) {
    const resumos = await resumosDosItens(objetosL.map((l) => s(l.item_id)!), 'dada')
    const tipos = new Map(resumos.map((r) => [r.numero, r.tipo]))
    for (const l of objetosL) {
      const numero = s(l.object_id)!
      achados.set(numero, { ref: numero, tipo: 'objeto', rotulo: tipos.get(numero) ?? numero, codigo: numero })
    }
  }
  for (const l of sitiosL) achados.set(s(l.id)!, { ref: s(l.id)!, tipo: 'sitio', rotulo: s(l.rotulo)!, codigo: null })
  // O rótulo do grupo como nas telas e na origem dos casos da Revisão (`rotuloDoGrupoDaLinha`).
  for (const l of gruposL) {
    const id = s(l.id)!
    achados.set(id, { ref: id, tipo: 'grupo', rotulo: rotuloDoGrupoDaLinha(l) ?? id, codigo: null })
  }
  return achados
}

/** Os trechos que descrevem o objeto (`passage_item.role = 'describes'`): o que uma nota sobre o objeto ancora. */
export async function trechosDoObjeto(numero: string): Promise<TrechoDaFonte[]> {
  const m = await membros(numero)
  if (!m) return []
  const linhas = await linhasComCaminho(
    (esq, sigla, caminho) => `SELECT p.id, p.text, ${caminho} AS heading_path, '${sigla}' AS sigla FROM ${esq}.passage_item pi
              JOIN ${esq}.passage p ON p.id = pi.passage_id WHERE pi.role = 'describes' AND pi.item_id IN ${EM_IDS}`,
    { $ids: ids(m.itens.map((l) => s(l.id)!)) },
  )
  return linhas.map(trechoDaFonteDe).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
}

/**
 * Os trechos com estes ids no pacote de agora (os que já não existem não vêm). `null` é "fonte indisponível": nenhuma
 * publicação aberta, então nada se pode dizer sobre os trechos (não é o mesmo que "os trechos saíram do pacote").
 */
export async function trechosDaFonte(trechos: readonly string[]): Promise<TrechoDaFonte[] | null> {
  if (trechos.length === 0) return []
  if ((await publicacoesAbertas()).length === 0) return null
  const linhas = await linhasComCaminho(
    (esq, sigla, caminho) => `SELECT p.id, p.text, ${caminho} AS heading_path, '${sigla}' AS sigla FROM ${esq}.passage p WHERE p.id IN ${EM_IDS}`,
    { $ids: ids([...new Set(trechos)]) },
  )
  return linhas.map(trechoDaFonteDe)
}

const trechoDaFonteDe = (l: L): TrechoDaFonte => ({ id: s(l.id)!, texto: s(l.text) ?? '', caminho: caminhoDoTrecho(l.heading_path, s(l.sigla)) })

/**
 * Os apelidos de cada item (`item_alias`, pacote 7+; a Nunn: «Tf. 44,12», «Gl. 12», «AI/Nr. 907»): o de prancha primeiro, depois
 * o de catálogo; a peça de vários números, o dela antes (o que o livro lhe dá primeiro, na ordem da tabela). Item sem apelido (ou pacote sem a tabela) fica fora do mapa.
 */
export async function apelidosDosItens(itens: readonly string[]): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>()
  if (itens.length === 0) return saida
  const pubs = []
  for (const p of await publicacoesAbertas()) if (await temTabela(p.esquema, 'item_alias')) pubs.push(p)
  if (pubs.length === 0) return saida
  const linhas = await executar<L>(
    pubs.map((p) => `SELECT item_id, alias, kind, rowid AS ordem FROM ${p.esquema}.item_alias WHERE item_id IN ${EM_IDS}`).join(' UNION ALL '),
    { $ids: ids(itens) },
  )
  // depois do número da própria peça, os outros pelo número, e não pela letra: a fig. 28 antes da 167
  const chave = (l: L) => s(l.alias)!.replace(/\d+/g, (d) => d.padStart(5, '0'))
  const primeiro = new Map<string, number>()
  for (const l of linhas) primeiro.set(`${l.item_id} ${l.kind}`, Math.min(n(l.ordem) ?? 0, primeiro.get(`${l.item_id} ${l.kind}`) ?? Infinity))
  const doItem = (l: L) => Number((n(l.ordem) ?? 0) !== primeiro.get(`${l.item_id} ${l.kind}`))
  linhas.sort((x, y) => Number(x.kind !== 'prancha') - Number(y.kind !== 'prancha') || doItem(x) - doItem(y) || (chave(x) < chave(y) ? -1 : 1))
  for (const l of linhas) saida.set(s(l.item_id)!, [...(saida.get(s(l.item_id)!) ?? []), s(l.alias)!])
  return saida
}

/**
 * Os trechos `ids` do esquema como trechos do § (o português, os termos, o caminho de títulos e as correções de leitura em
 * UTF-16), na ordem pedida; o inglês alinhado fica vazio. `pagina` converte a página do banco na impressa. Para a seção do
 * livro em capítulos (src/banco/leitura.ts).
 */
export async function trechosDoLivro(esq: string, sigla: string, idsDosTrechos: readonly string[], pagina: (p: number | null) => number | null = (p) => p): Promise<TrechoDoParagrafo[]> {
  if (idsDosTrechos.length === 0) return []
  const [linhas, correcoes] = await Promise.all([
    executar<L>(
      `SELECT p.id, p.kind, p.ordinal, p.language, p.text, p.page, p.translation_state, p.translation_stale, r.texto, r.termos, ${await colunaDoCaminho(esq)} AS heading_path
       FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id IN ${EM_IDS}`,
      { $ids: ids(idsDosTrechos) },
    ),
    correcoesDosTrechos(esq, idsDosTrechos),
  ])
  const porId = new Map(linhas.map((l) => [s(l.id)!, l]))
  return idsDosTrechos.flatMap((id) => {
    const l = porId.get(id)
    if (!l) return []
    const texto = s(l.text) ?? ''
    return [
      {
        id,
        texto,
        caminho: caminhoDoTrecho(l.heading_path, sigla),
        ordinal: n(l.ordinal) ?? 0,
        pagina: pagina(n(l.page)),
        portugues: s(l.texto),
        termos: termos(l.termos),
        estado: s(l.translation_state) as TrechoDoParagrafo['estado'],
        desatualizada: b(l.translation_stale),
        ingles: null,
        correcoes: correcoesEmUtf16(texto, correcoes.get(id) ?? []),
        correcoesDoIngles: [],
        paginaDoIngles: null,
        ...(s(l.language) ? { lingua: normalizarLingua(l.language) } : {}),
      },
    ]
  })
}
