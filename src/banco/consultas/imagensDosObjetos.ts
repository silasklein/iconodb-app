/**
 * As imagens de cada objeto na ordem padrão da página da peça (as dos livros, com o maior desenho na frente, e as da CSSL; src/item/desenhoMaior.ts, src/cssl/ordem.ts), para muitos objetos de
 * uma vez. É a mesma ordem do carrossel: a miniatura de um cartão e a imagem do Início são a primeira daqui (pedido do usuário,
 * 31/12/2026, 18:48: «always the first image in the carrossel be the main image»).
 */
import { imagensComCssl } from '../../cssl/ordem'
import { desenhoMaiorPrimeiro } from '../../item/desenhoMaior'
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { executar } from '../cliente'
import type { Imagem } from '../tipos'
import { colunasUnidas, comparadorDeFonte, EM_IDS, ids, imagemDe, type L, linhasPorPublicacao, n, s, temTabelaDaCssl } from './base'
import { PREFIXO_DO_ITEM_DA_CSSL } from './cssl'

type DaCssl = Imagem & { uuid: string; tipo: 'desenho' | 'foto' }

export async function imagensDosObjetos(numeros: readonly string[]): Promise<Map<string, Imagem[]>> {
  const pedidos = [...new Set(numeros)]
  const saida = new Map<string, Imagem[]>()
  if (pedidos.length === 0) return saida
  const itensDe = new Map<string, string[]>()
  const juntar = (objeto: string, item: string) => itensDe.set(objeto, [...(itensDe.get(objeto) ?? []), item])
  for (const l of await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids(pedidos) })) juntar(s(l.object_id)!, s(l.item_id)!)
  const comCssl = await temTabelaDaCssl('cssl_ligacao')
  // a peça só da CSSL: o item dela é o próprio registro
  const faltam = pedidos.filter((x) => !itensDe.has(x))
  if (faltam.length > 0 && comCssl) {
    for (const l of await executar<L>(`SELECT objeto, item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id LIKE '${PREFIXO_DO_ITEM_DA_CSSL}%' AND objeto IN ${EM_IDS}`, { $ids: ids(faltam) }))
      juntar(s(l.objeto)!, s(l.item_id)!)
  }
  // o item que ainda não tem número de objeto
  for (const x of faltam) if (!itensDe.has(x)) juntar(x, x)
  const $ids = ids([...itensDe.values()].flat())
  const [colunas, comparar] = await Promise.all([colunasUnidas('image'), comparadorDeFonte()])
  const [itens, imagens, daCssl] = await Promise.all([
    linhasPorPublicacao((esq) => `SELECT id, publication, kind, number, suffix FROM ${esq}.item WHERE id IN ${EM_IDS}`, { $ids }),
    linhasPorPublicacao((esq) => `SELECT ${colunas(esq)} FROM ${esq}.image WHERE item_id IN ${EM_IDS}`, { $ids }),
    comCssl && (await temTabelaDaCssl('cssl_imagem'))
      ? executar<L>(
          `SELECT g.item_id AS item_id, r.identificador AS identificador, im.uuid AS uuid, im.id AS id, im.ordinal AS ordinal, im.display_mode AS display_mode, im.screen_path AS screen_path,
                  im.thumb_path AS thumb_path, im.credito AS credito, im.tipo AS tipo
             FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid JOIN ${ESQUEMA_DA_CSSL}.cssl_imagem im ON im.uuid = g.uuid
            WHERE g.item_id IN ${EM_IDS} ORDER BY r.identificador, im.uuid, im.ordinal`,
          { $ids },
        )
      : [],
  ])
  const naFonte = new Map(itens.sort(comparar).map((l, i) => [s(l.id)!, i]))
  imagens.sort((x, y) => (naFonte.get(s(x.item_id)!) ?? 0) - (naFonte.get(s(y.item_id)!) ?? 0) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
  const porItem = <T extends { itemId: string }>(lista: readonly T[]) => {
    const m = new Map<string, T[]>()
    for (const i of lista) m.set(i.itemId, [...(m.get(i.itemId) ?? []), i])
    return m
  }
  const posicao = new Map(imagens.map((l, i) => [s(l.id)!, i]))
  const dosLivros = porItem(imagens.map(imagemDe))
  const doCorpus = porItem(daCssl.map(imagemDoCorpus))
  const ordemDoCorpus = new Map(daCssl.map((l, i) => [s(l.id)!, i]))
  for (const [objeto, dele] of itensDe) {
    const livro = desenhoMaiorPrimeiro(dele.flatMap((i) => dosLivros.get(i) ?? []).sort((x, y) => posicao.get(x.id)! - posicao.get(y.id)!))
    // um registro ligado a dois itens do objeto conta uma vez
    const registros = new Map<string, DaCssl[]>()
    const vistas = new Set<string>()
    for (const i of dele.flatMap((x) => doCorpus.get(x) ?? []).sort((x, y) => ordemDoCorpus.get(x.id)! - ordemDoCorpus.get(y.id)!)) {
      if (vistas.has(i.id)) continue
      vistas.add(i.id)
      registros.set(i.uuid, [...(registros.get(i.uuid) ?? []), i])
    }
    saida.set(objeto, imagensComCssl(livro, [...registros.values()].map((x) => ({ imagens: x }))))
  }
  return saida
}

const imagemDoCorpus = (l: L): DaCssl => ({
  id: s(l.id)!,
  itemId: s(l.item_id)!,
  ordinal: n(l.ordinal) ?? 0,
  display_mode: s(l.display_mode) as Imagem['display_mode'],
  tela: s(l.screen_path),
  miniatura: s(l.thumb_path),
  largura: null,
  altura: null,
  credito: s(l.credito),
  rotacao: null,
  uuid: s(l.uuid)!,
  tipo: s(l.tipo) === 'desenho' ? 'desenho' : 'foto',
})
