/**
 * A referência que ninguém viu ainda (sim dele em 29/12/2026, 12:34): o livro cita a obra sem o título, e o título da ficha não foi
 * confirmado. O processamento o diz em `csl.custom.conferir`; a ficha corrigida pelo usuário não tem o campo, e o aviso sai.
 */
const AVISO: Readonly<Record<string, string>> = { titulo: 'título a conferir', 'sem titulo': 'o livro não dá o título' }

export function aConferir(csl: Record<string, unknown> | null | undefined): string | null {
  const custom = csl?.custom as { conferir?: unknown } | null | undefined
  return typeof custom?.conferir === 'string' ? (AVISO[custom.conferir] ?? null) : null
}
