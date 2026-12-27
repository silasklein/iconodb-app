// @vitest-environment node
/**
 * A peça que o próprio texto lê (pedido do usuário de 23/12/2026, 19:28: «it should read as the other books»): a figura dela na
 * mesma página do texto, sem um passo só com a imagem. Sobre uma cópia do pacote sintético em que o texto corrido lê o G 12
 * (a seção K2.B.III.2, e a K2.A antes) e o G 13 (a K3.A), sem descrição de catálogo.
 */
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from './cliente'
import { lugarNoLivroEmCapitulos, passoDaLeitura, passoDoItem, rotaDaEntrada, rotaDoTrecho } from './leitura'

const S = 'TESTEN'
const TRECHO = 'PA-TESTEN-K2.B.III.2-txt-1'

describe('a peça lida no texto corrido do livro em capítulos', () => {
  let raiz = ''
  beforeAll(async () => {
    raiz = mkdtempSync(join(tmpdir(), 'pecas-no-texto-'))
    cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
    const arquivo = join(raiz, 'nucleo/pub-TESTEN.sqlite')
    const db = new DatabaseSync(arquivo)
    db.exec(`DELETE FROM passage_item WHERE role = 'describes' AND item_id IN ('TESTEN-G0012', 'TESTEN-G0013');
             DELETE FROM passage_item WHERE passage_id = '${TRECHO}' AND item_id = 'TESTEN-G0012';
             INSERT INTO passage_item (passage_id, item_id, role) VALUES ('${TRECHO}', 'TESTEN-G0012', 'describes'), ('PA-TESTEN-K2.A-txt-1', 'TESTEN-G0012', 'describes'),
               ('PA-TESTEN-K3.A-txt-1', 'TESTEN-G0013', 'describes'), ('PA-TESTEN-ANH-nota-1', 'TESTEN-G0013a', 'describes'), ('PA-TESTEN-K2-nota-1', 'TESTEN-G0013', 'describes');
             UPDATE item SET heading_path = (SELECT heading_path FROM passage WHERE id = '${TRECHO}') WHERE id = 'TESTEN-G0012';`)
    db.close()
    const bytes = readFileSync(arquivo)
    const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
    m.arquivos['nucleo/pub-TESTEN.sqlite'] = { ...m.arquivos['nucleo/pub-TESTEN.sqlite'], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
    writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
    usarMotor(await bancoDeTeste({ raiz }))
  })
  afterAll(() => {
    usarMotor(null)
    rmSync(raiz, { recursive: true, force: true })
  })

  it('a figura entra na faixa da seção que a lê, com as que ela cita', async () => {
    const p = await passoDaLeitura(S, { trecho: TRECHO })
    expect(p!.secao!.referencias.map((r) => r.itemId)).toContain('TESTEN-G0012')
    expect(p!.figuras.length).toBe(p!.secao!.referencias.length)
    // a que só a K3.A lê não entra nesta seção
    expect(p!.secao!.referencias.map((r) => r.itemId)).not.toContain('TESTEN-G0013')
  })

  it('não há passo só com a imagem: o bloco do catálogo só tem a entrada com descrição', async () => {
    const g13a = await passoDaLeitura(S, { entrada: 'G13a' })
    expect(g13a!.tipo).toBe('entrada')
    expect(g13a!.posicao).toMatchObject({ n: 1, total: 1 })
    expect(g13a!.anterior!.rota).toBe(rotaDoTrecho(S, 'PA-TESTEN-K3.A-txt-1'))
  })

  it('o endereço que a peça tinha e o «No livro» levam ao trecho da seção dela', async () => {
    const p = await passoDaLeitura(S, { entrada: 'G12' })
    expect(p).toMatchObject({ tipo: 'texto', alvo: TRECHO })
    expect(await passoDoItem('TESTEN-G0012')).toBe(rotaDoTrecho(S, TRECHO))
    expect((await lugarNoLivroEmCapitulos('TESTEN-G0012'))!.rota).toBe(rotaDoTrecho(S, TRECHO))
    // sem trecho no caminho de títulos da peça, o primeiro que a lê; a entrada com descrição fica como estava
    expect(await passoDoItem('TESTEN-G0013')).toBe(rotaDoTrecho(S, 'PA-TESTEN-K3.A-txt-1'))
    expect(await passoDoItem('TESTEN-G0013a')).toBe(rotaDaEntrada(S, 'G13a'))
  })
  it('a peça que só uma nota lê não tem um passo com a imagem só: o endereço dela leva à nota', async () => {
    const arquivo = join(raiz, 'nucleo/pub-TESTEN.sqlite')
    const db = new DatabaseSync(arquivo)
    db.exec(`DELETE FROM passage_item WHERE item_id = 'TESTEN-G0013a' AND role = 'describes' AND passage_id LIKE '%-cat-%'`)
    db.close()
    const bytes = readFileSync(arquivo)
    const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
    m.arquivos['nucleo/pub-TESTEN.sqlite'] = { ...m.arquivos['nucleo/pub-TESTEN.sqlite'], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
    writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
    usarMotor(await bancoDeTeste({ raiz }))
    expect(await passoDoItem('TESTEN-G0013a')).toBe(rotaDoTrecho(S, 'PA-TESTEN-ANH-nota-1'))
    expect((await passoDaLeitura(S, { entrada: 'G13a' }))!.tipo).toBe('texto')
    // a que o texto também lê continua com o texto, e não com a nota
    expect(await passoDoItem('TESTEN-G0013')).toBe(rotaDoTrecho(S, 'PA-TESTEN-K3.A-txt-1'))
  })

  it('no catálogo em que cada entrada é uma seção, a peça de que o livro só dá os dados fica nela, e não num passo a mais', async () => {
    const arquivo = join(raiz, 'nucleo/pub-TESTEN.sqlite')
    const db = new DatabaseSync(arquivo)
    const colunas = (db.prepare(`SELECT name FROM pragma_table_info('passage') WHERE name NOT IN ('id', 'locator')`).all() as { name: string }[]).map((c) => c.name).join(', ')
    db.exec(`DELETE FROM passage_item WHERE item_id = 'TESTEN-G0013a';
             INSERT INTO passage (id, locator, ${colunas}) SELECT 'PA-TESTEN-2099-KAT.0013-txt-1', '2099-KAT.0013', ${colunas} FROM passage WHERE id = 'PA-TESTEN-K3.A-txt-1';
             INSERT INTO author_group (id, publication, volume, ordinal, path, title_de, parent_id, numero)
               SELECT 'GR-TESTEN-KAT13', publication, volume, 90, 'KAT13', 'Teste', id, '' FROM author_group WHERE publication = 'TESTEN' AND parent_id IS NULL ORDER BY ordinal DESC LIMIT 1;
             INSERT INTO author_group_passage (group_id, passage_id, ordinal) VALUES ('GR-TESTEN-KAT13', 'PA-TESTEN-2099-KAT.0013-txt-1', 1);
             INSERT INTO author_group_item (group_id, item_id, ordinal) VALUES ('GR-TESTEN-KAT13', 'TESTEN-G0013a', 1);`)
    db.close()
    const bytes = readFileSync(arquivo)
    const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
    m.arquivos['nucleo/pub-TESTEN.sqlite'] = { ...m.arquivos['nucleo/pub-TESTEN.sqlite'], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
    writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
    usarMotor(await bancoDeTeste({ raiz }))
    expect(await passoDoItem('TESTEN-G0013a')).toBe(rotaDoTrecho(S, 'PA-TESTEN-2099-KAT.0013-txt-1'))
  })
})
