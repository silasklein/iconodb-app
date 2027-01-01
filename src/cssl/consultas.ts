/**
 * A CSSL no app (Digital Corpus of Stamp Seals from the Southern Levant): o banco `nucleo/cssl.sqlite`, anexado como o
 * esquema `cssl` quando o manifesto o traz (src/banco/arquivos.ts). Sem ele (um pacote mais velho), nada da CSSL aparece.
 *
 * A chave de tudo é o uuid do registro da CSSL; a ligação com os objetos é a tabela `cssl_ligacao` (pela bibliografia da
 * CSSL, no processamento: `iconodb.cssl.ligacoes`). As imagens vêm na ordem da regra do usuário (desenhos primeiro) e o
 * desenho é mostrado como traço, como os desenhos dos livros.
 */
import type { LinkNoTexto } from '../item/trechos'
import { ESQUEMA_DA_CSSL } from '../banco/arquivos'
import { aoReabrir, executar } from '../banco/cliente'
import { separarDoObjeto } from './camposDoObjeto'
import { temTabelaDaCssl, termos as termosDe, type Imagem, type ModoDeExibicao, type Termo } from '../banco/consultas'

export { ESQUEMA_DA_CSSL } from '../banco/arquivos'

type L = Record<string, unknown>
const s = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v))
const n = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : null)
const EM_IDS = '(SELECT value FROM json_each($ids))'

function lista(texto: unknown): string[] {
  if (typeof texto !== 'string') return []
  try {
    const v: unknown = JSON.parse(texto)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

let presenca: Promise<boolean> | null = null
aoReabrir(() => {
  presenca = null
})

/** O pacote aberto tem a CSSL? (guardado enquanto o mesmo pacote está aberto) */
export function temCssl(): Promise<boolean> {
  presenca ??= executar<L>(`SELECT count(*) AS n FROM pragma_database_list WHERE name = '${ESQUEMA_DA_CSSL}'`)
    .then(async ([l]) => {
      if (!n(l?.n)) return false
      const [t] = await executar<L>(`SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'cssl_registro'`)
      return !!n(t?.n)
    })
    .catch(() => false)
  return presenca
}

/** Um campo traduzido: o português renderizado (como `unit_pt_render`), os termos em code points e se está desatualizado. */
export interface TextoPt {
  texto: string
  termos: Termo[]
  desatualizada: boolean
}

export interface LigacaoCssl {
  itemId: string
  objeto: string | null
  /** As obras que citam o registro ("GGG", "GGIG", "IPIAO"…). */
  obras: string[]
  /** As notas da CSSL («Autor 2000: 10–11, No. 1»). */
  notas: string[]
  estado: 'confirmada' | 'a_confirmar'
  motivo: string | null
}

export interface ImagemCssl extends Imagem {
  uuid: string
  vista: string
  tipo: 'desenho' | 'foto'
  /** mm do objeto por pixel da imagem de tela (a escala). */
  mmPorPx: number | null
  licenca: string
  licencaUrl: string
  /** O identificador do registro («Teste-CSSL 7»): a legenda e o texto alternativo dizem de que registro é a imagem. */
  identificador?: string
}

/**
 * Uma obra citada na bibliografia do registro (`cssl_obra_citada`): a obra do app (`bib_id`), a citação curta e a nota como a
 * CSSL as imprime, e a forma Chicago da obra (`bib_entry`), quando o pacote a tem.
 */
export interface ObraCitadaCssl {
  bibId: string
  curta: string
  nota: string | null
  chicago: string | null
  chicagoHtml: string | null
}

export interface RegistroCssl {
  uuid: string
  identificador: string
  doi: string | null
  sitio: string
  /** O sítio no cadastro (`CSSL-<n>`; N-1 de 04/12/2026): a ficha mostra o nome de agora e leva à página dele. */
  sitioId?: string | null
  objeto: string | null
  /** O material, o peso e o estado de conservação, tirados do objeto (`camposDoObjeto`; pedido de 05/12/2026). */
  material?: string | null
  peso?: string | null
  conservacao?: string | null
  contexto: string | null
  datacao: string | null
  acervo: string | null
  bibliografia: string | null
  iconografia: string | null
  /** A língua da descrição iconográfica ('de', 'en'…). */
  lingua: string | null
  pt: Partial<Record<'iconografia' | 'objeto' | 'material' | 'peso' | 'conservacao' | 'contexto' | 'datacao' | 'acervo', TextoPt>>
  /**
   * As remissões de cada texto (`cssl_remissao`): os números citados do IPIAO, do GGG, da Nunn e do Corpus que levam à
   * peça do app (ou ao DOI do registro), no original e no português. Posições em UTF-16. Vazio num pacote sem a tabela.
   */
  links: Partial<Record<CampoComLinks, { original: LinkNoTexto[]; pt: LinkNoTexto[] }>>
  ligacoes: LigacaoCssl[]
  imagens: ImagemCssl[]
  /** As obras citadas na bibliografia do registro, com a forma Chicago (vazio num pacote sem `cssl_obra_citada`). */
  obras?: ObraCitadaCssl[]
  /** As obras citadas nos textos do registro (a descrição, o objeto, o contexto, a datação e o acervo), na ordem do texto (23/12/2026). */
  obrasNoTexto?: ObraCitadaCssl[]
  /** A inscrição e os nomes pessoais dela (camada dos nomes); null sem inscrição ou num pacote sem as tabelas. */
  inscricao?: InscricaoCssl | null
}

/** Uma leitura da inscrição: a da CSSL (principal, alternativa, anterior, recusada) ou a de conferência do PN e do Onomasticon. */
export interface LeituraDaInscricao {
  /** CSSL, PN, ONOM, WSS (Avigad e Sass 1997); SKC na inscrição de um objeto seu. */
  fonte: 'CSSL' | 'PN' | 'ONOM' | 'SKC' | 'WSS'
  estado: string
  /** A transliteração (SBL), exibida em itálico. */
  leitura: string
  he: string | null
  /** Os sinais hieroglíficos (Unicode), só quando a CSSL dá os números de Gardiner (coluna `hieroglifos`, 19/12/2026). */
  hieroglifos?: string | null
  traducao: string | null
  /** As palavras da tradução ligadas ao glossário: parentesco, títulos e nomes (`palavra_na_inscricao`, 23/12/2026), em UTF-16. */
  palavras?: readonly PalavraDaTraducao[]
  autor: string | null
  /** PN e Onomasticon: a referência; WSS: «nº 679 D», o número do corpus e a letra desta impressão. */
  ref: string | null
  /** WSS: a página, quantas impressões do mesmo selo o corpus conta (ele lê o selo, não a peça) e o que ele diz da leitura, do nome e do dono. */
  pagina?: number | null
  impressoes?: number | null
  nota?: { pt: string; original: string } | null
}

export interface PalavraDaTraducao {
  inicio: number
  fim: number
  glId: string
}

/** O elemento teofórico de um nome: o verbete dele («-yhw») e o da divindade a que pertence («JHWH»). */
export interface ElementoDoNome {
  glId: string
  forma: string
  divindade: { id: string; pt: string } | null
  incerto: boolean
}

/** Um nome na inscrição, na ordem dela. */
export interface NomeNaInscricao {
  posicao: number
  /** dono | genitor | avo | conjuge | senhor | indeterminado */
  papel: string
  genero: 'm' | 'f' | null
  /** O verbete do nome; null no fragmento. */
  glId: string | null
  pt: string | null
  he: string | null
  /** A transliteração do nome no verbete (SBL); a `leitura` é a da inscrição. */
  transliteracao: string | null
  leitura: string
  fragmento: boolean
  titulo: string | null
  fontes: string[]
  /** As leituras das outras fontes que divergem; com o verbete do nome, quando o glossário o tem (Avigad e Sass, 01/01/2027). */
  outras: { fonte: string; leitura: string; he: string | null; glId?: string | null; pt?: string | null }[]
  identificacao: { juizo: string; pessoa: string; quote?: string; autor?: string } | null
  /** No nome: o elemento teofórico dele; no fragmento, os elementos à vista. */
  elementos: ElementoDoNome[]
  /** Outras leituras do mesmo nome (os verbetes delas). */
  alternativas: { glId: string; pt: string; he: string | null }[]
  /** As partes do título como verbetes («servo do rei»): achadas pela busca (usuário, 04/12). */
  titulos: { glId: string; pt: string }[]
}

export interface InscricaoCssl {
  leituras: LeituraDaInscricao[]
  nomes: NomeNaInscricao[]
  /** A língua do registro e de onde vem (Avigad e Sass 1997 nº…, a CSSL, o usuário); null num pacote sem a coluna. */
  lingua: string | null
  linguaFonte: string | null
}

export type CampoComLinks = 'iconografia' | 'objeto' | 'material' | 'peso' | 'conservacao' | 'contexto' | 'datacao' | 'acervo' | 'bibliografia'

/** As remissões dos registros, se o banco da CSSL tem a tabela (um pacote anterior não a tem). */
async function remissoesDe(uuids: readonly string[]): Promise<L[]> {
  const [tem] = await executar<L>(
    `SELECT 1 AS tem FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'cssl_remissao'`,
  )
  if (!tem) return []
  return executar<L>(
    `SELECT uuid, campo, versao, inicio, fim, destino, rotulo FROM ${ESQUEMA_DA_CSSL}.cssl_remissao WHERE uuid IN ${EM_IDS} ORDER BY inicio`,
    { $ids: JSON.stringify(uuids) },
  )
}

/** As obras citadas pelos registros, com a forma Chicago, se o banco da CSSL tem a tabela (um pacote anterior não a tem). */
async function obrasCitadasDe(uuids: readonly string[]): Promise<L[]> {
  const [tem] = await executar<L>(
    `SELECT 1 AS tem FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'cssl_obra_citada'`,
  )
  if (!tem) return []
  return executar<L>(
    `SELECT c.uuid, c.bib_id, c.curta, c.nota, b.chicago, b.chicago_html
       FROM ${ESQUEMA_DA_CSSL}.cssl_obra_citada c LEFT JOIN main.bib_entry b ON b.id = c.bib_id
      WHERE c.uuid IN ${EM_IDS} ORDER BY c.uuid, c.rowid`,
    { $ids: JSON.stringify(uuids) },
  )
}

/** As obras a que os textos do registro levam (`cssl_remissao`, fora da bibliografia), uma vez cada, na ordem do texto. */
async function obrasNosTextosDe(uuids: readonly string[]): Promise<L[]> {
  if (!(await temTabelaDaCssl('cssl_remissao'))) return []
  return executar<L>(
    `SELECT x.uuid, x.bib_id, x.curta, NULL AS nota, b.chicago, b.chicago_html
       FROM (SELECT uuid, substr(destino, 7) AS bib_id, substr(rotulo, 6) AS curta,
                    min(CASE campo WHEN 'iconografia' THEN 0 WHEN 'objeto' THEN 1 WHEN 'contexto' THEN 2 WHEN 'datacao' THEN 3 ELSE 4 END * 1000000 + inicio) AS lugar
               FROM ${ESQUEMA_DA_CSSL}.cssl_remissao
              WHERE uuid IN ${EM_IDS} AND versao = 'original' AND campo <> 'bibliografia' AND destino LIKE '/obra/%' GROUP BY uuid, destino) x
       JOIN main.bib_entry b ON b.id = x.bib_id ORDER BY x.uuid, x.lugar`,
    { $ids: JSON.stringify(uuids) },
  )
}

export interface MetaCssl {
  credito: string
  licencaDados: string
  licencaMidia: string
  versao: string
}

function imagemCsslDe(l: L, itemId: string): ImagemCssl {
  return {
    id: s(l.id)!,
    itemId,
    ordinal: n(l.ordinal)!,
    display_mode: s(l.display_mode) as ModoDeExibicao | null,
    tela: s(l.screen_path),
    miniatura: s(l.thumb_path),
    largura: n(l.tela_largura),
    altura: n(l.tela_altura),
    credito: s(l.credito),
    rotacao: null,
    uuid: s(l.uuid)!,
    vista: s(l.vista) ?? '',
    tipo: s(l.tipo) === 'desenho' ? 'desenho' : 'foto',
    mmPorPx: n(l.mm_por_px_tela),
    licenca: s(l.licenca) ?? '',
    licencaUrl: s(l.licenca_url) ?? '',
  }
}

/** O crédito do corpus e as licenças (para o pé da seção e o «Sobre os dados»). */
export async function metaDaCssl(): Promise<MetaCssl | null> {
  if (!(await temCssl())) return null
  const linhas = await executar<L>(`SELECT chave, valor FROM ${ESQUEMA_DA_CSSL}.cssl_meta`)
  const m = new Map(linhas.map((l) => [s(l.chave)!, s(l.valor) ?? '']))
  return { credito: m.get('credito') ?? '', licencaDados: m.get('licenca_dados') ?? '', licencaMidia: m.get('licenca_midia') ?? '', versao: m.get('versao') ?? '' }
}

async function registros(uuids: readonly string[], ligacoes: Map<string, LigacaoCssl[]>): Promise<RegistroCssl[]> {
  if (uuids.length === 0) return []
  const $ids = JSON.stringify(uuids)
  const [regs, imgs, pts, rems, obras, noTexto, insc] = await Promise.all([
    // com o número do sítio no cadastro (`cssl_sitio`; N-1 de 04/12/2026), quando o pacote tem a tabela
    temTabelaDaCssl('cssl_sitio').then((comSitios) =>
      executar<L>(
        `SELECT r.*, ${comSitios ? `(SELECT st.numero FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st WHERE st.uuid = r.sitio_uuid)` : 'NULL'} AS sitio_numero
           FROM ${ESQUEMA_DA_CSSL}.cssl_registro r WHERE r.uuid IN ${EM_IDS} ORDER BY r.identificador`,
        { $ids },
      ),
    ),
    executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.cssl_imagem WHERE uuid IN ${EM_IDS} ORDER BY uuid, ordinal`, { $ids }),
    executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt WHERE uuid IN ${EM_IDS}`, { $ids }),
    remissoesDe(uuids),
    obrasCitadasDe(uuids),
    obrasNosTextosDe(uuids),
    inscricoesDe(uuids),
  ])
  return regs.map((r) => {
    const uuid = s(r.uuid)!
    const lig = ligacoes.get(uuid) ?? []
    const itemId = lig[0]?.itemId ?? ''
    const pt: RegistroCssl['pt'] = {}
    for (const p of pts.filter((x) => x.uuid === uuid)) {
      pt[s(p.campo) as keyof RegistroCssl['pt']] = { texto: s(p.texto) ?? '', termos: termosDe(p.termos), desatualizada: n(p.desatualizada) === 1 }
    }
    const links: RegistroCssl['links'] = {}
    for (const x of rems.filter((y) => y.uuid === uuid)) {
      const campo = s(x.campo) as CampoComLinks
      const versao = s(x.versao) === 'pt' ? 'pt' : 'original'
      const destino = s(x.destino)
      const inicio = n(x.inicio)
      const fim = n(x.fim)
      if (!destino || inicio === null || fim === null || !(destino.startsWith('/') || destino.startsWith('https://'))) continue
      ;(links[campo] ??= { original: [], pt: [] })[versao].push({ inicio, fim, destino, rotulo: s(x.rotulo) ?? destino })
    }
    // o material, o peso e a conservação saem do objeto, no original e no português (com as marcas e as remissões)
    let objeto = s(r.objeto)
    const campos: { material: string | null; peso: string | null; conservacao: string | null } = { material: null, peso: null, conservacao: null }
    if (objeto) {
      const orig = separarDoObjeto({ texto: objeto, termos: [], links: links.objeto?.original ?? [] }, 'original')
      const ptObj = pt.objeto
      const tr = ptObj ? separarDoObjeto({ texto: ptObj.texto, termos: ptObj.termos, links: links.objeto?.pt ?? [] }, 'pt') : null
      objeto = orig.objeto.texto
      for (const c of ['material', 'peso', 'conservacao'] as const) {
        const o = orig[c]
        if (!o) continue
        campos[c] = o.texto
        const p = tr?.[c]
        if (p && ptObj) pt[c] = { texto: p.texto, termos: p.termos, desatualizada: ptObj.desatualizada }
        if (o.links.length || p?.links.length) links[c] = { original: o.links, pt: p?.links ?? [] }
      }
      if (links.objeto) links.objeto = { original: orig.objeto.links, pt: tr ? tr.objeto.links : links.objeto.pt }
      if (ptObj && tr) pt.objeto = { ...ptObj, texto: tr.objeto.texto, termos: tr.objeto.termos }
    }
    return {
      uuid,
      links,
      ...campos,
      identificador: s(r.identificador)!,
      doi: s(r.doi),
      sitio: s(r.sitio) ?? '',
      sitioId: n(r.sitio_numero) !== null ? `CSSL-${n(r.sitio_numero)}` : null,
      objeto,
      contexto: s(r.contexto),
      datacao: s(r.datacao),
      acervo: s(r.acervo),
      bibliografia: s(r.bibliografia),
      iconografia: s(r.iconografia),
      lingua: s(r.iconografia_lingua),
      pt,
      ligacoes: lig,
      imagens: imgs.filter((i) => i.uuid === uuid).map((i) => ({ ...imagemCsslDe(i, itemId), identificador: s(r.identificador)! })),
      obras: obras
        .filter((o) => o.uuid === uuid)
        .map((o) => ({ bibId: s(o.bib_id)!, curta: s(o.curta) ?? '', nota: s(o.nota), chicago: s(o.chicago), chicagoHtml: s(o.chicago_html) })),
      obrasNoTexto: noTexto
        .filter((o) => o.uuid === uuid)
        .map((o) => ({ bibId: s(o.bib_id)!, curta: s(o.curta) ?? '', nota: null, chicago: s(o.chicago), chicagoHtml: s(o.chicago_html) })),
      inscricao: insc.get(uuid) ?? null,
    }
  })
}

let comNomes: Promise<boolean> | null = null
aoReabrir(() => {
  comNomes = null
})

/** O pacote tem a camada dos nomes (`inscricao` no banco da CSSL e `nome_pessoal` no comum)? */
export function temNomes(): Promise<boolean> {
  comNomes ??= temCssl()
    .then(async (tem) => {
      if (!tem) return false
      const [a] = await executar<L>(`SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name IN ('inscricao', 'nome_na_inscricao')`)
      const [b] = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name IN ('nome_pessoal', 'nome_elemento')`)
      return n(a?.n) === 2 && n(b?.n) === 2
    })
    .catch(() => false)
  return comNomes
}

function objeto<T>(texto: unknown): T | null {
  if (typeof texto !== 'string') return null
  try {
    return JSON.parse(texto) as T
  } catch {
    return null
  }
}

/** As inscrições dos registros (camada dos nomes), por uuid; vazio num pacote sem as tabelas. */
export async function inscricoesDe(uuids: readonly string[]): Promise<Map<string, InscricaoCssl>> {
  const saida = new Map<string, InscricaoCssl>()
  if (uuids.length === 0 || !(await temNomes())) return saida
  const $ids = JSON.stringify(uuids)
  const [comPalavras] = await executar<L>(`SELECT 1 AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'palavra_na_inscricao'`)
  const [leituras, nomes, elementos, palavras] = await Promise.all([
    executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.inscricao WHERE uuid IN ${EM_IDS} ORDER BY uuid, ordem`, { $ids }),
    executar<L>(
      `SELECT n.*, g.pt, g.de, g.he, p.transliteracao FROM ${ESQUEMA_DA_CSSL}.nome_na_inscricao n
         LEFT JOIN main.glossary_entry g ON g.id = n.gl_id LEFT JOIN main.nome_pessoal p ON p.gl_id = n.gl_id
        WHERE n.uuid IN ${EM_IDS} ORDER BY n.uuid, n.posicao`,
      { $ids },
    ),
    executar<L>(
      `SELECT e.gl_id, e.elemento_gl, eg.pt AS forma, e.divindade_gl, dg.pt AS divindade_pt, e.incerto FROM main.nome_elemento e
         JOIN main.glossary_entry eg ON eg.id = e.elemento_gl LEFT JOIN main.glossary_entry dg ON dg.id = e.divindade_gl
        WHERE e.gl_id IN (SELECT gl_id FROM ${ESQUEMA_DA_CSSL}.nome_na_inscricao WHERE uuid IN ${EM_IDS} AND gl_id IS NOT NULL)
        ORDER BY e.gl_id, e.posicao DESC`,
      { $ids },
    ),
    comPalavras ? executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.palavra_na_inscricao WHERE uuid IN ${EM_IDS} ORDER BY uuid, ordem, inicio`, { $ids }) : Promise.resolve<L[]>([]),
  ])
  const palavrasDe = new Map<string, PalavraDaTraducao[]>()
  for (const p of palavras) {
    const k = `${s(p.uuid)}|${n(p.ordem)}`
    palavrasDe.set(k, [...(palavrasDe.get(k) ?? []), { inicio: n(p.inicio)!, fim: n(p.fim)!, glId: s(p.gl_id)! }])
  }
  // os verbetes das leituras alternativas e dos elementos à vista nos fragmentos
  const ids = new Set<string>()
  for (const l of nomes) for (const x of [...lista(l.alternativas), ...lista(l.elementos), ...lista(l.titulos)]) ids.add(x)
  const outrasDe = (l: L) => objeto<{ fonte: string; leitura: string; he?: string; gl?: string }[]>(l.outras) ?? []
  for (const l of nomes) for (const o of outrasDe(l)) if (o.gl) ids.add(o.gl)
  const verbetes = new Map(
    (ids.size === 0
      ? []
      : await executar<L>(
          `SELECT g.id, g.pt, g.de, g.he, g.parent_id, p.pt AS pai_pt FROM main.glossary_entry g LEFT JOIN main.glossary_entry p ON p.id = g.parent_id
            WHERE g.id IN ${EM_IDS}`,
          { $ids: JSON.stringify([...ids]) },
        )
    ).map((g) => [s(g.id)!, g] as const),
  )
  const els = new Map<string, ElementoDoNome[]>()
  for (const e of elementos) {
    const d = s(e.divindade_gl)
    els.set(s(e.gl_id)!, [...(els.get(s(e.gl_id)!) ?? []), { glId: s(e.elemento_gl)!, forma: s(e.forma) ?? '', divindade: d ? { id: d, pt: s(e.divindade_pt) ?? d } : null, incerto: n(e.incerto) === 1 }])
  }
  for (const l of leituras) {
    const u = s(l.uuid)!
    const i = saida.get(u) ?? { leituras: [], nomes: [], lingua: null, linguaFonte: null }
    i.lingua ??= s(l.lingua)
    i.linguaFonte ??= s(l.lingua_fonte)
    i.leituras.push({
      fonte: s(l.fonte) as LeituraDaInscricao['fonte'],
      estado: s(l.estado) ?? '',
      leitura: s(l.leitura) ?? '',
      he: s(l.leitura_he),
      hieroglifos: s(l.hieroglifos),
      traducao: s(l.traducao_pt),
      ...(palavrasDe.has(`${u}|${n(l.ordem)}`) ? { palavras: palavrasDe.get(`${u}|${n(l.ordem)}`)! } : {}),
      autor: s(l.autor),
      ref: s(l.ref),
      ...(s(l.fonte) === 'WSS' ? { pagina: n(l.pagina), impressoes: n(l.impressoes), nota: s(l.nota) ? { pt: s(l.nota)!, original: s(l.nota_o) ?? '' } : null } : {}),
    })
    saida.set(u, i)
  }
  for (const l of nomes) {
    const u = s(l.uuid)!
    const i = saida.get(u) ?? { leituras: [], nomes: [], lingua: null, linguaFonte: null }
    const gl = s(l.gl_id)
    const titulo = objeto<{ pt?: string; de?: string }>(l.titulo)
    const genero = s(l.genero)
    i.nomes.push({
      posicao: n(l.posicao) ?? 0,
      papel: s(l.papel) ?? 'indeterminado',
      genero: genero === 'm' || genero === 'f' ? genero : null,
      glId: gl,
      pt: s(l.pt) ?? s(l.de),
      he: s(l.he),
      transliteracao: s(l.transliteracao),
      leitura: s(l.leitura) ?? '',
      fragmento: n(l.fragmento) === 1,
      titulo: titulo?.pt ?? titulo?.de ?? null,
      fontes: lista(l.fontes),
      outras: outrasDe(l).map((o) => {
        const g = o.gl ? verbetes.get(o.gl) : undefined
        return { fonte: o.fonte, leitura: o.leitura, he: o.he ?? null, ...(g ? { glId: o.gl!, pt: s(g.pt) ?? s(g.de) } : {}) }
      }),
      identificacao: objeto<NomeNaInscricao['identificacao']>(l.identificacao),
      elementos: gl
        ? (els.get(gl) ?? [])
        : lista(l.elementos).flatMap((id) => {
            const g = verbetes.get(id)
            if (!g) return []
            const pai = s(g.parent_id)
            return [{ glId: id, forma: s(g.pt) ?? id, divindade: pai ? { id: pai, pt: s(g.pai_pt) ?? pai } : null, incerto: false }]
          }),
      alternativas: lista(l.alternativas).flatMap((id) => {
        const g = verbetes.get(id)
        return g ? [{ glId: id, pt: s(g.pt) ?? s(g.de) ?? id, he: s(g.he) }] : []
      }),
      titulos: lista(l.titulos).flatMap((id) => {
        const g = verbetes.get(id)
        return g ? [{ glId: id, pt: s(g.pt) ?? s(g.de) ?? id }] : []
      }),
    })
    saida.set(u, i)
  }
  return saida
}

function ligacaoDe(l: L): LigacaoCssl {
  return {
    itemId: s(l.item_id)!,
    objeto: s(l.objeto),
    obras: lista(l.obras),
    notas: lista(l.notas),
    estado: s(l.estado) === 'a_confirmar' ? 'a_confirmar' : 'confirmada',
    motivo: s(l.motivo),
  }
}

/** Os registros da CSSL ligados aos itens de um objeto (os itens do objeto de todos os livros). */
export async function csslDosItens(itens: readonly string[]): Promise<RegistroCssl[]> {
  if (itens.length === 0 || !(await temCssl())) return []
  const ligs = await executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN ${EM_IDS} ORDER BY item_id`, { $ids: JSON.stringify(itens) })
  const porUuid = new Map<string, LigacaoCssl[]>()
  for (const l of ligs) {
    const u = s(l.uuid)!
    porUuid.set(u, [...(porUuid.get(u) ?? []), ligacaoDe(l)])
  }
  return registros([...porUuid.keys()], porUuid)
}

/** Uma imagem da CSSL pelo id (`CSSL-<uuid>-<n>`), com o objeto a que o registro se liga e quantas imagens ele tem. */
export async function imagemDaCssl(id: string): Promise<(ImagemCssl & { numero: string; total: number; identificador: string }) | null> {
  if (!/^CSSL-/.test(id) || !(await temCssl())) return null
  const [l] = await executar<L>(
    `SELECT im.*, r.identificador, (SELECT count(*) FROM ${ESQUEMA_DA_CSSL}.cssl_imagem x WHERE x.uuid = im.uuid) AS total,
            (SELECT item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g WHERE g.uuid = im.uuid ORDER BY item_id LIMIT 1) AS item_id,
            (SELECT objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g WHERE g.uuid = im.uuid AND objeto IS NOT NULL ORDER BY item_id LIMIT 1) AS objeto
       FROM ${ESQUEMA_DA_CSSL}.cssl_imagem im JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = im.uuid WHERE im.id = $id`,
    { $id: id },
  )
  if (!l) return null
  const itemId = s(l.item_id) ?? ''
  return { ...imagemCsslDe(l, itemId), numero: s(l.objeto) ?? itemId, total: n(l.total) ?? 1, identificador: s(l.identificador)! }
}

/** O resultado da busca pelo identificador da CSSL ou pelo DOI. */
export interface AchadoCssl {
  uuid: string
  identificador: string
  doi: string | null
  sitio: string
  /** O objeto do IconoDB a que o registro se liga (o primeiro), ou null (só citado num §). */
  objeto: string | null
  miniatura: string | null
  modo: ModoDeExibicao | null
}

/**
 * A busca na CSSL: o identificador («Teste-CSSL 1», «teste-cssl 1», «Teste-CSSL» lista todos) ou o DOI (inteiro ou o fim,
 * «cssl-07255»). Só os registros que o pacote tem (os ligados aos objetos e os citados num §).
 */
export async function buscarNaCssl(texto: string, limite = 50): Promise<AchadoCssl[]> {
  const q = texto.trim().replace(/\s+/g, ' ')
  if (q.length < 2 || !(await temCssl())) return []
  const linhas = await executar<L>(
    `SELECT r.uuid, r.identificador, r.doi, r.sitio,
            (SELECT objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g WHERE g.uuid = r.uuid AND objeto IS NOT NULL ORDER BY item_id LIMIT 1) AS objeto,
            (SELECT thumb_path FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid ORDER BY ordinal LIMIT 1) AS miniatura,
            (SELECT display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid ORDER BY ordinal LIMIT 1) AS modo
       FROM ${ESQUEMA_DA_CSSL}.cssl_registro r
      WHERE lower(r.identificador) = lower($q) OR lower(r.identificador) LIKE lower($prefixo) ESCAPE '\\'
         OR lower(coalesce(r.doi, '')) LIKE lower($fim) ESCAPE '\\'
      ORDER BY lower(r.identificador) = lower($q) DESC, r.sitio, CAST(substr(r.identificador, length(r.sitio) + 2) AS INTEGER), r.identificador
      LIMIT $limite`,
    { $q: q, $prefixo: `${escapar(q)}%`, $fim: `%${escapar(q)}`, $limite: limite },
  )
  return linhas.map((l) => ({
    uuid: s(l.uuid)!,
    identificador: s(l.identificador)!,
    doi: s(l.doi),
    sitio: s(l.sitio) ?? '',
    objeto: s(l.objeto),
    miniatura: s(l.miniatura),
    modo: s(l.modo) as ModoDeExibicao | null,
  }))
}

const escapar = (t: string) => t.replace(/[\\%_]/g, (c) => `\\${c}`)

/** Os objetos (números) com registro na CSSL: o filtro «tem registro na CSSL». */
export async function objetosComCssl(): Promise<Set<string>> {
  if (!(await temCssl())) return new Set()
  const linhas = await executar<L>(`SELECT DISTINCT objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE objeto IS NOT NULL`)
  return new Set(linhas.map((l) => s(l.objeto)!))
}
