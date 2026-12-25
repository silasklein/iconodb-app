/** Os resumos das peças (os cartões) e os números delas. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { dentroDe, numeroELetra, type PecaDoIntervalo, semRepetir } from '../../item/intervalos'
import { PUBLICACOES_SKC } from '../../leitura/rotulos'
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { executar, publicacoesAbertas } from '../cliente'
import { numeroDoParagrafo } from '../paragrafos'
import type { ModoDeExibicao, Numero, ObjetoResumo } from '../tipos'
import {
  comApelidos,
  comparadorDeFonte,
  EM_IDS,
  ids,
  json,
  type L,
  linhasPorPublicacao,
  livrosEmCapitulos,
  n,
  origemDe,
  primeiraFrase,
  s,
  temTabelaDaCssl,
  tipoCurto,
  titulosDasPecas,
} from './base'
import { itensDeAgora, PREFIXO_DO_ITEM_DA_CSSL, resumosDaCssl } from './cssl'


/** A miniatura (caminho no pacote) de uma imagem dos livros, pelo id; null se nenhum livro aberto a tem (a capa da ordem escolhida). */
export async function miniaturaDaImagemDoLivro(id: string): Promise<string | null> {
  const [l] = await linhasPorPublicacao((esq) => `SELECT thumb_path FROM ${esq}.image WHERE id = $id`, { $id: id })
  return l ? s(l.thumb_path) : null
}

/** A miniatura e o modo de exibição de uma imagem do pacote (de um livro ou da CSSL), pelo id; null se nenhum a tem. */
export async function imagemDoPacotePeloId(id: string): Promise<{ miniatura: string; modo: ModoDeExibicao | null } | null> {
  const daCssl = id.startsWith('CSSL-')
  if (daCssl && !(await temTabelaDaCssl('cssl_imagem'))) return null
  const [l] = daCssl
    ? await executar<L>(`SELECT thumb_path, display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem WHERE id = $id`, { $id: id })
    : await linhasPorPublicacao((esq) => `SELECT thumb_path, display_mode FROM ${esq}.image WHERE id = $id`, { $id: id })
  const miniatura = l ? s(l.thumb_path) : null
  return miniatura ? { miniatura, modo: s(l!.display_mode) as ModoDeExibicao | null } : null
}

/** Item → número do objeto (o próprio id quando o item ainda não tem número). */
export async function numerosDosItens(itens: readonly string[]): Promise<Map<string, Numero>> {
  const mapa = new Map<string, Numero>(itens.map((i) => [i, i]))
  if (itens.length === 0) return mapa
  const deAgora = await itensDeAgora(itens)
  if (itens.some((i) => deAgora.get(i) !== i)) {
    const numeros = await numerosDosItens([...new Set(deAgora.values())])
    return new Map(itens.map((i) => [i, numeros.get(deAgora.get(i)!)!]))
  }
  const linhas = await executar<L>(`SELECT item_id, object_id FROM main.object_member WHERE item_id IN ${EM_IDS}`, { $ids: ids(itens) })
  for (const l of linhas) mapa.set(s(l.item_id)!, s(l.object_id)!)
  // as peças só da CSSL: o número da ligação do item `CSSL-<uuid>`
  const daCssl = itens.filter((i) => i.startsWith(PREFIXO_DO_ITEM_DA_CSSL))
  if (daCssl.length > 0 && (await temTabelaDaCssl('cssl_ligacao'))) {
    const ls = await executar<L>(`SELECT item_id, objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN ${EM_IDS} AND objeto IS NOT NULL`, { $ids: ids(daCssl) })
    for (const l of ls) mapa.set(s(l.item_id)!, s(l.objeto)!)
  }
  return mapa
}

/**
 * As peças de um intervalo de que só se conhecem as pontas (a CSSL cita «Schroer 2008: Nr. 275–276», e o banco liga cada número à
 * sua peça): a publicação em que as duas têm esses números, e as peças dela entre um e outro, na ordem do livro. No Corpus,
 * os registros do mesmo sítio («Azor No. 6–8»). Sem publicação comum, só as pontas.
 */
export async function pecasEntre(de: PecaDoIntervalo, ate: PecaDoIntervalo): Promise<PecaDoIntervalo[]> {
  const pontas = de.objeto === ate.objeto ? [de] : [de, ate]
  const numero = (r: string) => numeroELetra(/(\d+\s*[a-z]?)\D*$/iu.exec(r)?.[1]?.replace(/\s/g, '') ?? '')
  const a = numero(de.rotulo)
  const b = numero(ate.rotulo)
  if (!a || !b || b[0] < a[0] || b[0] - a[0] > 500) return pontas
  const membros = await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids([de.objeto, ate.objeto]) })
  const doDe = new Set(membros.filter((l) => l.object_id === de.objeto).map((l) => s(l.item_id)!))
  const doAte = new Set(membros.filter((l) => l.object_id === ate.objeto).map((l) => s(l.item_id)!))
  for (const p of await publicacoesAbertas()) {
    const ls = await executar<L>(`SELECT id, number, suffix FROM ${p.esquema}.item WHERE kind != 'intro_figure' AND number BETWEEN $a AND $b ORDER BY number, suffix, id`, { $a: a[0], $b: b[0] })
    const x = (l: L): [number, string] => [n(l.number)!, s(l.suffix) ?? '']
    const eAPonta = (l: L, itens: ReadonlySet<string>, p: readonly [number, string]) => itens.has(s(l.id)!) && x(l)[0] === p[0]
    if (!ls.some((l) => eAPonta(l, doDe, a)) || !ls.some((l) => eAPonta(l, doAte, b))) continue
    const dentro = ls.filter((l) => dentroDe(x(l), a, b))
    const objetos = await numerosDosItens(dentro.map((l) => s(l.id)!))
    return semRepetir(dentro.map((l) => ({ objeto: objetos.get(s(l.id)!)!, rotulo: `${x(l)[0]}${x(l)[1]}` })))
  }
  if (await temTabelaDaCssl('cssl_registro')) {
    const pares = await executar<L>(
      `SELECT DISTINCT r.identificador, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid WHERE g.objeto IN ${EM_IDS}`,
      { $ids: ids([de.objeto, ate.objeto]) },
    )
    const nome = (l: L) => /^(.*?)\s*(\d+)([a-z]?)$/iu.exec(s(l.identificador) ?? '')
    const sitios = pares.filter((l) => l.objeto === de.objeto && Number(nome(l)?.[2]) === a[0]).map((l) => nome(l)![1]!)
    const sitio = pares.find((l) => l.objeto === ate.objeto && Number(nome(l)?.[2]) === b[0] && sitios.includes(nome(l)![1]!))
    if (sitio) {
      const prefixo = nome(sitio)![1]!
      const nomes = Array.from({ length: b[0] - a[0] + 1 }, (_, i) => `${prefixo} ${a[0] + i}`)
      const ls = await executar<L>(
        `SELECT r.identificador, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_registro r JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid WHERE r.identificador IN ${EM_IDS} AND g.objeto IS NOT NULL`,
        { $ids: ids(nomes) },
      )
      const objeto = new Map(ls.map((l) => [s(l.identificador)!, s(l.objeto)!]))
      const achadas = semRepetir(nomes.flatMap((x) => (objeto.has(x) ? [{ objeto: objeto.get(x)!, rotulo: x }] : [])))
      if (achadas.length > 1) return achadas
    }
  }
  return pontas
}

export const SQL_ITEM = (esq: string) => `
  SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume
  FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
  WHERE i.id IN ${EM_IDS}`

const SQL_RESUMO = (esq: string, sigla: string) => `
  SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume,
    coalesce(r.texto, cf.literal) AS campo5,
    -- o achado primário numa subconsulta só (revisão da Tarefa 23, M4): o nome do sítio, o id e, quando veio do texto, o trecho,
    -- o locator e a publicação; antes eram três cópias da mesma subconsulta, que podiam divergir. Por último, o localizador da
    -- afirmação («<item>#3»: a linha do achado da entrada do livro em capítulos; Tarefa 25a da Nunn)
    (SELECT json_array(coalesce(g.pt, st.literal_name), '${sigla}-' || st.id, a.reason, a.passage_id, pa.locator, coalesce(a.publication, '${sigla}'), a.locator)
       FROM ${esq}.assertion a
       JOIN ${esq}.site st ON st.id = a.site_id
       LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
       LEFT JOIN ${esq}.passage pa ON pa.id = a.passage_id
     WHERE a.subject_type = 'item' AND a.subject_id = i.id AND a.field = 'findspot'
     ORDER BY a.is_primary DESC, a.id LIMIT 1) AS achado,
    im.thumb_path, im.display_mode
  FROM ${esq}.item i
  LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
  LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = i.id || '#5'
  LEFT JOIN ${esq}.catalog_field cf ON cf.item_id = i.id AND cf.category = 5
  LEFT JOIN ${esq}.image im ON im.id = (SELECT id FROM ${esq}.image WHERE item_id = i.id ORDER BY ordinal LIMIT 1)
  WHERE i.id IN ${EM_IDS}`

/**
 * O resumo cuja miniatura é de um item do GGG ou do GGIG e cujo objeto tem imagem na CSSL passa a mostrar a primeira imagem
 * da CSSL (o desenho, na ordem dela), como a página da peça (src/cssl/ordem.ts). Sem a CSSL no pacote, nada muda.
 */
async function miniaturaDaCsslNoLugarDoGgg(resumos: ObjetoResumo[], linhas: readonly L[]): Promise<void> {
  const publicacao = new Map(linhas.map((l) => [s(l.id)!, s(l.publication)]))
  const doGgg = resumos.filter((r) => /^GGI?G$/.test(publicacao.get(r.itemId) ?? ''))
  if (doGgg.length === 0) return
  const [anexado] = await executar<L>(`SELECT count(*) AS n FROM pragma_database_list WHERE name = '${ESQUEMA_DA_CSSL}'`)
  if (!n(anexado?.n)) return
  const [tabela] = await executar<L>(`SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'cssl_imagem'`)
  if (!n(tabela?.n)) return
  const linhasDaCssl = await executar<L>(
    `SELECT g.objeto AS objeto,
            (SELECT thumb_path FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = g.uuid ORDER BY ordinal LIMIT 1) AS miniatura,
            (SELECT display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = g.uuid ORDER BY ordinal LIMIT 1) AS modo
       FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g
      WHERE g.objeto IN ${EM_IDS}
      ORDER BY g.objeto, g.uuid`,
    { $ids: ids(doGgg.map((r) => r.numero)) },
  )
  const primeira = new Map<string, { miniatura: string; modo: ModoDeExibicao | null }>()
  for (const l of linhasDaCssl) {
    const objeto = s(l.objeto)
    const miniatura = s(l.miniatura)
    if (objeto && miniatura && !primeira.has(objeto)) primeira.set(objeto, { miniatura, modo: s(l.modo) as ModoDeExibicao | null })
  }
  for (const r of doGgg) {
    const c = primeira.get(r.numero)
    if (c) {
      r.miniatura = c.miniatura
      r.display_mode = c.modo
    }
  }
}

/**
 * A peça que o usuário leu numa publicação dele mostra, nos cartões, o desenho a traço do artigo, como a página da peça (regra
 * dele de 23/12/2026; src/cssl/ordem.ts). Sem as publicações no pacote, ou sem desenho, nada muda.
 */
async function miniaturaDasMinhasPublicacoes(resumos: ObjetoResumo[]): Promise<void> {
  const pub = resumos.length > 0 ? (await publicacoesAbertas()).find((p) => p.sigla === PUBLICACOES_SKC) : undefined
  if (!pub) return
  const linhas = await executar<L>(
    `SELECT om.object_id AS objeto, im.thumb_path AS miniatura FROM main.object_member om
       JOIN ${pub.esquema}.image im ON im.item_id = om.item_id AND im.ordinal = 1 AND im.display_mode = 'traco'
      WHERE om.publication = $sigla AND om.object_id IN ${EM_IDS} ORDER BY om.item_id`,
    { $sigla: PUBLICACOES_SKC, $ids: ids(resumos.map((r) => r.numero)) },
  )
  const desenho = new Map([...linhas].reverse().map((l) => [s(l.objeto)!, s(l.miniatura)!]))
  for (const r of resumos) {
    const m = desenho.get(r.numero)
    if (m) {
      r.miniatura = m
      r.display_mode = 'traco'
    }
  }
}

/**
 * O artigo do usuário não diz o tipo da peça que outro livro ou a CSSL já descrevem: o cartão leva o deles, como a página da peça
 * (SKC 3, 24/12/2026). Os livros antes; sem nenhum, a CSSL.
 */
async function tipoDeOutraFonte(resumos: ObjetoResumo[]): Promise<void> {
  const sem = resumos.filter((r) => r.tipo === null && r.itemId.startsWith(`${PUBLICACOES_SKC}-`))
  if (sem.length === 0) return
  const achados = new Map<string, string>()
  const guardar = (numero: string | null, tipo: string | null) => {
    if (numero && tipo && !achados.has(numero)) achados.set(numero, tipo)
  }
  const $ids = ids(sem.map((r) => r.numero))
  const doLivro = await linhasPorPublicacao(
    (esq) => `SELECT om.object_id AS objeto, coalesce(r.texto, cf.literal) AS campo5 FROM main.object_member om
       JOIN ${esq}.catalog_field cf ON cf.item_id = om.item_id AND cf.category = 5
       LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = om.item_id || '#5'
      WHERE om.object_id IN ${EM_IDS}`,
    { $ids },
  )
  for (const l of doLivro) guardar(s(l.objeto), tipoCurto(s(l.campo5)))
  if (await temTabelaDaCssl('cssl_texto_pt'))
    for (const l of await executar<L>(
      `SELECT g.objeto AS objeto, coalesce(t.texto, r.objeto) AS tipo FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
         LEFT JOIN ${ESQUEMA_DA_CSSL}.cssl_texto_pt t ON t.uuid = r.uuid AND t.campo = 'objeto' WHERE g.objeto IN ${EM_IDS} ORDER BY g.uuid`,
      { $ids },
    ))
      guardar(s(l.objeto), primeiraFrase(s(l.tipo)))
  for (const r of sem) r.tipo = achados.get(r.numero) ?? null
}

/**
 * Resumos dos objetos destes itens, um por objeto (o primeiro item de cada um).
 * `ordem: 'dada'` mantém a ordem da lista; `'fonte'` ordena pela ordem das fontes.
 */
export async function resumosDosItens(itens: readonly string[], ordem: 'dada' | 'fonte'): Promise<ObjetoResumo[]> {
  if (itens.length === 0) return []
  const deAgora = await itensDeAgora(itens)
  itens = [...new Set(itens.map((i) => deAgora.get(i)!))]
  // as peças só da CSSL (item `CSSL-<uuid>`, CSSL inteira): o resumo vem do registro
  if (itens.some((id) => id.startsWith(PREFIXO_DO_ITEM_DA_CSSL))) {
    const daCssl = new Map((await resumosDaCssl(itens.filter((id) => id.startsWith(PREFIXO_DO_ITEM_DA_CSSL)))).map((r) => [r.itemId, r]))
    const doLivro = await resumosDosItens(itens.filter((id) => !id.startsWith(PREFIXO_DO_ITEM_DA_CSSL)), ordem)
    if (ordem === 'fonte') return [...doLivro, ...daCssl.values()]
    const porItem = new Map(doLivro.map((r) => [r.itemId, r]))
    const vistos = new Set<string>()
    return itens.flatMap((id) => {
      const r = daCssl.get(id) ?? porItem.get(id)
      if (!r || vistos.has(r.numero)) return []
      vistos.add(r.numero)
      return [r]
    })
  }
  const linhas = await comApelidos(await linhasPorPublicacao(SQL_RESUMO, { $ids: ids(itens) }))
  if (ordem === 'dada') {
    const posicao = new Map(itens.map((id, i) => [id, i]))
    linhas.sort((x, y) => posicao.get(s(x.id)!)! - posicao.get(s(y.id)!)!)
  } else {
    linhas.sort(await comparadorDeFonte())
  }
  const [numeros, emCapitulos] = await Promise.all([numerosDosItens(linhas.map((l) => s(l.id)!)), livrosEmCapitulos()])
  const titulos = await titulosDasPecas([...new Set(numeros.values())])
  const vistos = new Set<string>()
  const resumos: ObjetoResumo[] = []
  /** O índice do resumo cujo achado «do texto» é de um livro em capítulos → o localizador da afirmação. */
  const noCapitulo = new Map<number, string | null>()
  for (const l of linhas) {
    const numero = numeros.get(s(l.id)!)!
    if (vistos.has(numero)) continue
    vistos.add(numero)
    // [nome, id do sítio, reason, trecho, locator, publicação, localizador da afirmação] do achado primário; null sem achado
    const achado = json<[unknown, unknown, unknown, unknown, unknown, unknown, unknown] | null>(l.achado, null)
    const doTexto = Array.isArray(achado) && achado[2] === 'do_texto' ? achado : null
    resumos.push({
      numero,
      itemId: s(l.id)!,
      origem: origemDe(l),
      tipo: titulos.get(numero) ?? tipoCurto(s(l.campo5)),
      ...(titulos.has(numero) ? { nomeada: true as const } : {}),
      sitio: Array.isArray(achado) ? s(achado[0]) : null,
      sitioId: Array.isArray(achado) ? s(achado[1]) : null,
      miniatura: s(l.thumb_path),
      display_mode: s(l.display_mode) as ModoDeExibicao | null,
      ...(l.kind === 'figura' && !s(l.campo5) ? { figura: origemDe(l) } : {}),
      // o selo que o livro em capítulos descreve só em texto (tela 2 da Nunn): «sem figura no livro» no lugar da miniatura
      ...(l.kind === 'catalog' && !s(l.thumb_path) && emCapitulos.has(s(l.publication)!) ? { semFigura: true as const } : {}),
      ...(doTexto
        ? {
            achadoDoTexto: {
              sigla: s(doTexto[5]) ?? s(l.publication)!,
              trechoId: s(doTexto[3]),
              paragrafo: numeroDoParagrafo(s(doTexto[4])),
              // o livro em capítulos (sem §§; Tarefa 25b): o tirado do crédito fala do texto do capítulo
              ...(emCapitulos.has(s(doTexto[5]) ?? s(l.publication)!) ? { emCapitulos: true as const } : {}),
            },
          }
        : {}),
    })
    if (doTexto && emCapitulos.has(s(doTexto[5]) ?? s(l.publication)!)) noCapitulo.set(resumos.length - 1, s(doTexto[6]))
  }
  await sitioDeOutroMembro(resumos)
  await tipoDeOutraFonte(resumos)
  // a miniatura do GGG cede à da CSSL (regra do usuário de 30/11/2026: as imagens da CSSL substituem as do GGG na peça)
  await miniaturaDaCsslNoLugarDoGgg(resumos, linhas)
  await miniaturaDasMinhasPublicacoes(resumos)
  // o achado «do texto» do livro em capítulos: a seção ou a entrada de onde veio (Tarefa 25a da Nunn; `lugarDoAchado`)
  if (noCapitulo.size > 0) {
    const { lugarDoAchado } = await import('../leitura')
    await Promise.all(
      [...noCapitulo].map(async ([i, localizador]) => {
        const r = resumos[i]!
        const a = r.achadoDoTexto!
        const lugar = await lugarDoAchado(a.sigla, r.itemId, a.trechoId, localizador)
        if (lugar) r.achadoDoTexto = { ...a, noCapitulo: lugar }
      }),
    )
  }
  return resumos
}

const SQL_ACHADO_DO_MEMBRO = (esq: string, sigla: string) => `
  SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume,
    (SELECT json_array(coalesce(g.pt, st.literal_name), '${sigla}-' || st.id)
       FROM ${esq}.assertion a
       JOIN ${esq}.site st ON st.id = a.site_id
       LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
     WHERE a.subject_type = 'item' AND a.subject_id = i.id AND a.field = 'findspot'
     ORDER BY a.is_primary DESC, a.id LIMIT 1) AS achado
  FROM ${esq}.item i
  LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
  WHERE i.id IN ${EM_IDS}`

/**
 * O sítio do objeto quando o item do resumo não o tem e outro item do mesmo objeto tem (relato do usuário de 27/11/2026: o
 * F200318 aparecia «sem sítio» pelo GGG 236, e o IPIAO 1528 dá Ḫ. el-Kōm): o achado do primeiro outro membro, na ordem das
 * fontes. Muda os resumos no lugar; o objeto SKC e o que já tem sítio ficam como estão.
 */
async function sitioDeOutroMembro(resumos: ObjetoResumo[]): Promise<void> {
  const sem = resumos.filter((r) => !r.sitio && !r.skc)
  if (sem.length === 0) return
  const membros = await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids(sem.map((r) => r.numero)) })
  const usados = new Set(sem.map((r) => r.itemId))
  const outros = membros.filter((l) => !usados.has(s(l.item_id)!))
  if (outros.length === 0) return
  const objetoDe = new Map(outros.map((l) => [s(l.item_id)!, s(l.object_id)!]))
  const linhas = await linhasPorPublicacao(SQL_ACHADO_DO_MEMBRO, { $ids: ids([...objetoDe.keys()]) })
  linhas.sort(await comparadorDeFonte())
  const achadoDe = new Map<string, [string | null, string | null]>()
  for (const l of linhas) {
    const achado = json<[unknown, unknown] | null>(l.achado, null)
    const numero = objetoDe.get(s(l.id)!)
    if (!numero || !Array.isArray(achado) || achadoDe.has(numero)) continue
    achadoDe.set(numero, [s(achado[0]), s(achado[1])])
  }
  for (const r of sem) {
    const a = achadoDe.get(r.numero)
    if (a) {
      r.sitio = a[0]
      r.sitioId = a[1]
    }
  }
}

/**
 * Os resumos dos objetos com estes números (`CA00001`), na ordem pedida, um por objeto (o do primeiro item dele).
 * O número que o pacote não tem fica de fora.
 */
export async function resumosDosObjetos(numeros: readonly string[]): Promise<ObjetoResumo[]> {
  const unicos = [...new Set(numeros)]
  if (unicos.length === 0) return []
  const membrosL = await executar<L>(`SELECT object_id, min(item_id) AS item_id FROM main.object_member WHERE object_id IN ${EM_IDS} GROUP BY object_id`, { $ids: ids(unicos) })
  const itemDe = new Map(membrosL.map((l) => [s(l.object_id)!, s(l.item_id)!]))
  // as peças só da CSSL (item `CSSL-<uuid>`)
  const faltam = unicos.filter((x) => !itemDe.has(x))
  if (faltam.length > 0 && (await temTabelaDaCssl('cssl_ligacao'))) {
    const daCssl = await executar<L>(
      `SELECT objeto, min(item_id) AS item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id LIKE 'CSSL-%' AND objeto IN ${EM_IDS} GROUP BY objeto`,
      { $ids: ids(faltam) },
    )
    for (const l of daCssl) itemDe.set(s(l.objeto)!, s(l.item_id)!)
  }
  const resumos = await resumosDosItens([...itemDe.values()], 'dada')
  const porNumero = new Map(resumos.map((r) => [r.numero, r]))
  return unicos.flatMap((numero) => porNumero.get(numero) ?? [])
}
