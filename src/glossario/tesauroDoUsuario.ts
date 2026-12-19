/**
 * O que a pessoa decide sobre o lugar de um verbete no tesauro (facetas do glossário, 18/12/2026; telas aprovadas pelo
 * usuário). Puro: sem React, sem IndexedDB.
 *
 * FORMATO DOS CAMPOS (novo; para o porte em Python: `user-import`, CAMPOS_DO_VERBETE). Registro `verbete`, um `alterar` por
 * campo, gravado na hora; ganha, por campo, a escrita de maior hlc (a fusão de sempre). Escrever `null` volta ao que o pacote
 * diz. Valem para os verbetes do pacote e para os do usuário; nada do pacote é reescrito.
 * - `faceta`: o código de uma faceta ou subfaceta do pacote (`glossary_facet.code`, ex.: "seres.divinos"); `null` = a faceta
 *   do pacote. Um código que o pacote não conhece não vale (o verbete fica com a do pacote).
 * - `relacaoComPai`: "generica" | "instancia" | "interpreta" (→ `broader_type`); `null` = a do pacote. «interpreta» tira o
 *   verbete da árvore do termo mais amplo (ele fica, como raiz, na faceta dele).
 * - `relacionado:<id>` (skos:related): "ligado" | "recusado"; `null` = nada decidido (a sugestão volta a aparecer, se o pacote
 *   a sugere). A relação é simétrica e fica gravada num registro só: o do MENOR dos dois ids (comparação de texto, `<`),
 *   com o maior no nome do campo. Assim, o par tem um valor só, e a fusão de sempre decide entre dois aparelhos.
 * - `correspondencia:<esquema>:<codigo>` (esquema `iconclass` | `sssl`; o código como está no verbete): o tipo da
 *   correspondência, "exata" | "proxima" | "mais_ampla" | "mais_especifica" | "relacionada" (skos:exactMatch, closeMatch,
 *   broadMatch, narrowMatch, relatedMatch); `null` = não dito.
 * - `termoMaisAmplo` (19/12/2026): o id do verbete que a pessoa pôs como termo mais amplo (skos:broader), em qualquer verbete,
 *   também nos dos livros; `null` = o do pacote. Vale sobre o pai do pacote na árvore, na trilha e no «Lugar no tesauro».
 *   O próprio id não vale.
 * Leitura: valor fora da lista = não escrito.
 */
import type { RelacaoComPai } from '../banco/tipos'
import type { Estado } from '../usuario/estado'
import type { Registro } from '../usuario/fusao'

export const RELACOES: readonly RelacaoComPai[] = ['generica', 'instancia', 'interpreta']
export type DecisaoDeRelacionado = 'ligado' | 'recusado'
export const TIPOS_DE_CORRESPONDENCIA = ['exata', 'proxima', 'mais_ampla', 'mais_especifica', 'relacionada'] as const
export type TipoDeCorrespondencia = (typeof TIPOS_DE_CORRESPONDENCIA)[number]
export const ROTULO_DA_CORRESPONDENCIA: Record<TipoDeCorrespondencia, string> = {
  exata: 'exata',
  proxima: 'próxima',
  mais_ampla: 'mais ampla',
  mais_especifica: 'mais específica',
  relacionada: 'relacionada',
}
export type EsquemaExterno = 'iconclass' | 'sssl'

const PREFIXO_DO_RELACIONADO = 'relacionado:'
const PREFIXO_DA_CORRESPONDENCIA = 'correspondencia:'

/** O registro em que o par (a, b) fica gravado, e o nome do campo. */
export function ondeGravarORelacionado(a: string, b: string): { reg: string; campo: string } {
  const [menor, maior] = a < b ? [a, b] : [b, a]
  return { reg: menor, campo: `${PREFIXO_DO_RELACIONADO}${maior}` }
}

export const campoDaCorrespondencia = (esquema: EsquemaExterno, codigo: string): string => `${PREFIXO_DA_CORRESPONDENCIA}${esquema}:${codigo}`

export interface TesauroDoUsuario {
  /** A faceta escolhida (só as escritas não nulas). */
  facetas: ReadonlyMap<string, string>
  relacoes: ReadonlyMap<string, RelacaoComPai>
  /** Por verbete, os outros com a decisão (simétrico: o par aparece nos dois). */
  relacionados: ReadonlyMap<string, ReadonlyMap<string, DecisaoDeRelacionado>>
  /** Por verbete, `esquema:codigo` → tipo. */
  correspondencias: ReadonlyMap<string, ReadonlyMap<string, TipoDeCorrespondencia>>
  /** O termo mais amplo escolhido (`termoMaisAmplo`), por verbete. */
  pais: ReadonlyMap<string, string>
}

export const TESAURO_VAZIO: TesauroDoUsuario = { facetas: new Map(), relacoes: new Map(), relacionados: new Map(), correspondencias: new Map(), pais: new Map() }

/** Lê o que a pessoa decidiu, de todos os registros `verbete` (os excluídos ficam de fora). */
export function lerTesauro(registros: Iterable<Registro>): TesauroDoUsuario {
  const facetas = new Map<string, string>()
  const relacoes = new Map<string, RelacaoComPai>()
  const relacionados = new Map<string, Map<string, DecisaoDeRelacionado>>()
  const correspondencias = new Map<string, Map<string, TipoDeCorrespondencia>>()
  const pais = new Map<string, string>()
  const par = (a: string, b: string, d: DecisaoDeRelacionado) => {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const) {
      const m = relacionados.get(x) ?? new Map<string, DecisaoDeRelacionado>()
      m.set(y, d)
      relacionados.set(x, m)
    }
  }
  for (const r of registros) {
    if (r.excluido) continue
    const c = r.campos
    if (typeof c.faceta === 'string' && c.faceta.trim()) facetas.set(r.id, c.faceta.trim())
    if (typeof c.termoMaisAmplo === 'string' && c.termoMaisAmplo.trim() && c.termoMaisAmplo.trim() !== r.id) pais.set(r.id, c.termoMaisAmplo.trim())
    if (typeof c.relacaoComPai === 'string' && (RELACOES as readonly string[]).includes(c.relacaoComPai)) relacoes.set(r.id, c.relacaoComPai as RelacaoComPai)
    for (const [campo, valor] of Object.entries(c)) {
      if (campo.startsWith(PREFIXO_DO_RELACIONADO)) {
        const outro = campo.slice(PREFIXO_DO_RELACIONADO.length)
        if (outro && outro !== r.id && (valor === 'ligado' || valor === 'recusado')) par(r.id, outro, valor)
      } else if (campo.startsWith(PREFIXO_DA_CORRESPONDENCIA)) {
        const chave = campo.slice(PREFIXO_DA_CORRESPONDENCIA.length)
        if (/^(iconclass|sssl):./.test(chave) && typeof valor === 'string' && (TIPOS_DE_CORRESPONDENCIA as readonly string[]).includes(valor)) {
          const m = correspondencias.get(r.id) ?? new Map<string, TipoDeCorrespondencia>()
          m.set(chave, valor as TipoDeCorrespondencia)
          correspondencias.set(r.id, m)
        }
      }
    }
  }
  return { facetas, relacoes, relacionados, correspondencias, pais }
}

export const tesauroDoUsuario = (estado: Estado): TesauroDoUsuario => lerTesauro(estado.registros.get('verbete')?.values() ?? [])
