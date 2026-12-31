/**
 * O limite de bancos anexados (scripts/sqlite-anexos.mjs): o app anexa ao comum um banco por livro, a busca e a CSSL. Com o
 * limite de fábrica (10) o 9º livro (o MAQ II) já não abria; com 30, os excertos (33 bancos ao todo, 01/01/2027) não abriam. Este teste
 * falha se o sqlite-wasm voltar ao limite de fábrica (uma atualização do pacote npm sem o script rodar antes), e confere que os
 * bancos acima do 31, que repetem o bit de outro na máscara do SQLite, se leem como os outros.
 */
import { describe, expect, it } from 'vitest'
import init from '@sqlite.org/sqlite-wasm'

describe('limite de bancos anexados', () => {
  it('o sqlite-wasm anexa 60 bancos, e não mais', async () => {
    const sqlite3 = await init()
    const db = new sqlite3.oo1.DB(':memory:')
    for (let i = 1; i <= 60; i++) db.exec(`ATTACH ':memory:' AS a${i}`)
    expect(db.selectValue('SELECT count(*) FROM pragma_database_list')).toBe(61)
    expect(() => db.exec(`ATTACH ':memory:' AS a61`)).toThrow(/too many attached databases - max 60/)
    db.close()
  })

  it('com 60 livros só para leitura, cada um se lê sozinho, aos pares que repetem o bit e todos juntos', async () => {
    const sqlite3 = await init()
    const { capi, wasm } = sqlite3
    const livro = (n: number) => {
      const b = new sqlite3.oo1.DB(':memory:')
      b.exec(`CREATE TABLE item (id TEXT PRIMARY KEY, n INTEGER); INSERT INTO item VALUES ('L${n}-1', ${n}), ('L${n}-2', ${n * 100})`)
      const bytes = capi.sqlite3_js_db_export(b.pointer!)
      b.close()
      return bytes
    }
    const db = new sqlite3.oo1.DB(':memory:')
    const abrir = (esquema: string, bytes: Uint8Array) => {
      const p = wasm.allocFromTypedArray(bytes)
      const rc = capi.sqlite3_deserialize(db.pointer!, esquema, p, bytes.byteLength, bytes.byteLength, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_READONLY)
      expect(rc).toBe(0)
    }
    abrir('main', livro(0))
    for (let i = 1; i <= 60; i++) {
      db.exec(`ATTACH ':memory:' AS a${i}`)
      abrir(`a${i}`, livro(i))
    }
    const valores = (sql: string) => db.selectValues(sql) as number[]
    for (let i = 1; i <= 60; i++) expect(valores(`SELECT n FROM a${i}.item ORDER BY n`)).toEqual([i, i * 100])
    // o banco i e o i + 32 têm o mesmo bit (o a31 e o a32 são os de números 32 e 33: o do main e o do temp)
    for (let i = 1; i <= 28; i++) expect(valores(`SELECT x.n + y.n FROM a${i}.item x JOIN a${i + 32}.item y ON y.n = x.n + 32`)).toEqual([2 * i + 32])
    expect(valores('SELECT m.n + x.n FROM a31.item x, main.item m WHERE x.n = 31 AND m.id = \'L0-1\'')).toEqual([31])
    const uniao = Array.from({ length: 60 }, (_, k) => `SELECT n FROM a${k + 1}.item WHERE id GLOB '*-1'`).join(' UNION ALL ')
    expect(valores(`SELECT sum(n) FROM (${uniao})`)).toEqual([1830])
    // ordenar e agrupar usam o armazém temporário do SQLite, que não é o banco temp
    expect(valores(`SELECT n FROM (${uniao}) GROUP BY n ORDER BY n DESC LIMIT 2`)).toEqual([60, 59])
    // são só para leitura
    expect(() => db.exec("INSERT INTO a40.item VALUES ('x', 1)")).toThrow(/readonly/)
    db.close()
  })
})
