/** PROTÓTIPO: as passagens bíblicas que os livros citam (`passagem_biblica`). */
import { rotuloDoLivro } from '../leitura/rotulos'
import { executar } from './cliente'
import { EM_IDS, ids, type L, linhasPorPublicacao, n, s } from './consultas/base'
import { livrosEmParagrafos } from './consultas/paragrafos'
import { resumosDosItens } from './consultas/resumos'
import { rotaDoTrecho } from './leitura'
import { caminhoDoParagrafo, numeroDoParagrafo } from './paragrafos'
import type { ObjetoResumo } from './tipos'

export const PARTES: { nome: string; livros: string[] }[] = [
  { nome: 'Pentateuco', livros: 'Gn Êx Lv Nm Dt'.split(' ') },
  { nome: 'Livros históricos', livros: 'Js Jz Rt 1Sm 2Sm 1Rs 2Rs 1Cr 2Cr Ed Ne Et'.split(' ') },
  { nome: 'Livros poéticos', livros: 'Jó Sl Pv Ec Ct'.split(' ') },
  { nome: 'Profetas', livros: 'Is Jr Lm Ez Dn Os Jl Am Ob Jn Mq Na Hc Sf Ag Zc Ml'.split(' ') },
  { nome: 'Deuterocanônicos', livros: 'Tb Jt 1Mc 2Mc Sb Eclo Br'.split(' ') },
  { nome: 'Novo Testamento', livros: 'Mt Mc Lc Jo At Rm 1Co 2Co Gl Ef Fp Cl 1Ts 2Ts 1Tm 2Tm Tt Fm Hb Tg 1Pe 2Pe 1Jo 2Jo 3Jo Jd Ap'.split(' ') },
]
export const NOMES: Record<string, string> = { Gn: 'Gênesis', Êx: 'Êxodo', Lv: 'Levítico', Nm: 'Números', Dt: 'Deuteronômio', Js: 'Josué', Jz: 'Juízes', Rt: 'Rute', '1Sm': '1 Samuel', '2Sm': '2 Samuel', '1Rs': '1 Reis', '2Rs': '2 Reis', '1Cr': '1 Crônicas', '2Cr': '2 Crônicas', Ed: 'Esdras', Ne: 'Neemias', Et: 'Ester', Jó: 'Jó', Sl: 'Salmos', Pv: 'Provérbios', Ec: 'Eclesiastes', Ct: 'Cântico', Is: 'Isaías', Jr: 'Jeremias', Lm: 'Lamentações', Ez: 'Ezequiel', Dn: 'Daniel', Os: 'Oseias', Jl: 'Joel', Am: 'Amós', Ob: 'Obadias', Jn: 'Jonas', Mq: 'Miqueias', Na: 'Naum', Hc: 'Habacuque', Sf: 'Sofonias', Ag: 'Ageu', Zc: 'Zacarias', Ml: 'Malaquias' }

export async function capitulosCitados(): Promise<Map<string, Map<number, number>>> {
  const linhas = await executar<L>('SELECT livro, capitulo, count(DISTINCT trecho) AS n FROM main.passagem_biblica GROUP BY 1, 2 ORDER BY 1, 2')
  const m = new Map<string, Map<number, number>>()
  for (const l of linhas) m.set(s(l.livro)!, (m.get(s(l.livro)!) ?? new Map<number, number>()).set(n(l.capitulo)!, n(l.n)!))
  return m
}

export interface LugarBiblico { livro: string; rotulo: string; rota: string }
export interface VersosCitados { versos: string; lugares: LugarBiblico[] }
export interface FiguraDoVerso { versos: string; objeto: ObjetoResumo }
const EM_VOLUMES = /^([IVX]+)[.-](?:S\.(\d+))?/

export async function lugaresDoCapitulo(livro: string, capitulo: number): Promise<{ versos: VersosCitados[]; figuras: FiguraDoVerso[] }> {
  const refs = await executar<L>('SELECT verso, versos, trecho FROM main.passagem_biblica WHERE livro = $l AND capitulo = $c ORDER BY verso, id', { $l: livro, $c: capitulo })
  const trechos = [...new Set(refs.map((r) => s(r.trecho)!))]
  const [linhas, lidas, emParagrafos] = await Promise.all([
    linhasPorPublicacao((esq) => `SELECT p.id, p.publication AS sigla, p.kind, p.locator, p.page FROM ${esq}.passage p WHERE p.id IN ${EM_IDS}`, { $ids: ids(trechos) }),
    linhasPorPublicacao((esq) => `SELECT pi.passage_id, pi.item_id FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id WHERE p.kind = 'caption' AND pi.role = 'describes' AND pi.passage_id IN ${EM_IDS}`, { $ids: ids(trechos) }),
    livrosEmParagrafos(),
  ])
  const porId = new Map(linhas.map((l) => [s(l.id)!, l]))
  const pecas = new Map<string, string[]>()
  for (const l of lidas) pecas.set(s(l.passage_id)!, [...(pecas.get(s(l.passage_id)!) ?? []), s(l.item_id)!])
  const resumos = new Map((await resumosDosItens([...new Set([...pecas.values()].flat())], 'dada')).map((o) => [o.itemId, o]))
  const porVersos = new Map<string, VersosCitados>()
  const figuras: FiguraDoVerso[] = []
  for (const r of refs) {
    const id = s(r.trecho)!
    const l = porId.get(id)
    if (!l) continue
    const versos = (s(r.versos) ?? '').replace(/^(\d+)[-–](\d+)\.(\d+)$/, '$1–$2,$3').replace(/-/g, '–')
    const sigla = s(l.sigla)!
    const paragrafo = emParagrafos.has(sigla) ? numeroDoParagrafo(s(l.locator)) : null
    const [, volume = '', impressa] = EM_VOLUMES.exec(s(l.locator) ?? '') ?? []
    const ano = /^KC(\d{4}[a-z]?)/.exec(s(l.locator) ?? '')?.[1]
    const deste = pecas.get(id) ?? []
    for (const p of deste) if (resumos.has(p) && !figuras.some((f) => f.objeto.itemId === p && f.versos === versos)) figuras.push({ versos, objeto: resumos.get(p)! })
    if (deste.length > 0) continue
    const nota = /-nota-(\d+)$/.exec(id)?.[1]
    const onde = paragrafo !== null ? `§ ${paragrafo}` : nota ? `nota ${nota}` : `p. ${impressa ?? n(l.page) ?? '?'}`
    const lugar = { livro: [rotuloDoLivro(sigla), ano ?? volume].filter(Boolean).join(' '), rotulo: onde, rota: paragrafo !== null ? caminhoDoParagrafo(sigla, paragrafo) : rotaDoTrecho(sigla, id) }
    const g = porVersos.get(versos) ?? { versos, lugares: [] }
    if (!g.lugares.some((x) => x.livro === lugar.livro && x.rotulo === lugar.rotulo)) g.lugares.push(lugar)
    porVersos.set(versos, g)
  }
  const daSkc = (x: LugarBiblico) => (x.livro.startsWith('SKC') ? 0 : 1)
  for (const v of porVersos.values()) v.lugares.sort((a, b) => daSkc(a) - daSkc(b))
  return { versos: [...porVersos.values()], figuras }
}
