/** O que a busca avançada filtra e só o pacote de 26/12/2026 em diante traz pronto por objeto (`objeto_filtro`, `objeto_anos`), e os verbetes com faceta. */
import { executar, geracaoDoBanco } from '../cliente'
import { type L, n, s } from './base'

/** O que os livros dizem de um objeto, para os filtros. */
export interface ExtrasDoObjeto {
  material: string[]
  /** Os livros da Bíblia citados nos trechos que falam dele. */
  biblia: string[]
  inscricao: string[]
  /** A língua da inscrição (pedido de 26/12/2026, 20:39); «hebraico ou aramaico» são as duas. */
  lingua: string[]
  /** A escrita dela, que o livro diz (pedido de 27/12/2026, 08:05). */
  escrita: string[]
  imagem: string[]
  anos: [number, number][]
}
export interface Extras {
  porObjeto: ReadonlyMap<string, ExtrasDoObjeto>
  /** O nome de cada material, na língua do app. */
  materiais: ReadonlyMap<string, string>
  /** O nome de cada língua das inscrições. */
  linguas: ReadonlyMap<string, string>
  /** O nome de cada escrita. */
  escritas: ReadonlyMap<string, string>
}

let guardado: { motor: number; extras: Promise<Extras> } | null = null

/** Os extras de todos os objetos (uma leitura por pacote aberto); vazio num pacote sem as tabelas. */
export function extrasDosObjetos(): Promise<Extras> {
  const motor = geracaoDoBanco()
  if (guardado?.motor !== motor) {
    const entrada = { motor, extras: lerExtras() }
    guardado = entrada
    entrada.extras.catch(() => {
      if (guardado === entrada) guardado = null
    })
  }
  return guardado.extras
}

async function lerExtras(): Promise<Extras> {
  const porObjeto = new Map<string, ExtrasDoObjeto>()
  const materiais = new Map<string, string>()
  const linguas = new Map<string, string>()
  const escritas = new Map<string, string>()
  const tabelas = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name IN ('objeto_filtro', 'filtro_valor', 'objeto_anos')`)
  if (n(tabelas[0]?.n) !== 3) return { porObjeto, materiais, linguas, escritas }
  const [valores, anos, nomes] = await Promise.all([
    executar<L>(`SELECT objeto, chave, valor FROM main.objeto_filtro`),
    executar<L>(`SELECT objeto, de, ate FROM main.objeto_anos`),
    executar<L>(`SELECT chave, valor, rotulo FROM main.filtro_valor WHERE chave IN ('material', 'lingua', 'escrita') ORDER BY ordem`),
  ])
  const de = (objeto: string) => {
    let e = porObjeto.get(objeto)
    if (!e) porObjeto.set(objeto, (e = { material: [], biblia: [], inscricao: [], lingua: [], escrita: [], imagem: [], anos: [] }))
    return e
  }
  for (const l of valores) {
    const chave = s(l.chave)
    if (chave === 'material' || chave === 'biblia' || chave === 'inscricao' || chave === 'lingua' || chave === 'escrita' || chave === 'imagem') de(s(l.objeto)!)[chave].push(s(l.valor)!)
  }
  for (const l of anos) de(s(l.objeto)!).anos.push([n(l.de)!, n(l.ate)!])
  for (const l of nomes) (s(l.chave) === 'lingua' ? linguas : s(l.chave) === 'escrita' ? escritas : materiais).set(s(l.valor)!, s(l.rotulo)!)
  return { porObjeto, materiais, linguas, escritas }
}

export interface VerbeteComFaceta {
  id: string
  pt: string
  /** As outras formas, para achar pelo nome. */
  outras: string
  pai: string | null
  faceta: string | null
}

/** Os verbetes do pacote (os conceitos e os nomes de seres), com o pai e a faceta, para escolher um motivo. */
export async function verbetesParaEscolher(): Promise<VerbeteComFaceta[]> {
  const linhas = await executar<L>(
    `SELECT id, coalesce(pt, pt_text, de, id) AS pt, coalesce(de, '') || ' ' || coalesce(en, '') AS outras, parent_id, facet FROM main.glossary_entry`,
  ).catch((): L[] => [])
  return linhas.map((l) => ({ id: s(l.id)!, pt: s(l.pt)!, outras: s(l.outras) ?? '', pai: s(l.parent_id), faceta: s(l.facet) }))
}

/** Os números de todos os objetos do pacote. */
export async function todosOsNumeros(tabela: string): Promise<string[]> {
  return (await executar<L>(`SELECT id FROM ${tabela} ORDER BY id`)).map((l) => s(l.id)!)
}
