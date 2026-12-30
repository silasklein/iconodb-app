/**
 * O que outro livro diz da peça quando a cita pela publicação em que ela saiu («Petrie 1930: Pl.7,54»), e não pelo número de um livro do app (sim do usuário, 30/12/2026):
 * o trecho inteiro ou, do campo dos paralelos do IPIAO, a frase, com a tradução. Vem da tabela `trecho_lido` do comum (iconodb/trechos_lidos.py); [] num pacote sem ela.
 */
import { lugarNoOutroLivro } from '../leitura/rotulos'
import { executar } from './cliente'
import { tabelaDoComum } from './consultas'
import { EM_IDS, ids, linhasPorPublicacao, n, origensDosItens, s, termos, type L } from './consultas/base'
import { linguaDaObra, normalizarLingua } from './linguas'
import { ancorasNoTexto } from './marcas'
import type { Hipotese, Leitura } from './tipos'

/** Os trechos que os outros livros dedicam aos `itens`, na ordem dos livros; `ja` são os que a página já mostra. */
export async function trechosLidos(itens: readonly string[], ja: ReadonlySet<string>, hipoteses: readonly Hipotese[]): Promise<Leitura[]> {
  if (itens.length === 0 || !(await tabelaDoComum('trecho_lido'))) return []
  const linhas = (
    await executar<L>(`SELECT item_id, publicacao, passage_id, volume, descreve, min(ordem) AS ordem FROM main.trecho_lido WHERE item_id IN ${EM_IDS} GROUP BY passage_id ORDER BY ordem`, { $ids: ids(itens) })
  ).filter((l) => !ja.has(s(l.passage_id)!))
  if (linhas.length === 0) return []
  const [textos, origens] = await Promise.all([
    linhasPorPublicacao(
      (esq) => `SELECT p.id, p.text, p.language, p.page, p.translation_state, p.translation_stale, r.texto, r.termos FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id IN ${EM_IDS}`,
      { $ids: ids(linhas.map((l) => s(l.passage_id)!)) },
    ),
    origensDosItens(linhas.flatMap((l) => (s(l.descreve) ? [s(l.descreve)!] : []))),
  ])
  const porId = new Map(textos.map((t) => [s(t.id)!, t]))
  return linhas.flatMap((l) => {
    const id = s(l.passage_id)!
    const t = porId.get(id)
    if (!t) return []
    const publicacao = s(l.publicacao)!
    const doTrecho = termos(t.termos)
    const pagina = n(t.page)
    return [
      {
        fonte: origens.get(s(l.descreve) ?? '') ?? lugarNoOutroLivro(id, pagina, s(l.volume)),
        publicacao,
        itemId: s(l.item_id)!,
        passagemId: id,
        texto: s(t.texto),
        original: s(t.text) ?? '',
        lingua: s(t.language) ? normalizarLingua(t.language) : linguaDaObra(publicacao),
        termos: doTrecho,
        ancoras: ancorasNoTexto([...hipoteses], id, doTrecho),
        estado: s(t.translation_state) as Leitura['estado'],
        desatualizada: Number(t.translation_stale ?? 0) === 1,
      },
    ]
  })
}
