// @vitest-environment node
/**
 * O nome das peças (`object_title`) e as medidas em português (plano 4, 23/12/2026), sobre uma cópia do pacote sintético; o
 * pacote sem a tabela (o sintético, e os que estão nos aparelhos) não muda nada.
 */
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { abrirBanco, usarMotor } from './cliente'
import { item, resumosDosItens } from './consultas'

const TITULO = 'Edícula de Teste A, fig. 3.1'

describe('object_title no pacote', () => {
  let raiz = ''
  beforeAll(async () => {
    raiz = mkdtempSync(join(tmpdir(), 'titulos-'))
    cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
    const mudar = (arquivo: string, sql: string) => {
      const db = new DatabaseSync(join(raiz, 'nucleo', arquivo))
      db.exec(sql)
      db.close()
      const bytes = readFileSync(join(raiz, 'nucleo', arquivo))
      const manifesto = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
      manifesto.arquivos[`nucleo/${arquivo}`] = { ...manifesto.arquivos[`nucleo/${arquivo}`], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
      writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(manifesto))
    }
    mudar('comum.sqlite', `CREATE TABLE object_title (object_id TEXT PRIMARY KEY, pt TEXT NOT NULL); INSERT INTO object_title VALUES ('CA00001', '${TITULO}')`)
    mudar(
      'pub-TESTE.sqlite',
      `INSERT OR REPLACE INTO unit_pt_render (unit_id, texto, termos)
         SELECT unit_id, 'A. 8; L. 6,3', '[]' FROM catalog_field WHERE category = 6 AND item_id = 'TESTE-0001';
       UPDATE catalog_field SET translation_pt = 'A. 8; L. 6,3', translation_state = 'machine', translation_terms = '{}' WHERE category = 6 AND item_id = 'TESTE-0001'`,
    )
    usarMotor(await bancoDeTeste({ raiz }))
    await abrirBanco()
  })
  afterAll(() => {
    usarMotor(null)
    rmSync(raiz, { recursive: true, force: true })
  })

  it('a ficha leva o nome da peça, e a classe do livro continua na descrição', async () => {
    const d = (await item('CA00001'))!
    expect(d.titulo).toBe(TITULO)
    expect(d.descricao).not.toBeNull()
    expect(d.descricao).not.toBe(TITULO)
    expect((await item('CA00002'))!.titulo).toBeUndefined()
  })

  it('o cartão mostra o nome, marcado para aparecer inteiro; o objeto sem nome fica com o tipo do livro', async () => {
    const d = (await item('CA00001'))!
    const [com] = await resumosDosItens([d.itens[0]!.id], 'dada')
    expect(com).toMatchObject({ numero: 'CA00001', tipo: TITULO, nomeada: true })
    const [sem] = await resumosDosItens([(await item('CA00002'))!.itens[0]!.id], 'dada')
    expect(sem!.nomeada).toBeUndefined()
  })

  it('as medidas trazem o impresso e o português', async () => {
    const d = (await item('CA00001'))!
    expect(d.medidas!.portugues).toBe('A. 8; L. 6,3')
    expect(d.medidas!.texto).not.toBe('A. 8; L. 6,3')
  })
})

describe('o pacote sem object_title', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))
  it('nada muda: o título é a descrição, e a medida sem tradução fica como impressa', async () => {
    const d = (await item('CA00001'))!
    expect(d.titulo).toBeUndefined()
    expect(d.medidas?.portugues).toBeUndefined()
  })
})
