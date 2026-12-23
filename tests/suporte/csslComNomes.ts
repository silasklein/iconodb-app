/// <reference types="node" />
/**
 * Uma cópia do pacote sintético com a camada dos nomes (iconodb/nomes/pacote.py): no `comum.sqlite`, os verbetes de nome
 * pessoal (Gemarias, Safã, Aza), o elemento «-yhw» (filho de «JHWH») e as tabelas `nome_pessoal` e `nome_elemento`; no
 * `cssl.sqlite`, a inscrição e os nomes do Teste-CSSL 1 (PE00005: dono Gemarias, pai Safã) e do Teste-CSSL 2 (F200002: dono
 * Aza, lido ʿzʾ pelo PN e pelo Onomasticon, «servo do rei»); no `busca.sqlite`, os documentos dos verbetes novos.
 */
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { RAIZ_DO_PACOTE_SINTETICO } from './fonteDeTeste'

export const U1 = '0000C551-0000-4000-8000-000000000001'
export const U2 = '0000C551-0000-4000-8000-000000000002'
export const JHWH = 'GL-990100'
export const GEMARIAS = 'GL-990101'
export const SAFA = 'GL-990102'
export const AZA = 'GL-990103'
export const YHW = 'GL-990110'
export const UZA = 'GL-990104'
export const SERVO = 'GL-990120'
export const FILHO = 'GL-990121'

const COMUM = `
CREATE TABLE nome_pessoal (gl_id TEXT PRIMARY KEY, grupo TEXT NOT NULL, linguas TEXT NOT NULL, transliteracao TEXT NOT NULL,
  lema TEXT, no_onomasticon INTEGER NOT NULL, fora_da_cssl TEXT);
CREATE TABLE nome_elemento (gl_id TEXT NOT NULL, elemento_gl TEXT NOT NULL, elemento TEXT NOT NULL, forma_he TEXT,
  posicao TEXT NOT NULL, tipo TEXT NOT NULL, divindade_gl TEXT, fonte TEXT NOT NULL, incerto INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (gl_id, elemento_gl));
INSERT INTO glossary_entry (id, kind, pt, pt_proposed, de, en, he, variants, definition, iconclass, sssl, mediation, parent_id, status) VALUES
  ('${JHWH}', 'name', 'JHWH', 'JHWH', 'JHWH', 'YHWH', 'יהוה', '["JHWH","Javé","Yahweh","yhwh"]', NULL, '[]', '[]', '[]', NULL, 'approved'),
  ('${GEMARIAS}', 'name', 'Gemarias', 'Gemarias', 'Gemarjahu', 'Gemaryahu', 'גמריהו', '["gmryhw","gmrjhw","Gemarjahu"]', 'Nome pessoal (inscrições de selos da CSSL).', '[]', '[]', '[]', NULL, 'proposed'),
  ('${SAFA}', 'name', 'Safã', 'Safã', 'Schafan', 'Shaphan', 'שפן', '["špn","Schafan"]', 'Nome pessoal (inscrições de selos da CSSL).', '[]', '[]', '[]', NULL, 'proposed'),
  ('${AZA}', 'name', 'Aza', 'Aza', 'Aza', 'Aza', 'עזע', '["ʿzʿ","Aza","ʿzʾ","עזא"]', 'Nome pessoal (inscrições de selos da CSSL).', '[]', '[]', '[]', NULL, 'proposed'),
  ('${UZA}', 'name', 'Uza', 'Uza', 'Uza', 'Uzza', 'עזא', '["ʿzʾ","Uza"]', 'Nome pessoal (inscrições de selos da CSSL).', '[]', '[]', '[]', NULL, 'proposed'),
  ('${SERVO}', 'concept', 'servo do rei', 'servo do rei', 'Knecht des Königs', NULL, NULL, '["Knecht des Königs"]', 'Título de pessoa nas inscrições de selos (CSSL).', '[]', '[]', '[]', NULL, 'proposed'),
  ('${FILHO}', 'concept', 'filho', 'filho', 'Sohn', 'son', NULL, '["Sohn"]', NULL, '[]', '[]', '[]', NULL, 'proposed'),
  ('${YHW}', 'name', '-yhw', '-yhw', '-jhw', '-yhw', 'יהו', '["-yhw","yhw","jhw","יהו"]', 'Elemento teofórico (sufixo) de nomes pessoais: JHWH.', '[]', '[]', '[]', '${JHWH}', 'proposed');
INSERT INTO nome_pessoal VALUES
  ('${GEMARIAS}', 'semitico', '["hebraico"]', 'gmryhw', '${GEMARIAS}', 6, '5 óstracos (Arad ×3, Jerusalém, Laquis) · Onomasticon.net'),
  ('${SAFA}', 'semitico', '["hebraico"]', 'špn', '${SAFA}', 3, NULL),
  ('${AZA}', 'semitico', '["hebraico"]', 'ʿzʿ', '${AZA}', 0, NULL),
  ('${UZA}', 'semitico', '["hebraico"]', 'ʿzʾ', '${UZA}', 0, NULL);
INSERT INTO nome_elemento VALUES ('${GEMARIAS}', '${YHW}', 'yhw', 'יהו', 'sufixo', 'divindade', '${JHWH}', 'onomasticon', 0);`

const CSSL = `
CREATE TABLE inscricao (uuid TEXT NOT NULL, ordem INTEGER NOT NULL, fonte TEXT NOT NULL, estado TEXT NOT NULL, leitura TEXT NOT NULL,
  leitura_he TEXT, traducao_pt TEXT, autor TEXT, ref TEXT, lingua TEXT, lingua_fonte TEXT, PRIMARY KEY (uuid, ordem));
CREATE TABLE nome_na_inscricao (uuid TEXT NOT NULL, posicao INTEGER NOT NULL, papel TEXT NOT NULL, genero TEXT, gl_id TEXT,
  leitura TEXT NOT NULL, fragmento INTEGER NOT NULL DEFAULT 0, titulo TEXT, fontes TEXT NOT NULL, alternativas TEXT NOT NULL,
  identificacao TEXT, outras TEXT, elementos TEXT, titulos TEXT, PRIMARY KEY (uuid, posicao));
INSERT INTO inscricao VALUES
  ('${U1}', 0, 'CSSL', 'principal', 'lgmryhw / <b>n špn', 'לגמריהו / <ב>ן שפן', '(Pertencente) a Gemarjahu, o fi(lho) de Shafan', NULL, NULL, 'hebraico', 'Avigad e Sass 1997, nº 470'),
  ('${U1}', 1, 'ONOM', 'conferencia', 'gmryhw · špn', 'גמריהו · שפן', NULL, NULL, 'bula 4016 · Avigad and Sass 1997: 191', 'hebraico', 'Avigad e Sass 1997, nº 470'),
  ('${U1}', 2, 'CSSL', 'anterior', 'lgmryh / bn špn', NULL, NULL, 'Teste, Autor', NULL, 'hebraico', 'Avigad e Sass 1997, nº 470'),
  ('${U2}', 0, 'CSSL', 'principal', 'lʿzʿ ʿbd hmlk', 'לעזע עבד המלך', '(Pertencente) a Aza, servo do rei', NULL, NULL, 'aramaico ou amonita', 'Avigad e Sass 1997, nº 1110'),
  ('${U2}', 1, 'PN', 'conferencia', 'lʿzʾ ʿbd hmlk', 'לעזא עבד המלך', NULL, NULL, 'WSS 441', 'aramaico ou amonita', 'Avigad e Sass 1997, nº 1110');
CREATE TABLE palavra_na_inscricao (uuid TEXT NOT NULL, ordem INTEGER NOT NULL, inicio INTEGER NOT NULL, fim INTEGER NOT NULL, gl_id TEXT NOT NULL, PRIMARY KEY (uuid, ordem, inicio));
INSERT INTO palavra_na_inscricao VALUES ('${U1}', 0, 16, 25, '${GEMARIAS}'), ('${U1}', 0, 29, 36, '${FILHO}');
INSERT INTO nome_na_inscricao VALUES
  ('${U1}', 0, 'dono', 'm', '${GEMARIAS}', 'gmryhw', 0, NULL, '["CSSL","ONOM"]', '[]',
   '{"juizo":"possivel","pessoa":"Gemarias, filho de Safã (Jr 36,10.12.25)","quote":"vgl. Jeremia 36:10"}', NULL, NULL, NULL),
  ('${U1}', 1, 'genitor', 'm', '${SAFA}', 'špn', 0, NULL, '["CSSL","ONOM"]', '[]', NULL, NULL, NULL, NULL),
  ('${U2}', 0, 'dono', 'm', '${AZA}', 'ʿzʿ', 0, '{"de":"Knecht des Königs","pt":"servo do rei","en":"servant of the king"}',
   '["CSSL"]', '["${UZA}"]', NULL, '[{"fonte":"PN","leitura":"ʿzʾ","he":"עזא"}]', NULL, '["${SERVO}"]'),
  ('${U2}', 1, 'genitor', 'm', NULL, 'b[', 1, NULL, '["CSSL"]', '[]', NULL, NULL, NULL, NULL),
  ('${U2}', 2, 'avo', 'm', NULL, '(z)kryw', 1, NULL, '["CSSL"]', '[]', NULL, NULL, '["${YHW}"]', NULL);`

// os documentos da busca (texto já dobrado, como `iconodb.search.fold.index_text`)
const DOCS: [string, string, string][] = [
  [JHWH, 'JHWH', 'jhwh jhwh yhwh יהוה jhwh jave yahweh yhwh'],
  [GEMARIAS, 'Gemarias', 'gemarias gemarjahu gemaryahu גמריהו gmryhw gmrjhw gemarjahu'],
  [SAFA, 'Safã', 'safa schafan shaphan שפן spn schafan'],
  [AZA, 'Aza', 'aza aza aza עזע z aza z עזא'],
  [FILHO, 'filho', 'filho sohn son'],
  [SERVO, 'servo do rei', 'servo do rei servo do rei knecht des konigs knecht des konigs'],
  [UZA, 'Uza', 'uza uza uza uzza עזא z uza'],
  [YHW, '-yhw', '-yhw -jhw -yhw יהו -yhw yhw jhw יהו'],
]

function trocarSha(raiz: string, arquivo: string) {
  const bytes = readFileSync(join(raiz, 'nucleo', arquivo))
  const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
  m.arquivos[`nucleo/${arquivo}`] = { ...m.arquivos[`nucleo/${arquivo}`], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
  writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
}

/** A pasta do pacote copiado e com os nomes; `limpar` a apaga. */
export function pacoteComNomes(): { raiz: string; limpar: () => void } {
  const raiz = mkdtempSync(join(tmpdir(), 'cssl-nomes-'))
  cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
  const comum = new DatabaseSync(join(raiz, 'nucleo/comum.sqlite'))
  comum.exec(COMUM)
  comum.close()
  const cssl = new DatabaseSync(join(raiz, 'nucleo/cssl.sqlite'))
  cssl.exec(CSSL)
  cssl.close()
  const busca = new DatabaseSync(join(raiz, 'nucleo/busca.sqlite'))
  const { m } = busca.prepare('SELECT max(rowid) AS m FROM doc').get() as { m: number }
  DOCS.forEach(([id, rotulo, texto], i) => {
    busca.prepare('INSERT INTO doc VALUES (?, ?, ?, NULL, NULL, ?)').run(m + 1 + i, 'verbete', id, rotulo)
    busca.prepare('INSERT INTO fts (rowid, texto) VALUES (?, ?)').run(m + 1 + i, texto)
  })
  busca.close()
  for (const a of ['comum.sqlite', 'cssl.sqlite', 'busca.sqlite']) trocarSha(raiz, a)
  return { raiz, limpar: () => rmSync(raiz, { recursive: true, force: true }) }
}
