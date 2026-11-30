// @vitest-environment node
/**
 * Os objetos unidos (CSSL, 30/11/2026): o usuário confirmou que dois números são a mesma peça; o pacote guarda o que saiu em
 * `objeto_unido (de, para)`. Sobre uma cópia do pacote sintético com a tabela; o pacote sem ela (o sintético) não muda nada.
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
import { item, objetosUnidos } from './consultas'

describe('objeto_unido no pacote', () => {
  let raiz = ''
  beforeAll(async () => {
    raiz = mkdtempSync(join(tmpdir(), 'unidos-'))
    cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
    const comum = new DatabaseSync(join(raiz, 'nucleo/comum.sqlite'))
    comum.exec(`CREATE TABLE objeto_unido (de TEXT PRIMARY KEY, para TEXT NOT NULL); INSERT INTO objeto_unido VALUES ('F299999', 'CA00001')`)
    comum.close()
    // o manifesto com o sha novo (o banco confere)
    const bytes = readFileSync(join(raiz, 'nucleo/comum.sqlite'))
    const manifesto = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
    manifesto.arquivos['nucleo/comum.sqlite'] = { ...manifesto.arquivos['nucleo/comum.sqlite'], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
    writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(manifesto))
    usarMotor(await bancoDeTeste({ raiz }))
    await abrirBanco()
  })
  afterAll(() => {
    usarMotor(null)
    rmSync(raiz, { recursive: true, force: true })
  })

  it('o número unido abre o objeto que ficou, e o que ficou sabe quais números recebeu', async () => {
    expect([...(await objetosUnidos())]).toEqual([['F299999', 'CA00001']])
    const pelo = (await item('F299999'))!
    expect(pelo.numero).toBe('CA00001')
    expect(pelo.numerosUnidos).toEqual(['F299999'])
    expect((await item('CA00002'))!.numerosUnidos).toBeUndefined()
  })
})

describe('o pacote sem objeto_unido', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))
  it('nada muda', async () => {
    expect((await objetosUnidos()).size).toBe(0)
    expect((await item('CA00001'))!.numerosUnidos).toBeUndefined()
    expect(await item('F299999')).toBeNull()
  })
})
