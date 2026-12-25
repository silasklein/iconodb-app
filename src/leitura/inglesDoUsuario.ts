/**
 * O inglês dos artigos que o usuário escreveu em português (pedido de 24/12/2026): a tradução de cada trecho (`ingles_do_usuario`,
 * com o itálico em UTF-16) e o título da seção (`titulo_em_ingles`), no banco das publicações dele. Um pacote sem as tabelas, ou
 * um artigo sem tradução, fica com a coluna do português só.
 */
import { executar } from '../banco/cliente'
import type { TrechoEmItalico } from '../texto/italico'
import { temTabela } from '../banco/consultas/base'

export interface InglesDoTrecho {
  texto: string
  italico: readonly TrechoEmItalico[]
}

/** O inglês de cada trecho que o tem. */
export async function inglesDosTrechos(esq: string, ids: readonly string[]): Promise<Map<string, InglesDoTrecho>> {
  if (ids.length === 0 || !(await temTabela(esq, 'ingles_do_usuario'))) return new Map()
  const linhas = await executar<{ passage_id: string; texto: string; italico: string }>(
    `SELECT passage_id, texto, italico FROM ${esq}.ingles_do_usuario WHERE passage_id IN (SELECT value FROM json_each($ids))`,
    { $ids: JSON.stringify(ids) },
  )
  return new Map(linhas.map((l) => [l.passage_id, { texto: l.texto, italico: (JSON.parse(l.italico) as [number, number][]).map(([inicio, fim]) => ({ inicio, fim })) }]))
}

/** A edição inglesa publicada de um livro que o app tem em alemão (o Keel, 25/12/2026): o ano e a referência. */
export interface EdicaoInglesa {
  ano: string
  referencia: string
}

/** A edição inglesa do volume (`edicao_inglesa`); null quando o inglês é tradução feita para o app, ou não há. */
export async function edicaoInglesa(esq: string, volume: string): Promise<EdicaoInglesa | null> {
  if (!(await temTabela(esq, 'edicao_inglesa'))) return null
  const [l] = await executar<{ ano: string; referencia: string }>(`SELECT ano, referencia FROM ${esq}.edicao_inglesa WHERE volume = $volume`, { $volume: volume })
  return l ?? null
}

/** O título em inglês do grupo (a seção ou o artigo); null sem ele. */
export async function tituloEmIngles(esq: string, grupo: string | null): Promise<string | null> {
  if (!grupo || !(await temTabela(esq, 'titulo_em_ingles'))) return null
  const [l] = await executar<{ texto: string }>(`SELECT texto FROM ${esq}.titulo_em_ingles WHERE group_id = $grupo`, { $grupo: grupo })
  return l?.texto ?? null
}
