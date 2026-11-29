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
import { termos as termosDe, type Imagem, type ModoDeExibicao, type Termo } from '../banco/consultas'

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
  objeto: string | null
  contexto: string | null
  datacao: string | null
  acervo: string | null
  bibliografia: string | null
  iconografia: string | null
  /** A língua da descrição iconográfica ('de', 'en'…). */
  lingua: string | null
  pt: Partial<Record<'iconografia' | 'objeto' | 'contexto' | 'datacao' | 'acervo', TextoPt>>
  /**
   * As remissões de cada texto (`cssl_remissao`): os números citados do IPIAO, do GGG, da Nunn e do Corpus que levam à
   * peça do app (ou ao DOI do registro), no original e no português. Posições em UTF-16. Vazio num pacote sem a tabela.
   */
  links: Partial<Record<CampoComLinks, { original: LinkNoTexto[]; pt: LinkNoTexto[] }>>
  ligacoes: LigacaoCssl[]
  imagens: ImagemCssl[]
  /** As obras citadas na bibliografia do registro, com a forma Chicago (vazio num pacote sem `cssl_obra_citada`). */
  obras?: ObraCitadaCssl[]
}

export type CampoComLinks = 'iconografia' | 'objeto' | 'contexto' | 'datacao' | 'acervo' | 'bibliografia'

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
  const [regs, imgs, pts, rems, obras] = await Promise.all([
    executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.cssl_registro WHERE uuid IN ${EM_IDS} ORDER BY identificador`, { $ids }),
    executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.cssl_imagem WHERE uuid IN ${EM_IDS} ORDER BY uuid, ordinal`, { $ids }),
    executar<L>(`SELECT * FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt WHERE uuid IN ${EM_IDS}`, { $ids }),
    remissoesDe(uuids),
    obrasCitadasDe(uuids),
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
    return {
      uuid,
      links,
      identificador: s(r.identificador)!,
      doi: s(r.doi),
      sitio: s(r.sitio) ?? '',
      objeto: s(r.objeto),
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
    }
  })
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
/** A miniatura (caminho no pacote) de uma imagem da CSSL, pelo id; null sem ela (a capa da ordem escolhida). */
export async function miniaturaDaImagemDaCssl(id: string): Promise<string | null> {
  if (!/^CSSL-/.test(id) || !(await temCssl())) return null
  const [l] = await executar<L>(`SELECT thumb_path FROM ${ESQUEMA_DA_CSSL}.cssl_imagem WHERE id = $id`, { $id: id })
  return l ? s(l.thumb_path) : null
}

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
