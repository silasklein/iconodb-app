// @vitest-environment node
/**
 * A introdução do sítio no catálogo (CSAPI I–V, CSAJ, CSSL VI; pedido do usuário, 30/11/2026) na página do sítio: a seção
 * «Introdução ao sítio» com a obra e a página, o português, a chave «Mostrar o alemão» e a tabela de estratos. Sobre uma
 * cópia do pacote sintético com a tabela `sitio_introducao`; o pacote sem ela não mostra nada.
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
import { introducoesDosSitios } from './consultas'
import { blocosDoTexto, fonteDaIntroducao } from '../sitios/Introducao'

const PT = 'Árabe: tell probe; c. 5 km a norte de Akko; 1585/2585.\n\nEscavações a cargo da IAA.\n\n| Estrato | Período |\n| --- | --- |\n| IV | BT IIA |\n| III | Ferro I |'
const DE = 'Arabisch: tell probe; ca. 5 km nördlich von Akko; 1585/2585. Ausgrabungen im Auftrag der IAA.'

describe('a introdução do sítio', () => {
  let raiz = ''
  beforeAll(async () => {
    raiz = mkdtempSync(join(tmpdir(), 'intro-'))
    cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
    const db = new DatabaseSync(join(raiz, 'nucleo/cssl.sqlite'))
    db.exec(`CREATE TABLE sitio_introducao (numero INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, livro TEXT NOT NULL, pagina INTEGER,
               nome TEXT NOT NULL, lingua TEXT NOT NULL, original TEXT NOT NULL, texto_pt TEXT, estado TEXT);`)
    db.prepare('INSERT INTO sitio_introducao VALUES (?,?,?,?,?,?,?,?,?)').run(1, 'INTRO-001', 'CSAPI IV', 124, 'Tell Probe', 'de', DE, PT, 'machine')
    db.prepare('INSERT INTO sitio_introducao VALUES (?,?,?,?,?,?,?,?,?)').run(2, 'INTRO-002', 'CSAJ', 6, 'Tall Zwei', 'de', 'Tall Zwei: 2306.1652.', null, null)
    db.close()
    const bytes = readFileSync(join(raiz, 'nucleo/cssl.sqlite'))
    const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
    m.arquivos['nucleo/cssl.sqlite'] = { ...m.arquivos['nucleo/cssl.sqlite'], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
    writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
    usarMotor(await bancoDeTeste({ raiz }))
    await abrirBanco()
  })
  afterAll(() => {
    usarMotor(null)
    rmSync(raiz, { recursive: true, force: true })
  })

  it('a consulta: pelo número do sítio em qualquer id (livro ou CSSL), uma por número', async () => {
    const r = await introducoesDosSitios(['TESTE-1', 'CSSL-1', 'CSSL-2', 'X-9', 'sitio-novo'])
    expect(r.map((i) => [i.numero, i.livro, i.textoPt !== null])).toEqual([
      [1, 'CSAPI IV', true],
      [2, 'CSAJ', false],
    ])
    expect(await introducoesDosSitios(['TESTE-3'])).toEqual([])
  })

  it('a fonte e os blocos (parágrafos e a tabela)', () => {
    expect(fonteDaIntroducao({ livro: 'CSAPI IV', pagina: 124 })).toBe('Keel 2013 (CSAPI IV), p. 124')
    expect(fonteDaIntroducao({ livro: 'CSSL VI', pagina: 3 })).toBe('CSSL VI (2025), p. 3')
    const b = blocosDoTexto(PT)
    expect(b.map((x) => x.tipo)).toEqual(['paragrafo', 'paragrafo', 'tabela'])
    expect(b[2]).toEqual({ tipo: 'tabela', cabecalho: ['Estrato', 'Período'], linhas: [['IV', 'BT IIA'], ['III', 'Ferro I']] })
  })
})
