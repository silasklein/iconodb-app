/** A camada dos nomes: os verbetes dos nomes pessoais e o que eles ligam. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { executar } from '../cliente'
import type { NomePessoalDoVerbete, Verbete } from '../tipos'
import {
  json,
  type L,
  n,
  s,
  SQL_NOMES_DOS_VERBETES,
  temElementosNosFragmentos,
  temPalavrasNasInscricoes,
  temTabelaDaCssl,
  temTitulosComoVerbetes,
} from './base'

/** O pacote tem a camada dos nomes (`nome_na_inscricao` no banco da CSSL e `nome_pessoal` no comum)? */
export async function temNomesNoPacote(): Promise<boolean> {
  if (!(await temTabelaDaCssl('nome_na_inscricao'))) return false
  const [l] = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name IN ('nome_pessoal', 'nome_elemento')`)
  return n(l?.n) === 2
}

/** Os itens (todas as ligações dos registros da CSSL) com um nome que os verbetes alcançam; [] sem a camada dos nomes. */
export async function itensDosNomes(glIds: readonly string[]): Promise<string[]> {
  if (glIds.length === 0 || !(await temNomesNoPacote())) return []
  const linhas = await executar<L>(
    `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.nome_na_inscricao ni JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = ni.uuid
      WHERE ni.gl_id IN (${SQL_NOMES_DOS_VERBETES})
         OR EXISTS (SELECT 1 FROM json_each(ni.alternativas) a WHERE a.value IN (${SQL_NOMES_DOS_VERBETES}))
         ${(await temElementosNosFragmentos())
           ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.elementos, '[]')) e WHERE e.value IN (SELECT value FROM json_each($ids))
              OR e.value IN (SELECT id FROM main.glossary_entry WHERE parent_id IN (SELECT value FROM json_each($ids))))`
           : ''}
         ${(await temTitulosComoVerbetes()) ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.titulos, '[]')) t WHERE t.value IN (SELECT value FROM json_each($ids)))` : ''}`,
    { $ids: JSON.stringify(glIds) },
  )
  const dasPalavras = (await temPalavrasNasInscricoes())
    ? await executar<L>(
        `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.palavra_na_inscricao p JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = p.uuid
          WHERE p.gl_id IN (SELECT value FROM json_each($ids))`,
        { $ids: JSON.stringify(glIds) },
      )
    : []
  return [...new Set([...linhas, ...dasPalavras].map((l) => s(l.item_id)!).filter(Boolean))]
}

/** O que o formulário da inscrição de um objeto SKC escolhe: os nomes pessoais, os títulos e os elementos teofóricos do glossário. */
export interface EscolhasDosNomes {
  nomes: { id: string; pt: string; he: string | null; transliteracao: string }[]
  titulos: { id: string; pt: string }[]
  elementos: { id: string; forma: string; posicao: 'prefixo' | 'sufixo'; divindade: { id: string; pt: string } | null }[]
}

/** As escolhas do formulário da inscrição (vazias num pacote sem a camada dos nomes). */
export async function escolhasDosNomes(): Promise<EscolhasDosNomes> {
  if (!(await temNomesNoPacote())) return { nomes: [], titulos: [], elementos: [] }
  const [nomes, titulos, elementos] = await Promise.all([
    executar<L>(
      `SELECT g.id, g.pt, g.de, g.he, p.transliteracao FROM main.nome_pessoal p JOIN main.glossary_entry g ON g.id = p.gl_id ORDER BY g.pt COLLATE NOCASE`,
    ),
    executar<L>(`SELECT id, pt, de FROM main.glossary_entry WHERE definition LIKE 'Título de pessoa%' ORDER BY pt COLLATE NOCASE`),
    executar<L>(
      `SELECT DISTINCT e.elemento_gl AS id, e.elemento, e.posicao, e.divindade_gl, dg.pt AS divindade_pt FROM main.nome_elemento e
         LEFT JOIN main.glossary_entry dg ON dg.id = e.divindade_gl ORDER BY e.elemento`,
    ),
  ])
  return {
    nomes: nomes.map((l) => ({ id: s(l.id)!, pt: s(l.pt) ?? s(l.de) ?? s(l.id)!, he: s(l.he), transliteracao: s(l.transliteracao) ?? '' })),
    titulos: titulos.map((l) => ({ id: s(l.id)!, pt: s(l.pt) ?? s(l.de) ?? s(l.id)! })),
    elementos: elementos.map((l) => ({
      id: s(l.id)!,
      forma: s(l.elemento) ?? '',
      posicao: s(l.posicao) === 'prefixo' ? 'prefixo' : 'sufixo',
      divindade: s(l.divindade_gl) ? { id: s(l.divindade_gl)!, pt: s(l.divindade_pt) ?? s(l.divindade_gl)! } : null,
    })),
  }
}

/** O nome, o hebraico, a transliteração e o pai de verbetes do pacote (para a ficha da inscrição de um objeto SKC). */
export async function formasDosVerbetesDosNomes(ids: readonly string[]): Promise<Map<string, { pt: string; he: string | null; transliteracao: string | null; pai: { id: string; pt: string } | null }>> {
  if (ids.length === 0) return new Map()
  const comNomes = await temNomesNoPacote()
  const linhas = await executar<L>(
    `SELECT g.id, g.pt, g.de, g.he, g.parent_id, pg.pt AS pai_pt${comNomes ? ', p.transliteracao' : ''} FROM main.glossary_entry g
       LEFT JOIN main.glossary_entry pg ON pg.id = g.parent_id ${comNomes ? 'LEFT JOIN main.nome_pessoal p ON p.gl_id = g.id' : ''}
      WHERE g.id IN (SELECT value FROM json_each($ids))`,
    { $ids: JSON.stringify(ids) },
  )
  return new Map(
    linhas.map((l) => [
      s(l.id)!,
      { pt: s(l.pt) ?? s(l.de) ?? s(l.id)!, he: s(l.he), transliteracao: s(l.transliteracao), pai: s(l.parent_id) ? { id: s(l.parent_id)!, pt: s(l.pai_pt) ?? s(l.parent_id)! } : null },
    ]),
  )
}

export async function nomePessoalDe(glId: string): Promise<Pick<Verbete, 'nomePessoal' | 'nomesComElemento'>> {
  if (!(await temNomesNoPacote())) return { nomePessoal: null, nomesComElemento: [] }
  const [[p], els, com] = await Promise.all([
    executar<L>(`SELECT p.*, g.pt AS lema_pt FROM main.nome_pessoal p LEFT JOIN main.glossary_entry g ON g.id = p.lema WHERE p.gl_id = $id`, { $id: glId }),
    executar<L>(
      `SELECT e.*, eg.pt AS forma, dg.pt AS divindade_pt FROM main.nome_elemento e JOIN main.glossary_entry eg ON eg.id = e.elemento_gl
         LEFT JOIN main.glossary_entry dg ON dg.id = e.divindade_gl WHERE e.gl_id = $id ORDER BY e.posicao DESC`,
      { $id: glId },
    ),
    executar<L>(
      `SELECT DISTINCT g.id, g.pt, g.de, g.he, p.transliteracao, eg.pt AS elemento FROM main.nome_elemento e
         JOIN main.glossary_entry g ON g.id = e.gl_id JOIN main.nome_pessoal p ON p.gl_id = e.gl_id
         JOIN main.glossary_entry eg ON eg.id = e.elemento_gl
        WHERE e.elemento_gl = $id OR e.divindade_gl = $id ORDER BY g.pt COLLATE NOCASE`,
      { $id: glId },
    ),
  ])
  const nomePessoal: NomePessoalDoVerbete | null = p
    ? {
        linguas: json<string[]>(p.linguas, []),
        transliteracao: s(p.transliteracao) ?? '',
        lema: s(p.lema) && s(p.lema) !== glId ? { id: s(p.lema)!, pt: s(p.lema_pt) ?? s(p.lema)! } : null,
        noOnomasticon: n(p.no_onomasticon) ?? 0,
        foraDaCssl: s(p.fora_da_cssl),
        elementos: els.map((e) => ({
          glId: s(e.elemento_gl)!,
          forma: s(e.forma) ?? s(e.elemento) ?? '',
          he: s(e.forma_he),
          posicao: s(e.posicao) ?? '',
          divindade: s(e.divindade_gl) ? { id: s(e.divindade_gl)!, pt: s(e.divindade_pt) ?? s(e.divindade_gl)! } : null,
          fonte: s(e.fonte) ?? '',
          incerto: n(e.incerto) === 1,
        })),
      }
    : null
  const nomesComElemento = com.map((c) => ({ id: s(c.id)!, pt: s(c.pt) ?? s(c.de) ?? s(c.id)!, he: s(c.he), transliteracao: s(c.transliteracao) ?? '', elemento: s(c.elemento) ?? '' }))
  return { nomePessoal, nomesComElemento }
}
