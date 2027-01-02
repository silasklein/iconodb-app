/**
 * A peça de cada número do catálogo de um livro que só a descreve (o IDD; sim do usuário, 2/1/2027): a do desenho do próprio livro (o trecho a
 * descreve) ou a que o app já tem por outro livro (o link do número). Só as que têm imagem.
 */
import { esquemaDaPublicacao } from './arquivos'
import { executar, publicacoesAbertas } from './cliente'
import { numerosDosItens, resumosDosObjetos, tabelaDoComum } from './consultas'
import type { ObjetoResumo } from './tipos'

/** Os livros com catálogo de números curtos, a maior parte sem desenho. */
const LIVROS: ReadonlySet<string> = new Set(['IDD'])
/** O `ordinal` do link do número do catálogo (`do_catalogo`, `iconodb/estudos`). */
const NUMERO_DO_CATALOGO = 500
const EM_IDS = '(SELECT value FROM json_each($ids))'

export async function pecasDoCatalogo(unidades: readonly string[], livros: ReadonlySet<string> = LIVROS): Promise<Map<string, ObjetoResumo>> {
  const deles = unidades.filter((u) => livros.has(u.split('-')[1] ?? ''))
  if (deles.length === 0) return new Map()
  const $ids = JSON.stringify(deles)
  const abertas = (await publicacoesAbertas()).map((p) => p.sigla)
  const itemDe = new Map<string, string>()
  for (const sigla of new Set(deles.map((u) => u.split('-')[1]!))) {
    if (!abertas.includes(sigla)) continue
    const proprias = await executar<{ passage_id: string; item_id: string }>(`SELECT passage_id, item_id FROM ${esquemaDaPublicacao(sigla)}.passage_item WHERE role = 'describes' AND passage_id IN ${EM_IDS} ORDER BY rowid`, { $ids })
    for (const l of proprias) if (!itemDe.has(l.passage_id)) itemDe.set(l.passage_id, l.item_id)
  }
  if (await tabelaDoComum('citacao_de_peca')) {
    const ligadas = await executar<{ unidade: string; itens: string }>(
      `SELECT unidade, itens FROM main.citacao_de_peca WHERE antes = '' AND versao = 'pt' AND ordinal = ${NUMERO_DO_CATALOGO} AND unidade IN ${EM_IDS}`, { $ids })
    for (const l of ligadas) {
      const [item] = JSON.parse(l.itens) as string[]
      if (item && !itemDe.has(l.unidade)) itemDe.set(l.unidade, item)
    }
  }
  const objetos = await numerosDosItens([...new Set(itemDe.values())])
  const resumos = new Map((await resumosDosObjetos([...objetos.values()])).map((r) => [r.numero, r]))
  return new Map([...itemDe].flatMap(([u, i]) => {
    const r = resumos.get(objetos.get(i) ?? '')
    return r?.miniatura ? [[u, r] as const] : []
  }))
}
