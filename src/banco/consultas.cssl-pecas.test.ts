// @vitest-environment node
/**
 * As peças só da CSSL (CSSL inteira, 30/11/2026): o número ligado ao item `CSSL-<uuid>` no `cssl_ligacao` abre a página
 * da peça, entra nos resumos, nos números do pacote, na contagem e nas Coleções (um grupo por sítio). Sobre uma cópia do
 * pacote sintético com uma peça só da CSSL; o pacote sem ela não muda.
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
import { chaveDoSitio, contagens, grupo, grupos, item, numerosDosObjetos, resumosDosObjetos } from './consultas'

const U = '0000C551-0000-4000-8000-0000000000AA'
const ITEM = `CSSL-${U}`

function trocarSha(raiz: string, arquivo: string) {
  const bytes = readFileSync(join(raiz, 'nucleo', arquivo))
  const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
  m.arquivos[`nucleo/${arquivo}`] = { ...m.arquivos[`nucleo/${arquivo}`], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
  writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
}

describe('a peça só da CSSL', () => {
  let raiz = ''
  let antes = 0
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
    antes = (await contagens()).objetos
    usarMotor(null)
    raiz = mkdtempSync(join(tmpdir(), 'cssl-pecas-'))
    cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
    const db = new DatabaseSync(join(raiz, 'nucleo/cssl.sqlite'))
    db.exec(`INSERT INTO cssl_registro (uuid, identificador, doi, sitio, sitio_uuid, objeto, contexto, datacao, datacao_inicio, datacao_fim,
               acervo, bibliografia, iconografia, iconografia_lingua)
             VALUES ('${U}', 'Tell Novo 7', NULL, 'Tell Novo', 'S-NOVO', 'Scarab, type A1 (Tufnell/Keel). Material: steatite.', NULL,
               'Unknown.', NULL, NULL, NULL, NULL, 'Ein Löwe.', 'de');
             INSERT INTO cssl_texto_pt VALUES ('${U}', 'objeto', 'Escaravelho, tipo A1 (Tufnell/Keel). Material: esteatita.', '[]', 'machine', 0);
             INSERT INTO cssl_ligacao VALUES ('${U}', '${ITEM}', 'SD00001', '[]', '[]', 'confirmada', NULL);`)
    db.close()
    trocarSha(raiz, 'cssl.sqlite')
    usarMotor(await bancoDeTeste({ raiz }))
    await abrirBanco()
  })
  afterAll(() => {
    usarMotor(null)
    rmSync(raiz, { recursive: true, force: true })
  })

  it('a página: um item da CSSL, com o tipo da primeira frase do objeto em português', async () => {
    const d = (await item('SD00001'))!
    expect(d.numero).toBe('SD00001')
    expect(d.itens).toEqual([expect.objectContaining({ id: ITEM, publicacao: 'CSSL', origem: 'CSSL Tell Novo 7', semFigura: true })])
    expect(d.tipo).toBe('Escaravelho, tipo A1 (Tufnell/Keel)')
    expect((await item(ITEM))!.numero).toBe('SD00001')
    expect(await item('SD00002')).toBeNull()
  })

  it('os resumos, os números do pacote e a contagem', async () => {
    expect(await resumosDosObjetos(['SD00001'])).toEqual([expect.objectContaining({ numero: 'SD00001', itemId: ITEM, origem: 'CSSL Tell Novo 7', sitio: 'Tell Novo' })])
    expect(await numerosDosObjetos()).toContain('SD00001')
    expect((await contagens()).objetos).toBe(antes + 1)
  })

  it('as Coleções: um grupo por sítio, depois dos livros', async () => {
    const todos = await grupos()
    const g = todos.at(-1)!
    expect(g).toMatchObject({ id: 'CSSL-SITIO-S-NOVO', publicacao: 'CSSL', titulo: 'Tell Novo', objetos: 1, periodo: 'Sítios' })
    expect((await grupos('CSSL')).map((x) => x.id)).toEqual(['CSSL-SITIO-S-NOVO'])
    const det = (await grupo('CSSL-SITIO-S-NOVO'))!
    expect(det.itens.map((r) => r.numero)).toEqual(['SD00001'])
  })

  it('a ordem dos sítios ignora «Tell», o artigo e o ʿ', () => {
    expect(chaveDoSitio('Tell el-ʿAjjul')).toBe('ajjul')
    expect(chaveDoSitio('ʿAin al-Basha')).toBe('ain al-basha')
    expect(chaveDoSitio('Acco')).toBe('acco')
  })
})
