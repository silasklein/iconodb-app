/**
 * O limite de bancos anexados (scripts/sqlite-anexos.mjs): o app anexa ao comum um banco por livro, a busca e a CSSL. Com o
 * limite de fábrica (10) o 9º livro (o MAQ II) já não abria. Este teste falha se o sqlite-wasm voltar ao limite de fábrica
 * (uma atualização do pacote npm sem o script rodar antes).
 */
import { describe, expect, it } from 'vitest'
import init from '@sqlite.org/sqlite-wasm'

describe('limite de bancos anexados', () => {
  it('o sqlite-wasm anexa 30 bancos (25 livros, a busca e a CSSL, com folga)', async () => {
    const sqlite3 = await init()
    const db = new sqlite3.oo1.DB(':memory:')
    for (let i = 1; i <= 30; i++) db.exec(`ATTACH ':memory:' AS a${i}`)
    expect(db.selectValue('SELECT count(*) FROM pragma_database_list')).toBe(31)
    expect(() => db.exec(`ATTACH ':memory:' AS a31`)).toThrow(/too many attached databases - max 30/)
    db.close()
  })
})
