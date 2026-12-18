// @vitest-environment node
/**
 * A CSSL lida como livro (pedido do usuário, 18/12/2026): os sítios em sequência, e da última peça de um sítio à primeira do
 * seguinte. Sobre uma cópia do pacote sintético com dois sítios só da CSSL.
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
import { grupos, primeiraPecaDaCssl, sitiosVizinhosDaCssl } from './consultas'

const u = (n: number) => `0000C551-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`

function trocarSha(raiz: string, arquivo: string) {
  const bytes = readFileSync(join(raiz, 'nucleo', arquivo))
  const m = JSON.parse(readFileSync(join(raiz, 'nucleo/manifest.json'), 'utf8'))
  m.arquivos[`nucleo/${arquivo}`] = { ...m.arquivos[`nucleo/${arquivo}`], sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
  writeFileSync(join(raiz, 'nucleo/manifest.json'), JSON.stringify(m))
}

describe('a CSSL lida de sítio em sítio', () => {
  let raiz = ''
  beforeAll(async () => {
    raiz = mkdtempSync(join(tmpdir(), 'cssl-leitura-'))
    cpSync(RAIZ_DO_PACOTE_SINTETICO, raiz, { recursive: true })
    const db = new DatabaseSync(join(raiz, 'nucleo/cssl.sqlite'))
    const pecas: [number, string, string, string, string][] = [
      [11, 'Tell Beta 2', 'Tell Beta', 'S-BETA', 'SD00012'],
      [12, 'Tell Beta 1', 'Tell Beta', 'S-BETA', 'SD00011'],
      [13, 'Tell Alfa 1', 'Tell Alfa', 'S-ALFA', 'SD00013'],
      [14, 'Tell Alfa 2', 'Tell Alfa', 'S-ALFA', 'SD00014'],
    ]
    for (const [n, ident, sitio, sitioUuid, objeto] of pecas) {
      db.exec(`INSERT INTO cssl_registro (uuid, identificador, doi, sitio, sitio_uuid, objeto, contexto, datacao, datacao_inicio, datacao_fim,
                 acervo, bibliografia, iconografia, iconografia_lingua)
               VALUES ('${u(n)}', '${ident}', NULL, '${sitio}', '${sitioUuid}', 'Scarab.', NULL, 'Unknown.', NULL, NULL, NULL, NULL, NULL, NULL);
               INSERT INTO cssl_ligacao VALUES ('${u(n)}', 'CSSL-${u(n)}', '${objeto}', '[]', '[]', 'confirmada', NULL);`)
    }
    db.close()
    trocarSha(raiz, 'cssl.sqlite')
    usarMotor(await bancoDeTeste({ raiz }))
    await abrirBanco()
  })
  afterAll(() => {
    usarMotor(null)
    rmSync(raiz, { recursive: true, force: true })
  })

  it('os sítios na ordem do corpus; a primeira peça abre a leitura', async () => {
    expect((await grupos('CSSL')).map((g) => g.titulo)).toEqual(['Tell Alfa', 'Tell Beta'])
    expect(await primeiraPecaDaCssl()).toEqual({ grupoId: 'CSSL-SITIO-S-ALFA', titulo: 'Tell Alfa', numero: 'SD00013' })
  })

  it('do fim de um sítio ao começo do seguinte, e de volta', async () => {
    expect(await sitiosVizinhosDaCssl('CSSL-SITIO-S-ALFA')).toEqual({
      anterior: null,
      proximo: { grupoId: 'CSSL-SITIO-S-BETA', titulo: 'Tell Beta', numero: 'SD00011' },
    })
    expect(await sitiosVizinhosDaCssl('CSSL-SITIO-S-BETA')).toEqual({
      anterior: { grupoId: 'CSSL-SITIO-S-ALFA', titulo: 'Tell Alfa', numero: 'SD00014' },
      proximo: null,
    })
    expect(await sitiosVizinhosDaCssl('GR-TESTE-I-01')).toBeNull()
  })
})
