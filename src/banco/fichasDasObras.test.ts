// @vitest-environment node
/** O título na página da obra: o de cada obra de um autor (`volume.title`), e o do livro quando o volume não tem um. */
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from './cliente'
import { fichasDasObras } from './fichasDasObras'

let raiz = ''
let doLivro = ''
beforeAll(async () => {
  raiz = mkdtempSync(join(tmpdir(), 'fichas-das-obras-'))
  cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
  const arquivo = join(raiz, 'nucleo/pub-TESTEN.sqlite')
  const db = new DatabaseSync(arquivo)
  doLivro = String((db.prepare('SELECT title FROM publication').get() as { title: string }).title)
  db.exec(`ALTER TABLE volume ADD COLUMN title TEXT;
           INSERT INTO volume (publication, volume, ordinal, label, year, title, locator_prefix, authors, section_authors, page_offsets)
             VALUES ('TESTEN', '2999', 99, 'Teste 2999', 2999, 'Segunda obra de teste', 'Teste 2999, ', '[]', '[]', '[[0, 0]]')`)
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

it('a obra com título próprio mostra o dela; a sem, o do livro', async () => {
  const titulos = [...(await fichasDasObras()).values()].filter((f) => f.sigla === 'TESTEN').map((f) => [f.volume, f.titulo])
  expect(titulos).toContainEqual(['2999', 'Segunda obra de teste'])
  expect(titulos.filter(([v]) => v !== '2999').every(([, t]) => t === doLivro)).toBe(true)
  expect(titulos.length).toBeGreaterThan(1)
})
