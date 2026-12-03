/// <reference types="node" />
/**
 * Uma cópia do pacote sintético com as hipóteses da CSSL (segunda passada da CSSL, Tarefa 6): as tabelas do livro no
 * `cssl.sqlite` (o esquema de `iconodb.cssl.hipoteses`), uma peça só da CSSL (SD00001, «Tell Novo 7») e três hipóteses com
 * o verbete GL-900001: uma do registro ligado Teste-CSSL 1 (PE00005) e duas da peça nova, em inglês (uma sobre um elemento).
 */
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { RAIZ_DO_PACOTE_SINTETICO } from './fonteDeTeste'

export const U1 = '0000C551-0000-4000-8000-000000000001'
export const U = '0000C551-0000-4000-8000-0000000000AA'
export const ITEM = `CSSL-${U}`
export const AUTOR = 'CSSL (Keel e colaboradores)'

const ESQUEMA = `CREATE TABLE IF NOT EXISTS element (
    id           TEXT PRIMARY KEY,
    label        TEXT NOT NULL,
    label_pt     TEXT,
    parent_id    TEXT,
    target_type  TEXT NOT NULL CHECK (target_type IN ('item', 'artifact')),
    target_id    TEXT NOT NULL,                  -- 'CSSL-<uuid>'
    region_state TEXT NOT NULL DEFAULT 'region_pending'
);
CREATE INDEX IF NOT EXISTS element_alvo ON element (target_id);
CREATE TABLE IF NOT EXISTS hypothesis (
    id               TEXT PRIMARY KEY,
    target_type      TEXT NOT NULL CHECK (target_type IN ('item', 'artifact', 'element')),
    target_id        TEXT NOT NULL,
    level            TEXT NOT NULL CHECK (level IN ('pre_iconographic', 'iconographic', 'iconological')),
    modality         TEXT NOT NULL CHECK (modality IN ('asserted', 'probable', 'possible', 'questioned')),
    source           TEXT NOT NULL DEFAULT 'publication',
    publication      TEXT,                       -- 'CSSL'
    locator          TEXT,                       -- 'CSSL Acco 4'
    passage_id       TEXT,                       -- NULL: a descrição é cssl_registro.iconografia
    quote            TEXT,
    quote_start      INTEGER,                    -- em code points, no original
    quote_end        INTEGER,
    cited_from_item  TEXT,
    supersedes_id    TEXT,
    verification     TEXT NOT NULL DEFAULT 'recorded',
    religiosity      TEXT,
    strategies       TEXT,
    level_auto       TEXT,
    uuid             TEXT NOT NULL,              -- o registro (também para reingerir o bloco)
    citacao_relatada TEXT                        -- a citação de uma posição relatada, como escrita na anotação
);
CREATE INDEX IF NOT EXISTS hypothesis_uuid ON hypothesis (uuid);
CREATE TABLE IF NOT EXISTS hypothesis_author (
    hypothesis_id TEXT NOT NULL,
    author        TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'author' CHECK (role IN ('author', 'reported', 'reporter')),
    PRIMARY KEY (hypothesis_id, author)
);
CREATE TABLE IF NOT EXISTS hypothesis_term (
    hypothesis_id TEXT NOT NULL,
    glossary_id   TEXT NOT NULL,
    ordinal       INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (hypothesis_id, glossary_id)
);
CREATE INDEX IF NOT EXISTS hypothesis_term_gl ON hypothesis_term (glossary_id);
CREATE TABLE IF NOT EXISTS hypothesis_anchor_pt (
    hypothesis_id TEXT PRIMARY KEY,
    unit_id       TEXT NOT NULL,
    gl_id         TEXT,
    pt_start      INTEGER,
    pt_end        INTEGER,
    metodo        TEXT NOT NULL CHECK (metodo IN ('termo', 'sem_termo', 'termo_ausente'))
);`

function trocarSha(raiz: string, arquivo: string) {
  const bytes = readFileSync(join(raiz, 'nucleo', arquivo))
  const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
  m.arquivos[`nucleo/${arquivo}`] = { ...m.arquivos[`nucleo/${arquivo}`], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
  writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
}


/** A pasta do pacote copiado e modificado; `limpar` a apaga. */
export function pacoteComHipotesesDaCssl(): { raiz: string; limpar: () => void } {
  const raiz = mkdtempSync(join(tmpdir(), 'cssl-hipoteses-'))
  cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
  // por `require`: o pacote node:sqlite não entra no bundle dos testes de tela (ambiente jsdom)
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
  const db = new DatabaseSync(join(raiz, 'nucleo/cssl.sqlite'))
  db.exec(`INSERT INTO cssl_registro (uuid, identificador, doi, sitio, sitio_uuid, objeto, contexto, datacao, datacao_inicio, datacao_fim,
             acervo, bibliografia, iconografia, iconografia_lingua)
           VALUES ('${U}', 'Tell Novo 7', NULL, 'Tell Novo', 'S-NOVO', 'Scarab.', NULL, 'Unknown.', NULL, NULL, NULL, NULL,
             'Standing god, probably Horus, before him a lion.', 'en');
           INSERT INTO cssl_ligacao VALUES ('${U}', '${ITEM}', 'SD00001', '[]', '[]', 'confirmada', NULL);
           -- o registro 1 ligado também a um segundo objeto (como 9 registros reais: final review, item 4)
           INSERT INTO cssl_ligacao VALUES ('${U1}', 'TESTEG-0002', 'F200002', '["TESTEG"]', '[]', 'confirmada', NULL);
           ${ESQUEMA}
           INSERT INTO element (id, label, label_pt, parent_id, target_type, target_id) VALUES ('EL-990001', 'god', 'deus', NULL, 'item', '${ITEM}');
           INSERT INTO hypothesis (id, target_type, target_id, level, modality, publication, locator, quote, quote_start, quote_end, uuid)
             VALUES ('HY-990001', 'item', 'CSSL-${U1}', 'iconographic', 'asserted', 'CSSL', 'CSSL Teste-CSSL 1', 'leão-de-teste', 3, 16, '${U1}'),
                    ('HY-990002', 'element', 'EL-990001', 'iconographic', 'probable', 'CSSL', 'CSSL Tell Novo 7', 'probably Horus', 14, 28, '${U}'),
                    ('HY-990003', 'item', '${ITEM}', 'pre_iconographic', 'asserted', 'CSSL', 'CSSL Tell Novo 7', 'a lion', 41, 47, '${U}');
           INSERT INTO hypothesis_term VALUES ('HY-990001', 'GL-900001', 1), ('HY-990002', 'GL-900001', 1), ('HY-990003', 'GL-900001', 1);
           INSERT INTO hypothesis_author VALUES ('HY-990001', '${AUTOR}', 'author'), ('HY-990002', '${AUTOR}', 'author'),
             ('HY-990003', '${AUTOR}', 'author');`)
  db.close()
  trocarSha(raiz, 'cssl.sqlite')
  return { raiz, limpar: () => rmSync(raiz, { recursive: true, force: true }) }
}
