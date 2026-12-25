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
import { chaveDoSitio, contagens, grupo, grupos, item, numerosDosItens, numerosDosObjetos, objetosDosSitios, objetosDosSitiosPorPeriodo, primeiraFrase, redirecionamentos, resumosDosItens, resumosDosObjetos, sitio, sitios } from './consultas'

const U = '0000C551-0000-4000-8000-0000000000AA'
const ITEM = `CSSL-${U}`
/** A peça que era só da CSSL e que um livro posto depois também traz: a ligação aponta para o item do livro. */
const V = '0000C551-0000-4000-8000-0000000000BB'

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
             INSERT INTO cssl_ligacao VALUES ('${U}', '${ITEM}', 'SD00001', '[]', '[]', 'confirmada', NULL);
             INSERT INTO cssl_registro (uuid, identificador, doi, sitio, sitio_uuid, objeto, contexto, datacao, datacao_inicio, datacao_fim,
               acervo, bibliografia, iconografia, iconografia_lingua)
             VALUES ('${V}', 'Tell Novo 8', NULL, 'Tell Novo', 'S-NOVO', 'Scarab.', NULL, 'Unknown.', NULL, NULL, NULL, NULL, 'Ein Löwe.', 'de');
             INSERT INTO cssl_ligacao VALUES ('${V}', 'TESTE-0001', 'CA00001', '[]', '[]', 'confirmada', NULL);
             CREATE TABLE cssl_sitio (numero INTEGER PRIMARY KEY, uuid TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, lat REAL, lon REAL, fonte TEXT, alvo TEXT);
             INSERT INTO cssl_sitio VALUES (7777, 'S-NOVO', 'Tell Novo', 32.5, 35.1, 'CSAPI I', NULL);
             INSERT INTO cssl_sitio VALUES (1, 'S-TESTE', 'Tell Probe Teste', 32.0, 35.0, 'CSSL BD 2024', 'TESTE-1');`)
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
    expect(d.tipo).toBe('Escaravelho')
    expect((await item(ITEM))!.numero).toBe('SD00001')
    expect(await item('SD00002')).toBeNull()
  })

  it('o endereço da peça continua a abrir depois de um livro a trazer também', async () => {
    const doLivro = (await item('TESTE-0001'))!
    expect((await item(`CSSL-${V}`))!.numero).toBe(doLivro.numero)
    expect((await numerosDosItens([`CSSL-${V}`, ITEM])).get(`CSSL-${V}`)).toBe('CA00001')
    expect((await resumosDosItens([ITEM, `CSSL-${V}`], 'dada')).map((r) => r.itemId)).toEqual([ITEM, 'TESTE-0001'])
  })

  it('os resumos, os números do pacote e a contagem', async () => {
    // com o sítio do cadastro (N-1, 04/12/2026): `CSSL-<n>`, que as telas resolvem como os do livro
    expect(await resumosDosObjetos(['SD00001'])).toEqual([expect.objectContaining({ numero: 'SD00001', itemId: ITEM, origem: 'CSSL Tell Novo 7', sitio: 'Tell Novo', sitioId: 'CSSL-7777' })])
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

  it('os sítios da CSSL: na lista, na página, nos objetos por sítio e por período, e a mescla no sítio do livro', async () => {
    const lista = await sitios()
    expect(lista.find((x) => x.id === 'CSSL-7777')).toMatchObject({ nome: 'Tell Novo', lat: 32.5, lon: 35.1, objetos: 1 })
    expect(lista.find((x) => x.id === 'CSSL-1')).toMatchObject({ objetos: 0 })
    expect((await sitio('CSSL-7777'))!.objetos.map((r) => r.numero)).toEqual(['SD00001'])
    expect((await objetosDosSitios(['CSSL-7777'])).get('CSSL-7777')!.map((r) => r.numero)).toEqual(['SD00001'])
    expect((await objetosDosSitiosPorPeriodo()).get('CSSL-7777')?.get('SD')).toBe(1)
    expect((await redirecionamentos()).filter((r) => r.de.startsWith('CSSL-'))).toEqual([expect.objectContaining({ de: 'CSSL-1', para: 'TESTE-1', tipo: 'sitio' })])
  })

  it('o título é só a forma, sem a tipologia', () => {
    expect(primeiraFrase('Escaravelho, tipo HC 9/EP 5/Side 22 (Rowe). Material: x.')).toBe('Escaravelho')
    expect(primeiraFrase('Escaravelho (Keel 1995: § 36–127). Material: x.')).toBe('Escaravelho')
    expect(primeiraFrase('Impressão de selo em objeto?')).toBe('Impressão de selo em objeto?')
    expect(primeiraFrase('Escaraboide em forma de ouriço, tipo x.')).toBe('Escaraboide em forma de ouriço')
  })

  it('a ordem dos sítios ignora «Tell», o artigo e o ʿ', () => {
    expect(chaveDoSitio('Tell el-ʿAjjul')).toBe('ajjul')
    expect(chaveDoSitio('ʿAin al-Basha')).toBe('ain al-basha')
    expect(chaveDoSitio('Acco')).toBe('acco')
  })
})
