/** Os sítios, as classes dos objetos e as contagens por período. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import type { CodigoDePeriodo } from '../../objetos-skc/numeracao'
import { tradicaoValida } from '../../sitios/modelo'
import { periodoDoNumero, type PorPeriodo, somar } from '../../sitios/periodos'
import type { GrafiaDoPacote, ParSugerido } from '../../sitios/resolucao'
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { classeDaForma } from '../formas'
import { formasDosObjetos } from './formas'
import { type Classe, classeDaCssl, classeDaSerie, classeDoCodigo } from '../classes'
import { executar, geracaoDoBanco, publicacoesAbertas } from '../cliente'
import type { Numero, ObjetoResumo, Sitio, SitioResumo } from '../tipos'
import { doEsquema, EM_IDS, type L, linhasPorPublicacao, livrosEmCapitulos, n, s, temTabelaDaCssl } from './base'
import { itensDosSitiosDaCssl, PREFIXO_DO_SITIO_DA_CSSL, RE_SITIO_DA_CSSL, sitiosDaCssl } from './cssl'
import { SQL_FORA_AS_ABBILDUNGEN } from './grupos'
import { numerosDosItens, resumosDosItens } from './resumos'


/**
 * Os redirecionamentos do pacote (Tarefa 16; `redirecionamento` do comum.sqlite, schema 6): o verbete ou o sítio que a pessoa
 * criou e o pipeline publicou com um id do livro. Um pacote do schema 5 não tem a tabela: nenhum. `verbeteExiste`: o destino
 * é um verbete do pacote (m7; o de um sítio quem confere é src/pacote/redirecionamentos.ts, pela lista dos sítios).
 * `obraExiste` (pacote 10, `tipo 'obra'`): o destino é uma obra do pacote (`bib_entry`).
 */
export async function redirecionamentos(): Promise<
  { de: string; para: string; tipo: string; verbeteExiste: boolean; obraExiste: boolean; criado: boolean; origemNoGlossario: boolean }[]
> {
  const [t] = await executar<L>("SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'redirecionamento'")
  if (!n(t?.n)) return []
  // `criado` (decisão 50; revisão 2 da Tarefa 16): o destino foi criado do registro do usuário. Uma tabela sem a coluna
  // (a da revisão 1, nunca publicada) conta como 0: a página do livro não diz «veio de você».
  const [c] = await executar<L>("SELECT count(*) AS n FROM pragma_table_info('redirecionamento', 'main') WHERE name = 'criado'")
  const criado = n(c?.n) ? 'r.criado' : '0'
  const linhas = await executar<L>(
    `SELECT r.de, r.para, r.tipo, ${criado} AS criado, EXISTS (SELECT 1 FROM main.glossary_entry g WHERE g.id = r.para) AS existe,
       EXISTS (SELECT 1 FROM main.bib_entry b WHERE b.id = r.para) AS obra,
       EXISTS (SELECT 1 FROM main.glossary_entry g WHERE g.id = r.de) AS origem
     FROM main.redirecionamento r ORDER BY r.de`,
  )
  // o sítio da CSSL que um livro também tem: uma mescla do pacote (`CSSL-<n>` → `IPIAO-<n>`…)
  const daCssl = (await sitiosDaCssl())
    .filter((x) => x.alvo)
    .map((x) => ({ de: x.resumo.id, para: x.alvo, tipo: 'sitio', criado: 0, existe: 0, obra: 0, origem: 0 }) as L)
  return [...linhas, ...daCssl].map((l) => ({
    de: s(l.de) ?? '',
    para: s(l.para) ?? '',
    tipo: s(l.tipo) ?? '',
    verbeteExiste: !!n(l.existe),
    obraExiste: !!n(l.obra),
    criado: n(l.criado) === 1,
    // Etapa 4 (revisão do branch, I2): o verbete unido a outro sai do glossário; uma origem que o pacote ainda tem não é unida.
    origemNoGlossario: !!n(l.origem),
  }))
}

/** A tabela existe no comum.sqlite? (As do schema 8 faltam num pacote 5–7: quem lê dá a lista vazia, F11.) Uma vez por pacote. */
export function tabelaDoComum(nome: string): Promise<boolean> {
  return doEsquema(`comum|${nome}`, async () => {
    const [t] = await executar<L>("SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = $nome", { $nome: nome })
    return !!n(t?.n)
  })
}

/** As partes dos sítios gravadas pelo processamento (`sitio_parte`, schema 8): parte → todo. [] num pacote 5–7. */
export async function partesDoPacote(): Promise<{ parte: string; todo: string }[]> {
  if (!(await tabelaDoComum('sitio_parte'))) return []
  const linhas = await executar<L>('SELECT parte, todo FROM main.sitio_parte ORDER BY parte')
  return linhas.flatMap((l) => (s(l.parte) && s(l.todo) ? [{ parte: s(l.parte)!, todo: s(l.todo)! }] : []))
}

/**
 * As grafias dos sítios (`sitio_grafia`, schema 8): as dos livros (`origem = 'livro'`, com sigla e página) e as que a pessoa
 * deu e o processamento publicou (`'usuario'`; o app lê as da pessoa só da camada, F12). Uma tradição fora da lista vira
 * null. [] num pacote 5–7.
 */
export async function grafiasDoPacote(): Promise<GrafiaDoPacote[]> {
  if (!(await tabelaDoComum('sitio_grafia'))) return []
  const linhas = await executar<L>('SELECT sitio, texto, tradicao, sigla, pagina, origem FROM main.sitio_grafia ORDER BY rowid')
  return linhas.flatMap((l): GrafiaDoPacote[] => {
    const sitio = s(l.sitio)
    const texto = s(l.texto)
    const origem = s(l.origem)
    if (!sitio || !texto || (origem !== 'livro' && origem !== 'usuario')) return []
    const tradicao = s(l.tradicao)
    return [{ sitio, texto, tradicao: tradicao !== null && tradicaoValida(tradicao) ? tradicao : null, sigla: s(l.sigla), pagina: s(l.pagina), origem }]
  })
}

/** Os pares de sítios que podem ser o mesmo lugar (`sitio_par_sugerido`, schema 8; `a < b`), na ordem do pacote. [] num pacote 5–7. */
export async function paresSugeridos(): Promise<ParSugerido[]> {
  if (!(await tabelaDoComum('sitio_par_sugerido'))) return []
  const linhas = await executar<L>('SELECT a, b, motivo FROM main.sitio_par_sugerido ORDER BY a, b')
  return linhas.flatMap((l): ParSugerido[] => {
    const motivo = s(l.motivo)
    if (!s(l.a) || !s(l.b) || (motivo !== 'coordenada' && motivo !== 'nome' && motivo !== 'variante')) return []
    return [{ a: s(l.a)!, b: s(l.b)!, motivo }]
  })
}

const SQL_SITIO = (esq: string, sigla: string, onde: string, semAbb = false) => `
  SELECT '${sigla}' AS sigla, st.*, g.pt AS gl_pt, g.parent_id AS regiao_id, coalesce(pai.pt, pai.de) AS regiao_nome,
    coalesce(ac.objetos, 0) AS objetos
  FROM ${esq}.site st LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
  LEFT JOIN main.glossary_entry pai ON pai.id = g.parent_id
  LEFT JOIN (${SQL_OBJETOS_POR_SITIO(esq, semAbb)}) ac ON ac.sid = st.id
  WHERE ${onde}`

/**
 * Os objetos de cada sítio (o achado, `findspot`), numa passada só pelas asserções, agrupada por sítio (Tarefa 27). As
 * subconsultas correlacionadas de antes percorriam todas as asserções de item para cada sítio (o índice só servia ao tipo):
 * com a segunda passada do IPIAO, 2 s no navegador para abrir Sítios e o mapa. Os «do texto» não se contam aqui: o cartão do
 * mapa os conta dos objetos carregados, com os das mesclas e o livro de cada um (Tarefa 6, revisão da Tarefa 26, M3).
 */
const SQL_OBJETOS_POR_SITIO = (esq: string, semAbb = false) => `
  SELECT a.site_id AS sid, count(DISTINCT coalesce(om.object_id, a.subject_id)) AS objetos
  FROM ${esq}.assertion a LEFT JOIN main.object_member om ON om.item_id = a.subject_id
  WHERE a.subject_type = 'item' AND a.field = 'findspot' AND a.site_id IS NOT NULL${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb, 'a.subject_id')}
  GROUP BY a.site_id`

/**
 * Os objetos de cada sítio por período (o filtro de período dos Sítios, 29/11/2026): a mesma passada de `SQL_OBJETOS_POR_SITIO`,
 * agrupada também pelas duas letras do número do objeto. O que não é número (o item sem objeto) fica de fora no app.
 */
const SQL_OBJETOS_POR_SITIO_E_PERIODO = (esq: string, sigla: string, semAbb = false) => `
  SELECT '${sigla}' AS sigla, a.site_id AS sid, coalesce(om.object_id, a.subject_id) AS numero
  FROM ${esq}.assertion a LEFT JOIN main.object_member om ON om.item_id = a.subject_id
  WHERE a.subject_type = 'item' AND a.field = 'findspot' AND a.site_id IS NOT NULL${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb, 'a.subject_id')}
  GROUP BY a.site_id, coalesce(om.object_id, a.subject_id)`

/** Para cada sítio do pacote (`<SIGLA>-<n>`), quantos objetos de cada período (cada objeto uma vez por sítio, como `objetos`). */
export async function objetosDosSitiosPorPeriodo(): Promise<PorPeriodo> {
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_OBJETOS_POR_SITIO_E_PERIODO(esq, sigla, capitulos.has(sigla)))
  const mapa = new Map<string, Map<CodigoDePeriodo, number>>()
  for (const l of linhas) somar(mapa, `${s(l.sigla)}-${n(l.sid)}`, periodoDoNumero(s(l.numero) ?? ''))
  if (await temTabelaDaCssl('cssl_sitio')) {
    const daCssl = await executar<L>(
      `SELECT DISTINCT st.numero, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st
         JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.sitio_uuid = st.uuid
         JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid AND g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL`,
    )
    for (const l of daCssl) somar(mapa, `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.numero)}`, periodoDoNumero(s(l.objeto) ?? ''))
  }
  return mapa
}

/**
 * O nome de um sítio como as telas o mostram (auditoria de UI de 04/12/2026, N-2): o mesmo hífen em todos. Os livros usam o
 * hífen inseparável («Bet‑Shean»), a CSSL o comum («Bet-Shemesh»); lado a lado na lista, pareciam grafias diferentes. O
 * literal do livro fica como impresso.
 */
export const nomeDeSitioParaExibir = (nome: string): string => nome.replace(/[\u2010\u2011]/g, '-')

// ---------------------------------------------------------------------------
// A classe do artefato (pedido do usuário de 04/12/2026; src/banco/classes.ts)
// ---------------------------------------------------------------------------

/** A classe de um objeto do pacote e a fonte que a deu (a sigla do livro, «NUNN», ou «CSSL»), para a linha «Classe» da ficha. */
export interface ClasseComFonte {
  classe: Classe
  fonte: string
}

let classes: { motor: number; comFonte: Promise<ReadonlyMap<string, ClasseComFonte>>; mapa: Promise<ReadonlyMap<string, Classe>> } | null = null

function lerClassesGuardadas() {
  const motor = geracaoDoBanco()
  if (classes?.motor !== motor) {
    const comFonte = lerClasses()
    const entrada = { motor, comFonte, mapa: comFonte.then((m) => new Map([...m].map(([numero, c]) => [numero, c.classe]))) }
    classes = entrada
    // Uma falha não fica guardada (a próxima vez lê de novo); quem pediu a recebe por `comFonte` ou por `mapa`, e a outra, que
    // ninguém espera, não sobra como erro sem dono.
    entrada.mapa.catch(() => {
      if (classes === entrada) classes = null
    })
  }
  return classes
}

/**
 * A classe de cada objeto do pacote (número → classe; o que não tem classe fica de fora: «Sem classe»). Na ordem das fontes:
 * o tipo de artefato do livro (`item_vocab`), a série do livro em capítulos, a CSSL. Guardado enquanto o mesmo pacote está aberto.
 */
export function classesDosObjetos(): Promise<ReadonlyMap<string, Classe>> {
  return lerClassesGuardadas().mapa
}

/** A classe que o pacote dá a um objeto e a fonte dela; null: «Sem classe» no pacote. */
export async function classeDoObjetoNoPacote(numero: string): Promise<ClasseComFonte | null> {
  return (await lerClassesGuardadas().comFonte).get(numero) ?? null
}

async function lerClasses(): Promise<ReadonlyMap<string, ClasseComFonte>> {
  const mapa = new Map<string, ClasseComFonte>()
  const guardar = (numero: string | null, c: Classe | null, fonte: string) => {
    if (numero && c && !mapa.has(numero)) mapa.set(numero, { classe: c, fonte })
  }
  // 1. o tipo de artefato do livro (o primeiro do item, pela certeza)
  // um livro por vez: o que não tem a tabela (a tradução, um pacote antigo) não derruba os outros
  const vocab = (
    await Promise.all(
      (await publicacoesAbertas()).map((p) =>
        executar<L>(
          `SELECT om.object_id AS numero, iv.code AS codigo, '${p.sigla}' AS sigla FROM ${p.esquema}.item_vocab iv JOIN main.object_member om ON om.item_id = iv.item_id
            WHERE iv.list = 'artifact_type' ORDER BY om.object_id, iv.certainty DESC`,
        ).catch((): L[] => []),
      ),
    )
  ).flat()
  for (const l of vocab) guardar(s(l.numero), classeDoCodigo(s(l.codigo) ?? ''), s(l.sigla) ?? '')
  // 2. a série do livro em capítulos (a Nunn)
  const capitulos = await livrosEmCapitulos()
  const pubs = (await publicacoesAbertas()).filter((p) => capitulos.has(p.sigla))
  const series = pubs.length
    ? await executar<L>(
        pubs
          .map((p) => `SELECT om.object_id AS numero, i.series AS serie, i.heading_path AS caminho, '${p.sigla}' AS sigla FROM ${p.esquema}.item i JOIN main.object_member om ON om.item_id = i.id WHERE i.series IS NOT NULL AND i.series != ''`)
          .join(' UNION ALL '),
      ).catch((): L[] => [])
    : []
  // a bula e a alça que a Nunn põe entre os selos são impressões: o campo do tipo diz a forma («Tonbulle»)
  const formas = await formasDosObjetos()
  for (const l of series) {
    const forma = formas.doObjeto.get(s(l.numero) ?? '')
    guardar(s(l.numero), (forma?.fonte === s(l.sigla) ? classeDaForma(formas.arvore, forma!.forma) : null) ?? classeDaSerie(s(l.serie) ?? '', s(l.caminho)), s(l.sigla) ?? '')
  }
  // 3. a CSSL
  if (await temTabelaDaCssl('cssl_ligacao')) {
    const daCssl = await executar<L>(
      `SELECT g.objeto AS numero, r.objeto AS texto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
        WHERE g.objeto IS NOT NULL ORDER BY g.objeto, r.identificador`,
    )
    for (const l of daCssl) guardar(s(l.numero), classeDaCssl(s(l.texto)), 'CSSL')
  }
  // 4. o marfim (05/12/2026): o objeto de marfim que ficou sem classe, pelo material no campo 5 ou 11
  const deMarfim = (
    await Promise.all(
      (await publicacoesAbertas()).map((p) =>
        executar<L>(
          `SELECT DISTINCT om.object_id AS numero, '${p.sigla}' AS sigla FROM ${p.esquema}.catalog_field cf JOIN main.object_member om ON om.item_id = cf.item_id
            WHERE cf.category IN (5, 11) AND (cf.literal LIKE '%elfenbein%' OR cf.literal LIKE '%ivory%' OR cf.literal LIKE '%marfim%')`,
        ).catch((): L[] => []),
      ),
    )
  ).flat()
  for (const l of deMarfim) {
    const numero = s(l.numero)
    if (!numero) continue
    if (!mapa.has(numero)) mapa.set(numero, { classe: 'marfim', fonte: s(l.sigla) ?? '' })
  }
  return mapa
}

/** Os pares sítio → objeto do pacote (cada objeto uma vez por sítio; os da CSSL em `CSSL-<n>`), para o filtro por classe do mapa. */
export async function objetosDoPacotePorSitio(): Promise<{ sitio: string; numero: string }[]> {
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_OBJETOS_POR_SITIO_E_PERIODO(esq, sigla, capitulos.has(sigla)))
  const pares = linhas.map((l) => ({ sitio: `${s(l.sigla)}-${n(l.sid)}`, numero: s(l.numero) ?? '' }))
  if (await temTabelaDaCssl('cssl_sitio')) {
    const daCssl = await executar<L>(
      `SELECT DISTINCT st.numero, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st
         JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.sitio_uuid = st.uuid
         JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid AND g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL`,
    )
    for (const l of daCssl) pares.push({ sitio: `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.numero)}`, numero: s(l.objeto) ?? '' })
  }
  return pares.filter((p) => p.numero !== '')
}

function sitioResumoDe(l: L): SitioResumo {
  return {
    id: `${s(l.sigla)}-${n(l.id)}`,
    nome: nomeDeSitioParaExibir(s(l.gl_pt) ?? s(l.literal_name)!),
    literal: s(l.literal_name)!,
    glId: s(l.name_entry_id),
    lat: n(l.lat),
    lon: n(l.lon),
    regiao: s(l.regiao_id) ? { id: s(l.regiao_id)!, nome: s(l.regiao_nome) ?? s(l.regiao_id)! } : null,
    objetos: n(l.objetos) ?? 0,
    aproximada: /^aproximada:/.test(s(l.coord_note) ?? ''),
  }
}

/** Os sítios de todas as publicações, em ordem alfabética. O id é "<SIGLA>-<n>". */
export async function sitios(): Promise<SitioResumo[]> {
  // a Abb. do livro em capítulos nunca é objeto de um sítio (decisão 106; revisão do branch da Nunn, M4)
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_SITIO(esq, sigla, '1', capitulos.has(sigla)))
  const daCssl = (await sitiosDaCssl()).map((x) => x.resumo)
  return [...linhas.map(sitioResumoDe), ...daCssl].sort((x, y) => x.nome.localeCompare(y.nome, 'pt'))
}

export async function sitio(id: string): Promise<Sitio | null> {
  if (RE_SITIO_DA_CSSL.test(id)) {
    const x = (await sitiosDaCssl()).find((y) => y.resumo.id === id)
    if (!x) return null
    const itens = (await itensDosSitiosDaCssl([id])).get(id) ?? []
    return {
      ...x.resumo,
      gradeRef: null,
      metodo: null,
      fonteDaCoordenada: x.fonte,
      notaDaCoordenada: null,
      nota: null,
      objetos: await resumosDosItens(itens, 'dada'),
    }
  }
  const partes = /^(.+)-(\d+)$/.exec(id)
  const pub = partes && (await publicacoesAbertas()).find((p) => p.sigla === partes[1])
  if (!partes || !pub) return null
  const semAbb = (await livrosEmCapitulos()).has(pub.sigla)
  const [l] = await executar<L>(SQL_SITIO(pub.esquema, pub.sigla, 'st.id = $id', semAbb), { $id: Number(partes[2]) })
  if (!l) return null
  const itens = await executar<L>(
    `SELECT DISTINCT a.subject_id AS item_id FROM ${pub.esquema}.assertion a
     WHERE a.site_id = $id AND a.subject_type = 'item' AND a.field = 'findspot'${SQL_FORA_AS_ABBILDUNGEN(pub.esquema, semAbb, 'a.subject_id')}`,
    { $id: Number(partes[2]) },
  )
  const { id: idDoSitio, nome, literal, glId, lat, lon, regiao } = sitioResumoDe(l)
  return {
    id: idDoSitio,
    nome,
    literal,
    glId,
    lat,
    lon,
    regiao,
    gradeRef: s(l.grid_ref),
    metodo: s(l.coord_method) as Sitio['metodo'],
    fonteDaCoordenada: s(l.coord_source),
    notaDaCoordenada: s(l.coord_note),
    nota: s(l.note),
    objetos: await resumosDosItens(itens.map((x) => s(x.item_id)!), 'fonte'),
  }
}

/**
 * Os objetos do livro achados em cada um destes sítios (`<SIGLA>-<n>`; um `SI-…` ou um id estranho fica vazio), uma consulta
 * por publicação (`site_id IN (…)`). Cada objeto aparece uma vez, no primeiro sítio da lista em que o livro o põe (a lista vem
 * do topo para baixo: o todo, depois as partes; ou o destino, depois os absorvidos). Cada sítio pedido tem a sua entrada, na
 * ordem pedida; os objetos de cada um na ordem das fontes.
 */
export async function objetosDosSitios(idsDosSitios: readonly string[]): Promise<Map<string, ObjetoResumo[]>> {
  const saida = new Map<string, ObjetoResumo[]>(idsDosSitios.map((id) => [id, []]))
  const pubs = await publicacoesAbertas()
  const posicao = new Map<string, number>()
  idsDosSitios.forEach((id, i) => {
    if (!posicao.has(id)) posicao.set(id, i)
  })
  // item → o sítio pedido mais perto do topo em que ele está
  const sitioDoItem = new Map<string, string>()
  const capitulos = await livrosEmCapitulos()
  for (const p of pubs) {
    const numeros = idsDosSitios.flatMap((id) => {
      const partes = /^(.+)-(\d+)$/.exec(id)
      return partes && partes[1] === p.sigla ? [Number(partes[2])] : []
    })
    if (numeros.length === 0) continue
    const linhas = await executar<L>(
      `SELECT DISTINCT a.subject_id AS item_id, a.site_id FROM ${p.esquema}.assertion a
       WHERE a.site_id IN ${EM_IDS} AND a.subject_type = 'item' AND a.field = 'findspot'${SQL_FORA_AS_ABBILDUNGEN(p.esquema, capitulos.has(p.sigla), 'a.subject_id')}`,
      { $ids: JSON.stringify(numeros) },
    )
    for (const l of linhas) {
      const item = s(l.item_id)!
      const sitio = `${p.sigla}-${n(l.site_id)}`
      const atual = sitioDoItem.get(item)
      if (atual === undefined || posicao.get(sitio)! < posicao.get(atual)!) sitioDoItem.set(item, sitio)
    }
  }
  // as peças só da CSSL nos sítios `CSSL-<n>`
  for (const [sitio, itens] of await itensDosSitiosDaCssl(idsDosSitios)) {
    for (const item of itens) {
      const atual = sitioDoItem.get(item)
      if (atual === undefined || posicao.get(sitio)! < posicao.get(atual)!) sitioDoItem.set(item, sitio)
    }
  }
  if (sitioDoItem.size === 0) return saida
  const resumos = await resumosDosItens([...sitioDoItem.keys()], 'fonte')
  // Um objeto de vários itens: vale o sítio mais perto do topo entre os dos itens dele.
  const sitioDoObjeto = new Map<string, string>()
  const numeros = await numerosDosItens([...sitioDoItem.keys()])
  for (const [item, sitio] of sitioDoItem) {
    const numero = numeros.get(item)!
    const atual = sitioDoObjeto.get(numero)
    if (atual === undefined || posicao.get(sitio)! < posicao.get(atual)!) sitioDoObjeto.set(numero, sitio)
  }
  for (const r of resumos) saida.get(sitioDoObjeto.get(r.numero)!)?.push(r)
  return saida
}

/**
 * Os números dos objetos do pacote achados em cada árvore de sítios, na ordem das árvores: o que `objetosDosSitios(arvore)` dá, só
 * os números (`o.numero`), para todas as árvores de uma vez (Tarefa 25b da Nunn): uma consulta por publicação e uma pelos números,
 * em vez das ~85 rodadas de achado, resumo, apelidos e números do pacote real. As árvores podem ter sítios em comum (uma parte
 * com partes é uma árvore e está na do todo): o objeto conta em cada uma em que foi achado.
 */
export async function numerosDosObjetosNasArvores(arvores: readonly (readonly string[])[]): Promise<ReadonlySet<Numero>[]> {
  const pedidos = [...new Set(arvores.flat())]
  const sitiosDoItem = new Map<string, Set<string>>()
  const capitulos = await livrosEmCapitulos()
  for (const p of await publicacoesAbertas()) {
    const numeros = pedidos.flatMap((id) => {
      const partes = /^(.+)-(\d+)$/.exec(id)
      return partes && partes[1] === p.sigla ? [Number(partes[2])] : []
    })
    if (numeros.length === 0) continue
    // o item precisa existir (como no resumo de `objetosDosSitios`)
    const linhas = await executar<L>(
      `SELECT DISTINCT a.subject_id AS item_id, a.site_id FROM ${p.esquema}.assertion a JOIN ${p.esquema}.item i ON i.id = a.subject_id
       WHERE a.site_id IN ${EM_IDS} AND a.subject_type = 'item' AND a.field = 'findspot'${SQL_FORA_AS_ABBILDUNGEN(p.esquema, capitulos.has(p.sigla), 'a.subject_id')}`,
      { $ids: JSON.stringify(numeros) },
    )
    for (const l of linhas) {
      const item = s(l.item_id)!
      const sitios = sitiosDoItem.get(item) ?? new Set<string>()
      sitios.add(`${p.sigla}-${n(l.site_id)}`)
      sitiosDoItem.set(item, sitios)
    }
  }
  for (const [sitio, itens] of await itensDosSitiosDaCssl(pedidos)) {
    for (const item of itens) sitiosDoItem.set(item, (sitiosDoItem.get(item) ?? new Set<string>()).add(sitio))
  }
  const numeros = await numerosDosItens([...sitiosDoItem.keys()])
  return arvores.map((arvore) => {
    const na = new Set(arvore)
    const saida = new Set<Numero>()
    for (const [item, sitios] of sitiosDoItem) if ([...sitios].some((x) => na.has(x))) saida.add(numeros.get(item)!)
    return saida
  })
}
