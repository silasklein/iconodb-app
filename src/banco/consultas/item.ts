/** A peça inteira. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { abreviarReferencia } from '../../leitura/abreviaturas'
import { daEntrada } from '../../item/gruposDasLeituras'
import { desenhoMaiorPrimeiro } from '../../item/desenhoMaior'
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { executar, publicacoesAbertas } from '../cliente'
import { comObjetoNoTipo, fonteDoTrecho, LIVROS_PELOS_NOMES } from '../../leitura/rotulos'
import { trocadosPeloLivro } from '../../leitura/versaoNova'
import { linguaDaObra, linguaDoId, normalizarLingua } from '../linguas'
import { ancorasNoTexto } from '../marcas'
import { numeroDoParagrafo } from '../paragrafos'
import type {
  CampoDoCatalogo,
  Certeza,
  Datacao,
  DatacaoCssl,
  ItemDaFonte,
  ItemDetalhe,
  Leitura,
  Medida,
  NoLivro,
  Numero,
  Paralelo,
  ReferenciaBibliografica,
  Remissao,
  SitioDoItem,
} from '../tipos'
import { apelidosDosItens } from './alvos'
import {
  b,
  colunasUnidas,
  comApelidos,
  comparadorDeFonte,
  editioPrincepsPrimeiro,
  EM_IDS,
  ids,
  imagemDe,
  json,
  type L,
  linhasPorPublicacao,
  livrosEmCapitulos,
  n,
  objetosUnidos,
  origemDe,
  primeiraFrase,
  referenciaDe,
  s,
  temSubcolecoes,
  temTabelaDaCssl,
  termos,
  tipoCurto,
  titulosDasPecas,
} from './base'
import { SQL_COLUNAS_DA_SUBCOLECAO } from './grupos'
import { ALVO_ITEM, hipotesesDaCsslOnde, hipotesesOnde, ordenarHipoteses, pecasDosTipos, porNivel } from './hipoteses'
import { livrosEmParagrafos } from './paragrafos'
import { itensDeAgora } from './cssl'
import { trechosLidos } from '../trechosLidos'
import { numerosDosItens, SQL_ITEM } from './resumos'


// ---------------------------------------------------------------------------
// Item
// ---------------------------------------------------------------------------

/** A chave de ordem de uma entrada de «No livro». */
export interface ChaveDoNoLivro {
  /** A posição da obra no manifesto. */
  obra: number
  volume: string
  /** O ordinal do grupo de cima: a ordem de leitura do livro, que segue os períodos. */
  grupo: number
  /** O ordinal da subcoleção no grupo; 0 sem subcoleção (antes das subcoleções do mesmo grupo). */
  subcolecao: number
}

/** A ordem fixa de «No livro»: obra › volume › grupo (e, com ele, o período) › subcoleção. O volume como em `grupos()`. */
export function compararNoLivro(a: ChaveDoNoLivro, b: ChaveDoNoLivro): number {
  return a.obra - b.obra || a.volume.localeCompare(b.volume) || a.grupo - b.grupo || a.subcolecao - b.subcolecao
}

export async function membros(numeroOuItem: string): Promise<{ numero: Numero; itens: L[]; porFonte: L[] } | null> {
  // o número unido a outro (o usuário confirmou a mesma peça) abre o que ficou
  numeroOuItem = (await objetosUnidos()).get(numeroOuItem) ?? numeroOuItem
  // o item que era só da CSSL e que um livro também traz agora
  numeroOuItem = (await itensDeAgora([numeroOuItem])).get(numeroOuItem)!
  const linhas = await executar<L>(
    `SELECT object_id, item_id FROM main.object_member
     WHERE object_id = $n OR object_id = (SELECT object_id FROM main.object_member WHERE item_id = $n)`,
    { $n: numeroOuItem },
  )
  const numero = s(linhas[0]?.object_id) ?? numeroOuItem
  const idsDosItens = linhas.length > 0 ? linhas.map((l) => s(l.item_id)!) : [numeroOuItem]
  const itens = await comApelidos(await linhasPorPublicacao(SQL_ITEM, { $ids: ids(idsDosItens) }))
  if (itens.length === 0) return null
  const porFonte = itens.sort(await comparadorDeFonte())
  return { numero, itens: editioPrincepsPrimeiro(porFonte), porFonte }
}

/**
 * A peça que só está na CSSL (CSSL inteira, 30/11/2026): o número de objeto ligado ao item `CSSL-<uuid>` (o registro, no
 * `cssl_ligacao`). Ela entra na página do objeto como um item de uma fonte só, a CSSL, sem campos de livro: a cabeça, a
 * ficha, as imagens, a voz da descrição e a bibliografia vêm da integração da CSSL, pelo mesmo caminho das peças dos livros.
 */
async function itemSoDaCssl(numeroOuItem: string): Promise<ItemDetalhe | null> {
  if (!(await temTabelaDaCssl('cssl_ligacao'))) return null
  const [l] = await executar<L>(
    `SELECT g.objeto AS numero, g.item_id AS item_id, r.identificador AS identificador, r.objeto AS objeto,
            (SELECT texto FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt t WHERE t.uuid = r.uuid AND t.campo = 'objeto') AS objeto_pt,
            (SELECT count(*) FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid) AS imagens
       FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
      WHERE g.item_id LIKE 'CSSL-%' AND (g.objeto = $n OR g.item_id = $n)
      LIMIT 1`,
    { $n: numeroOuItem },
  )
  const numero = s(l?.numero)
  if (!l || !numero) return null
  const itemId = s(l.item_id)!
  const identificador = s(l.identificador)!
  const origem = `CSSL ${identificador}`
  const tipo = primeiraFrase(s(l.objeto_pt) ?? s(l.objeto))
  const unidos = [...(await objetosUnidos())].filter(([, para]) => para === numero).map(([de]) => de)
  // as da própria CSSL e as que outro livro diz da peça, citando-a pela publicação em que saiu (`trecho_lido`)
  const hipoteses = ordenarHipoteses([...(await hipotesesDaCsslOnde('h.uuid = $uuid', { $uuid: itemId.slice('CSSL-'.length) })), ...(await hipotesesOnde(`${ALVO_ITEM} IN ${EM_IDS}`, { $ids: ids([itemId]) }))])
  return {
    numero,
    ...(unidos.length > 0 ? { numerosUnidos: unidos } : {}),
    itens: [
      {
        id: itemId,
        publicacao: 'CSSL',
        tipo: 'catalog',
        origem,
        referencia: { obra: 'CSSL', numero: 0, rotulo: origem },
        semFigura: !n(l.imagens),
        apelidos: [],
      },
    ],
    origem,
    tipo,
    descricao: null,
    datacoes: [],
    sitio: null,
    medidas: null,
    acervo: null,
    imagens: [],
    leituras: await trechosLidos([itemId], new Set(), hipoteses),
    catalogo: [],
    hipotesesPorNivel: porNivel(hipoteses),
    outrasHipoteses: [],
    relacoes: { paralelos: [], remissoes: [] },
    bibliografia: [],
    grupos: [],
    noLivro: [],
  }
}

export async function item(numeroOuItem: string): Promise<ItemDetalhe | null> {
  const m = await membros(numeroOuItem)
  if (!m) return itemSoDaCssl((await objetosUnidos()).get(numeroOuItem) ?? numeroOuItem)
  const idsDosItens = m.itens.map((l) => s(l.id)!)
  const ordemDoItem = new Map(idsDosItens.map((id, i) => [id, i]))
  const porItem = (x: L, y: L, campo = 'item_id') => ordemDoItem.get(s(x[campo])!)! - ordemDoItem.get(s(y[campo])!)!
  const p = { $ids: ids(idsDosItens) }
  const origemPorItem = new Map(m.itens.map((l) => [s(l.id)!, origemDe(l)]))
  const apelidos = await apelidosDosItens(idsDosItens)

  const sub = await temSubcolecoes()
  const [colImg, colDat, colCampo, colComp, colRef] = await Promise.all(
    ['image', 'dating', 'catalog_field', 'comparison', 'bib_ref'].map((t) => colunasUnidas(t)),
  )
  const [imagens, datacoes, afirmacoes, campos, passagens, paralelosL, bib, gruposL] = await Promise.all([
    linhasPorPublicacao((esq) => `SELECT ${colImg!(esq)} FROM ${esq}.image WHERE item_id IN ${EM_IDS}`, p),
    linhasPorPublicacao(
      (esq) => `SELECT ${colDat!(esq, 'd')}, (SELECT json_group_array(json_array(c.cssl_code, c.relation, c.approximate))
                  FROM (SELECT * FROM ${esq}.dating_cssl WHERE dating_id = d.id ORDER BY id) c) AS cssl
                FROM ${esq}.dating d WHERE d.subject_type = 'item' AND d.subject_id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao(
      (esq, sigla) => `SELECT a.subject_id AS item_id, a.id, a.field, a.value, a.certainty, a.is_primary, a.site_id,
                  a.reason, a.passage_id, pa.locator AS trecho_locator, a.locator AS achado_locator,
                  '${sigla}' AS sigla, st.literal_name, st.name_entry_id, st.lat, st.lon, g.pt AS gl_pt
                FROM ${esq}.assertion a LEFT JOIN ${esq}.site st ON st.id = a.site_id
                LEFT JOIN ${esq}.passage pa ON pa.id = a.passage_id
                LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
                WHERE a.subject_type = 'item' AND a.subject_id IN ${EM_IDS}
                  AND a.field IN ('findspot', 'context', 'holding', 'dimensions')`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT ${colCampo!(esq, 'cf')}, r.texto, r.termos FROM ${esq}.catalog_field cf
                LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = cf.unit_id
                WHERE cf.item_id IN ${EM_IDS} AND (cf.category BETWEEN 3 AND 12 OR cf.category = 0)`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT pi.item_id, p.id, p.publication, p.text, p.language, p.ordinal, p.kind, p.page, p.rowid AS linha, p.translation_state, p.translation_stale,
                  r.texto, r.termos
                FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
                LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
                WHERE pi.role = 'describes' AND pi.item_id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao((esq) => `SELECT ${colComp!(esq)} FROM ${esq}.comparison WHERE from_type = 'item' AND from_id IN ${EM_IDS}`, p),
    linhasPorPublicacao(
      (esq) => `SELECT ${colRef!(esq, 'r')}, b.chicago, b.chicago_html FROM ${esq}.bib_ref r
                LEFT JOIN main.bib_entry b ON b.id = r.bib_entry_id WHERE r.item_id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT gi.item_id, g.id, g.publication, g.volume, g.ordinal, g.period_pt, g.title_de,
                  coalesce(g.title_pt, g.title_de) AS titulo,
                  (SELECT count(*) FROM ${esq}.author_group_item x WHERE x.group_id = g.id) AS pecas,
                  ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)}
                FROM ${esq}.author_group_item gi JOIN ${esq}.author_group g ON g.id = gi.group_id
                WHERE gi.item_id IN ${EM_IDS}`,
      p,
    ),
  ])

  // Hipóteses: as do objeto (sobre um item dele ou sobre um elemento de um item dele) e as que os
  // textos dele sustentam sobre outros alvos.
  // o texto corrido de um livro em seções conta os parágrafos de novo em cada uma: vale a ordem em que o livro os traz (a legenda da peça, antes; a entrada do catálogo de moedas, a primeira)
  const corrido = (l: L) => s(l.kind) === 'running_text' || s(l.kind) === 'footnote'
  const naOrdemDoTexto = (x: L, y: L) => (corrido(x) && corrido(y) ? (n(x.linha) ?? 0) - (n(y.linha) ?? 0) : corrido(x) !== corrido(y) && (s(x.kind) === 'caption' || s(y.kind) === 'caption') ? (corrido(x) ? 1 : -1) : 0)
  const foraDaEntrada = (l: L) => (daEntrada(s(l.id)!) ? 0 : 1)
  passagens.sort((x, y) => porItem(x, y) || foraDaEntrada(x) - foraDaEntrada(y) || naOrdemDoTexto(x, y) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
  const idsDasPassagens = passagens.map((l) => s(l.id)!)
  // as da CSSL: as das descrições dos registros ligados aos itens do objeto (segunda passada da CSSL). São do objeto mesmo
  // quando o registro também se liga a outro objeto (o item do alvo é o da primeira ligação; final review, item 4).
  const daCssl = await hipotesesDaCsslOnde(`h.uuid IN (SELECT uuid FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN ${EM_IDS})`, p)
  // as que o livro diz do tipo inteiro da peça (Herrmann): são dela como as próprias; as do tipo de outra (a primeira dele é o alvo), não
  const doTipo = new Set((await pecasDosTipos(`gt.item_id IN ${EM_IDS}`, p)).map((x) => x.hipotese))
  const lidas = ordenarHipoteses([
    ...(await hipotesesOnde(`${ALVO_ITEM} IN ${EM_IDS} OR h.passage_id IN (SELECT value FROM json_each($passagens)) OR h.id IN (SELECT value FROM json_each($doTipo))`, {
      ...p,
      $passagens: ids(idsDasPassagens),
      $doTipo: ids([...doTipo]),
    })),
    ...daCssl,
  ])
  // o parágrafo do artigo do usuário que o livro dele repete sai (fica o do livro), com as hipóteses que o do livro também tem
  const trocados = await trocadosPeloLivro(idsDasPassagens)
  const novoDe = new Map([...trocados].flatMap(([novo, antigos]) => antigos.map((a) => [a.trecho, novo] as const)))
  const mesma = (h: (typeof lidas)[number]) => JSON.stringify([h.nivel, h.modalidade, h.termos.map((t) => t.glId).sort()])
  const doNovo = new Set(lidas.filter((h) => h.passagemId !== null && trocados.has(h.passagemId)).map((h) => `${h.passagemId} ${mesma(h)}`))
  const todas = lidas.filter((h) => !(h.passagemId !== null && novoDe.has(h.passagemId) && doNovo.has(`${novoDe.get(h.passagemId)} ${mesma(h)}`)))
  const proprias = todas.filter((h) => daCssl.includes(h) || doTipo.has(h.id) || (h.alvo.itemId !== null && idsDosItens.includes(h.alvo.itemId)))
  const outras = todas.filter((h) => !proprias.includes(h))

  const leituras: Leitura[] = passagens.filter((l) => !novoDe.has(s(l.id)!)).map((l) => {
    const unidade = s(l.id)!
    const doTrecho = termos(l.termos)
    return {
      fonte: fonteDoTrecho(s(l.item_id)!, origemPorItem.get(s(l.item_id)!)!, n(l.page)),
      publicacao: s(l.publication)!,
      itemId: s(l.item_id)!,
      passagemId: unidade,
      texto: s(l.texto),
      original: s(l.text) ?? '',
      // a língua do trecho (`passage.language`); sem ela, a da obra (src/banco/linguas.ts)
      lingua: s(l.language) ? normalizarLingua(l.language) : linguaDaObra(s(l.publication)),
      termos: doTrecho,
      ancoras: ancorasNoTexto(todas, unidade, doTrecho),
      estado: s(l.translation_state) as Leitura['estado'],
      desatualizada: b(l.translation_stale),
      ...(trocados.has(unidade) ? { noArtigo: trocados.get(unidade)!.map((a) => ({ ...a, itens: passagens.filter((x) => s(x.id) === a.trecho).map((x) => s(x.item_id)!) })) } : {}),
    }
  })

  // Ficha: datação, sítio, acervo e medidas (do primeiro item que os tem; a afirmação principal primeiro).
  afirmacoes.sort((x, y) => porItem(x, y) || (n(y.is_primary) ?? 0) - (n(x.is_primary) ?? 0) || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  const primeira = (campo: string) => afirmacoes.find((a) => a.field === campo)
  const achado = primeira('findspot')
  const sitio: SitioDoItem | null =
    achado && n(achado.site_id) !== null
      ? {
          id: `${s(achado.sigla)}-${n(achado.site_id)}`,
          itemId: s(achado.item_id)!,
          nome: s(achado.gl_pt) ?? s(achado.literal_name) ?? s(achado.value)!,
          literal: s(achado.literal_name) ?? s(achado.value)!,
          glId: s(achado.name_entry_id),
          lat: n(achado.lat),
          lon: n(achado.lon),
          certeza: s(achado.certainty) as Certeza,
          contexto: s(afirmacoes.find((a) => a.field === 'context' && a.item_id === achado.item_id)?.value),
          // decisão 90.1: o achado «do texto»; o tirado do crédito não tem trecho (passage_id null)
          doTexto: achado.reason === 'do_texto',
          trechoId: achado.reason === 'do_texto' ? s(achado.passage_id) : null,
          paragrafo: achado.reason === 'do_texto' ? numeroDoParagrafo(s(achado.trecho_locator)) : null,
          ...(achado.reason === 'casa_da_moeda' ? { casaDaMoeda: true as const } : {}),
        }
      : null
  // o achado «do texto» do livro em capítulos: a seção ou a entrada de onde veio (Tarefa 25a da Nunn; `lugarDoAchado`)
  if (achado && sitio?.doTexto && (await livrosEmCapitulos()).has(s(achado.sigla)!)) {
    sitio.emCapitulos = true
    const { lugarDoAchado } = await import('../leitura')
    const lugar = await lugarDoAchado(s(achado.sigla)!, sitio.itemId, sitio.trechoId, s(achado.achado_locator))
    if (lugar) sitio.noCapitulo = lugar
  }
  // a ordem do catálogo (05/12/2026): o material (11) depois da descrição (5); o peso (9) e o estado de conservação (10)
  // logo depois das medidas (6)
  const ordem = (c: number | null) => (c === 11 ? 5.5 : c === 9 ? 6.1 : c === 10 ? 6.2 : (c ?? 0))
  campos.sort((x, y) => porItem(x, y) || ordem(n(x.category)) - ordem(n(y.category)))
  const catalogo: CampoDoCatalogo[] = campos.map((l) => ({
    itemId: s(l.item_id)!,
    categoria: n(l.category)!,
    unidade: s(l.unit_id)!,
    literal: s(l.literal)!,
    texto: s(l.texto),
    lingua: linguaDoId(s(l.item_id)),
    termos: termos(l.termos),
    estado: s(l.translation_state) as CampoDoCatalogo['estado'],
    desatualizada: b(l.translation_stale),
  }))
  const campo = (cat: number) => catalogo.find((c) => c.categoria === cat)
  const dimensoes = primeira('dimensions')
  const medidas =
    campo(6) || dimensoes
      ? {
          texto: campo(6)?.literal ?? null,
          ...(campo(6)?.texto ? { portugues: campo(6)!.texto! } : {}),
          valores: json<{ dim?: unknown; value_cm?: unknown; qualifier?: unknown }[]>(dimensoes?.value, []).map(
            (d): Medida => ({ dim: s(d.dim) ?? '', cm: n(d.value_cm), qualificador: s(d.qualifier) }),
          ),
        }
      : null
  const campo5 = campo(5) ? (campo(5)!.texto ?? campo(5)!.literal) : null
  // nos estudos de outros autores, o campo 5 diz também a gravação e como a peça foi feita (pedido do usuário, 26/12/2026): o título é só o tipo
  const descricao = campo5 !== null && comObjetoNoTipo(m.itens.find((l) => s(l.id) === campo(5)!.itemId)?.publication) ? tipoCurto(campo5) : campo5
  const titulo = (await titulosDasPecas([m.numero])).get(m.numero)

  datacoes.sort((x, y) => porItem(x, y, 'subject_id') || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  const naFonte = new Map(m.porFonte.map((l, i) => [s(l.id)!, i]))
  imagens.sort((x, y) => naFonte.get(s(x.item_id)!)! - naFonte.get(s(y.item_id)!)! || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
  paralelosL.sort((x, y) => porItem(x, y, 'from_id') || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  bib.sort((x, y) => porItem(x, y) || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  gruposL.sort((x, y) => porItem(x, y) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))

  // Remissões: itens citados nos textos do objeto ("cf. 2"), fora o próprio objeto.
  const mencionados = idsDasPassagens.length
    ? await linhasPorPublicacao(
        (esq) => `SELECT DISTINCT item_id FROM ${esq}.passage_item
                  WHERE role = 'mentions' AND passage_id IN ${EM_IDS} AND item_id NOT IN (SELECT value FROM json_each($itens))`,
        { $ids: ids(idsDasPassagens), $itens: p.$ids },
      )
    : []
  const alvosDosParalelos = paralelosL.filter((l) => l.to_type === 'item' && s(l.to_id)).map((l) => s(l.to_id)!)
  const idsMencionados = mencionados.map((l) => s(l.item_id)!)
  const outrosItens = [...new Set([...alvosDosParalelos, ...idsMencionados])]
  const [numerosDeOutros, existentes] = await Promise.all([
    numerosDosItens(outrosItens),
    outrosItens.length ? linhasPorPublicacao(SQL_ITEM, { $ids: ids(outrosItens) }).then(comApelidos) : Promise.resolve([]),
  ])
  const origemDeOutro = new Map(existentes.map((l) => [s(l.id)!, origemDe(l)]))
  const ordenarFonte = await comparadorDeFonte()
  // As que apontam para um item fora do pacote (órfãs) ficam no fim, com número e origem nulos.
  const remissoes: Remissao[] = [
    ...existentes.filter((l) => idsMencionados.includes(s(l.id)!)).sort(ordenarFonte),
    ...idsMencionados.filter((id) => !origemDeOutro.has(id)).map((id): L => ({ id })),
  ].map((l) => {
    const id = s(l.id)!
    return { itemId: id, numero: origemDeOutro.has(id) ? numerosDeOutros.get(id)! : null, origem: origemDeOutro.get(id) ?? null }
  })
  const paralelos: Paralelo[] = paralelosL.map((l) => {
    const alvo = l.to_type === 'external' ? null : s(l.to_id)
    return {
      grau: s(l.degree) as Paralelo['grau'],
      numero: alvo ? (origemDeOutro.has(alvo) ? numerosDeOutros.get(alvo)! : null) : null,
      itemId: alvo,
      externo: s(l.to_external),
      semelhanca: s(l.similarity),
      locator: s(l.locator),
    }
  })

  // Os grupos de cima (nunca uma subcoleção) e «No livro»: cada grupo de cima com a subcoleção do mesmo item, se há.
  const deCima = gruposL.filter((l) => l.parent_id == null)
  const vistosGrupos = new Set<string>()
  const gruposDoObjeto = deCima
    .filter((l) => !vistosGrupos.has(s(l.id)!) && vistosGrupos.add(s(l.id)!))
    .map((l) => ({ id: s(l.id)!, titulo: s(l.titulo)! }))
  const ordemDaObra = new Map(editioPrincepsPrimeiro((await publicacoesAbertas()).map((x) => ({ publication: x.sigla }))).map((x, i) => [x.publication, i]))
  const [emParagrafos, emCapitulos] = await Promise.all([livrosEmParagrafos(), livrosEmCapitulos()])
  const vistosNoLivro = new Set<string>()
  const noLivroComChave: { chave: ChaveDoNoLivro; lugar: NoLivro }[] = []
  for (const l of deCima) {
    const dentro = gruposL.find((x) => x.parent_id === l.id && x.item_id === l.item_id)
    // no dicionário (Figueras 2013), o que diz onde a peça está é o verbete («Madaba»), e não a letra em que ele fica («M»)
    const verbete = dentro && LIVROS_PELOS_NOMES.includes(s(l.publication)!) ? gruposL.find((x) => x.parent_id === dentro.id && x.item_id === l.item_id) : undefined
    const sc = verbete ?? dentro
    const vista = `${s(l.id)}|${s(sc?.id) ?? ''}`
    if (vistosNoLivro.has(vista)) continue
    vistosNoLivro.add(vista)
    const publicacao = s(l.publication)!
    const volume = s(l.volume) ?? ''
    noLivroComChave.push({
      chave: { obra: ordemDaObra.get(publicacao) ?? 99, volume, grupo: n(l.ordinal) ?? 0, subcolecao: sc ? (n(sc.ordinal) ?? 0) : 0 },
      lugar: {
        itemId: s(l.item_id)!,
        publicacao,
        volume,
        periodo: s(l.period_pt),
        grupo: { id: s(l.id)!, titulo: s(l.titulo)!, tituloDe: s(l.title_de)!, numero: s(l.numero), subcolecoes: n(l.subcolecoes) ?? 0 },
        subcolecao: sc ? { id: s(sc.id)!, numero: s(sc.numero) ?? '', titulo: s(sc.titulo)!, tituloDe: s(sc.title_de)!, ...(n(sc.pecas) === 1 ? { soEla: true as const } : {}) } : null,
        emParagrafos: emParagrafos.has(publicacao),
        ...(emCapitulos.has(publicacao) ? { emCapitulos: true as const } : {}),
      },
    })
  }
  const noLivro = noLivroComChave.sort((x, y) => compararNoLivro(x.chave, y.chave)).map((x) => x.lugar)

  const unidosAqui = [...(await objetosUnidos())].filter(([, para]) => para === m.numero).map(([de]) => de)
  return {
    numero: m.numero,
    ...(unidosAqui.length > 0 ? { numerosUnidos: unidosAqui } : {}),
    itens: m.itens.map((l): ItemDaFonte => ({
      id: s(l.id)!,
      publicacao: s(l.publication)!,
      tipo: s(l.kind) as ItemDaFonte['tipo'],
      origem: origemDe(l),
      referencia: referenciaDe(l),
      semFigura: l.kind === 'catalog' && emCapitulos.has(s(l.publication)!) && !imagens.some((im) => s(im.item_id) === s(l.id)),
      ...(emCapitulos.has(s(l.publication)!) ? { emCapitulos: true as const } : {}),
      apelidos: apelidos.get(s(l.id)!) ?? [],
    })),
    origem: origemDe(m.itens[0]!),
    tipo: tipoCurto(descricao),
    descricao,
    ...(titulo ? { titulo } : {}),
    datacoes: datacoes.map(
      (l): Datacao => ({
        itemId: s(l.subject_id)!,
        esquema: s(l.scheme)!,
        periodoDe: s(l.period_from),
        periodoAte: s(l.period_to),
        qualificador: s(l.qualifier),
        anoDe: n(l.year_from),
        anoAte: n(l.year_to),
        aproximada: b(l.approximate),
        certeza: s(l.certainty) as Certeza,
        motivo: s(l.reason),
        cssl: json<[string, string, number][]>(l.cssl, []).map(
          ([codigo, relacao, aprox]): DatacaoCssl => ({ codigo, relacao: relacao as DatacaoCssl['relacao'], aproximada: aprox === 1 }),
        ),
      }),
    ),
    sitio,
    medidas,
    acervo: s(primeira('holding')?.value),
    // Objeto de vários livros: o desenho de traço de maior resolução é a primeira imagem (pedido do usuário, 17/12/2026).
    imagens: desenhoMaiorPrimeiro(imagens.map(imagemDe)),
    leituras: [...leituras, ...(await trechosLidos(idsDosItens, new Set(idsDasPassagens), todas))],
    catalogo,
    hipotesesPorNivel: porNivel(proprias),
    outrasHipoteses: outras,
    relacoes: { paralelos, remissoes },
    bibliografia: bib.map(
      (l): ReferenciaBibliografica => ({
        id: n(l.id)!,
        sigla: s(l.publication) ?? '',
        itemId: s(l.item_id),
        categoria: n(l.category),
        bruto: s(l.raw)!,
        curta: s(l.short_cite),
        paginas: l.pages === null ? null : abreviarReferencia(s(l.pages)!),
        obraId: s(l.bib_entry_id),
        resolvida: l.status === 'resolved',
        resolvidaPor: l.resolved_by === 'auto' || l.resolved_by === 'user' ? l.resolved_by : null,
        chicago: s(l.chicago),
        chicagoHtml: s(l.chicago_html),
        hipoteseId: s(l.hypothesis_id),
        passagemId: s(l.passage_id),
      }),
    ),
    grupos: gruposDoObjeto,
    noLivro,
  }
}
