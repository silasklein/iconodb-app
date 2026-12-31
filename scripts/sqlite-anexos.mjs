/**
 * O limite de bancos anexados do sqlite-wasm: 10 de fábrica (SQLITE_MAX_ATTACHED). O app anexa ao comum um banco por livro,
 * a busca e a CSSL; com o 9º livro (o MAQ II, 17/12/2026) passou de 10 e o banco não abria («too many attached databases»).
 *
 * Este script sobe o limite rígido para 60 no `sqlite3.wasm` do pacote npm: troca o valor de SQLITE_MAX_ATTACHED na tabela
 * `aHardLimit` (a sequência de limites, única no binário). Roda antes do build, dos testes e do dev (o CI instala com
 * `--ignore-scripts`). Idempotente; recusa um binário em que a sequência não esteja onde se espera.
 *
 * Por que 60 serve (01/01/2027; foi 30 até ali, e com Negbi, Moorey e os quatro excertos o pacote tem 33 bancos): compilado com o
 * limite de fábrica, o SQLite guarda «que bancos a consulta usa» (`yDbMask`) num inteiro de 32 bits, e no WebAssembly o deslocamento
 * é módulo 32: o banco 34 usa o bit do 2, o 33 o do `temp`, o 32 o do `main`. A máscara só decide em que bancos a consulta abre a
 * transação e confere o esquema (`sqlite3FinishCoding`), e em que bancos ela escreve. Com o bit repetido a consulta abre leitura
 * também no outro banco do par: a mais, nunca a menos. Escrever é que não pode (abriria a escrita nos dois), e o app não escreve
 * nestes bancos: eles abrem só para leitura, e a busca do usuário tem a sua própria conexão. Teste: src/banco/anexos.test.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const LIMITE = 60
const ANTES = [10, 30]
const require = createRequire(import.meta.url)
const pasta = dirname(require.resolve('@sqlite.org/sqlite-wasm/package.json'))
const arquivo = join(pasta, 'dist', 'sqlite3.wasm')
const b = readFileSync(arquivo)
// aHardLimit: LENGTH, SQL_LENGTH, COLUMN, EXPR_DEPTH, COMPOUND_SELECT, VDBE_OP, FUNCTION_ARG, ATTACHED, …
const cabeca = Buffer.alloc(24)
;[1000000000, 1000000000, 2000, 1000, 500, 250000000].forEach((v, i) => cabeca.writeInt32LE(v, i * 4))
const pos = b.indexOf(cabeca)
if (pos < 0 || b.indexOf(cabeca, pos + 1) >= 0) throw new Error(`sqlite-anexos: a tabela de limites não está em ${arquivo}`)
const onde = pos + 28
const atual = b.readInt32LE(onde)
if (atual === LIMITE) {
  console.log(`sqlite-anexos: limite já é ${LIMITE}`)
} else if (ANTES.includes(atual)) {
  b.writeInt32LE(LIMITE, onde)
  writeFileSync(arquivo, b)
  console.log(`sqlite-anexos: limite de anexos ${atual} → ${LIMITE}`)
} else {
  throw new Error(`sqlite-anexos: valor inesperado ${atual} no lugar de SQLITE_MAX_ATTACHED`)
}
