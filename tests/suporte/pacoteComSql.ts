/// <reference types="node" />
/**
 * O pacote sintético com SQL aplicado a alguns bancos do núcleo (`{ 'pub-TESTE': 'INSERT …' }`): uma cópia de tests/fixtures/pacote
 * numa pasta temporária, com o manifesto de sha256 novos. Só os testes importam este arquivo; nada do repositório muda.
 */
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { RAIZ_DO_PACOTE_SINTETICO } from './fonteDeTeste'

/** Os bytes do banco com o SQL aplicado (o sqlite-wasm do app, em memória: o `node:sqlite` não passa pelo Vite). */
async function comSql(bytes: Uint8Array, sql: string): Promise<Uint8Array> {
  const sqlite3 = await sqlite3InitModule()
  const { capi, wasm } = sqlite3
  const db = new sqlite3.oo1.DB(':memory:')
  try {
    const p = wasm.allocFromTypedArray(bytes)
    const rc = capi.sqlite3_deserialize(db.pointer!, 'main', p, bytes.byteLength, bytes.byteLength, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE)
    if (rc !== 0) throw new Error(`sqlite ${rc}`)
    db.exec(sql)
    return new Uint8Array(capi.sqlite3_js_db_export(db.pointer!))
  } finally {
    db.close()
  }
}

export async function pacoteComSql(bancos: Readonly<Record<string, string>>): Promise<string> {
  const raiz = mkdtempSync(join(tmpdir(), 'iconodb-sql-'))
  mkdirSync(join(raiz, 'nucleo'))
  const manifesto = JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/manifest.json'), 'utf8')) as {
    arquivos: Record<string, { sha256: string; bytes: number }>
  }
  for (const caminho of Object.keys(manifesto.arquivos)) {
    if (caminho.startsWith('nucleo/')) copyFileSync(join(RAIZ_DO_PACOTE_SINTETICO, caminho), join(raiz, caminho))
  }
  for (const [banco, sql] of Object.entries(bancos)) {
    const caminho = `nucleo/${banco}.sqlite`
    const bytes = await comSql(new Uint8Array(readFileSync(join(raiz, caminho))), sql)
    writeFileSync(join(raiz, caminho), bytes)
    manifesto.arquivos[caminho] = { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.byteLength }
  }
  writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(manifesto))
  return raiz
}
