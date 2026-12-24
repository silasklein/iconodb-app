/**
 * A árvore do Glossário por facetas e por hierarquia (facetas do glossário, 18/12/2026; caminho C da avaliação SKOS).
 *
 * Princípio: a faceta diz que tipo de coisa o termo nomeia; dentro dela, a hierarquia diz de que o termo é espécie ou exemplo.
 * Uma interpretação ligada a um motivo (relação «interpreta») não é espécie dele: fica na faceta «Interpretações», como raiz,
 * e não entra na árvore do motivo. Funções puras, sobre a lista que a tela já tem (os verbetes visíveis, depois das mesclas).
 */
import type { FacetaDoGlossario, RelacaoComPai } from '../banco/tipos'

export interface NoDaLista {
  id: string
  rotulo: string
  faceta?: string | null
  pai?: string | null
  relacao?: RelacaoComPai | null
}

export interface Arvore {
  /** As raízes, em ordem alfabética (pedido do usuário, 18/12/2026). */
  raizes: string[]
  /** Os filhos de cada nó, na mesma ordem. */
  filhos: ReadonlyMap<string, readonly string[]>
  /** Quantos termos há na árvore. */
  termos: number
}

export interface GrupoDeFaceta {
  codigo: string
  rotulo: string
  /** Os termos da faceta e das subfacetas dela. */
  termos: number
  /** Os termos postos na própria faceta (as que não têm subfacetas, como «Posturas, gestos e ações»). */
  arvore: Arvore
  subfacetas: { codigo: string; rotulo: string; arvore: Arvore }[]
}

/** A ordem alfabética do português (sem distinguir maiúsculas nem acentos; os números em ordem numérica). */
const COLACAO = new Intl.Collator('pt', { sensitivity: 'base', numeric: true })
export const alfabetica = (a: string, b: string): number => COLACAO.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0)

const porNome =
  (no: ReadonlyMap<string, NoDaLista>) =>
  (a: string, b: string): number =>
    alfabetica(no.get(a)!.rotulo, no.get(b)!.rotulo) || (a < b ? -1 : a > b ? 1 : 0)

/** No primeiro nível, «Interpretações» vai para o fim (e, fora da lista, «Sem faceta» depois dela). */
const NO_FIM = new Set(['interpretacoes'])

/**
 * A árvore dos `nos` pela relação com o pai: um nó é raiz quando não tem pai, quando o pai não está entre os `nos` ou quando a
 * relação é «interpreta». Um ciclo nos dados (pai de si mesmo por outro caminho) não prende: cada nó entra uma vez.
 */
export function arvoreDe(nos: readonly NoDaLista[]): Arvore {
  const no = new Map(nos.map((x) => [x.id, x] as const))
  const filhos = new Map<string, string[]>()
  const raizes: string[] = []
  for (const x of nos) {
    const pai = x.pai && x.pai !== x.id && no.has(x.pai) && x.relacao !== 'interpreta' ? x.pai : null
    if (pai) {
      const lista = filhos.get(pai)
      if (lista) lista.push(x.id)
      else filhos.set(pai, [x.id])
    } else raizes.push(x.id)
  }
  // nós que só se alcançam por um ciclo viram raízes
  const vistos = new Set<string>()
  const visitar = (id: string) => {
    const pilha = [id]
    while (pilha.length) {
      const atual = pilha.pop()!
      if (vistos.has(atual)) continue
      vistos.add(atual)
      for (const f of filhos.get(atual) ?? []) pilha.push(f)
    }
  }
  raizes.forEach(visitar)
  for (const x of nos)
    if (!vistos.has(x.id)) {
      raizes.push(x.id)
      for (const lista of filhos.values()) {
        const i = lista.indexOf(x.id)
        if (i >= 0) lista.splice(i, 1)
      }
      visitar(x.id)
    }
  const ordem = porNome(no)
  raizes.sort(ordem)
  for (const lista of filhos.values()) lista.sort(ordem)
  return { raizes, filhos, termos: nos.length }
}

/** Os grupos da vista «Facetas»: cada faceta com as subfacetas e a árvore de cada uma, e o que ficou sem faceta. */
export function gruposPorFaceta(nos: readonly NoDaLista[], facetas: readonly FacetaDoGlossario[]): { grupos: GrupoDeFaceta[]; semFaceta: Arvore } {
  const conhecidas = new Set(facetas.map((f) => f.codigo))
  const porCodigo = new Map<string, NoDaLista[]>()
  const sem: NoDaLista[] = []
  for (const x of nos) {
    if (x.faceta && conhecidas.has(x.faceta)) {
      const lista = porCodigo.get(x.faceta)
      if (lista) lista.push(x)
      else porCodigo.set(x.faceta, [x])
    } else sem.push(x)
  }
  const porRotulo = (a: FacetaDoGlossario, b: FacetaDoGlossario) => alfabetica(a.rotulo, b.rotulo)
  const grupos = facetas
    .filter((f) => f.pai === null)
    .sort((a, b) => Number(NO_FIM.has(a.codigo)) - Number(NO_FIM.has(b.codigo)) || porRotulo(a, b))
    .map((f): GrupoDeFaceta => {
      const subfacetas = facetas.filter((sf) => sf.pai === f.codigo).sort(porRotulo).map((sf) => ({ codigo: sf.codigo, rotulo: sf.rotulo, arvore: arvoreDe(porCodigo.get(sf.codigo) ?? []) }))
      const arvore = arvoreDe(porCodigo.get(f.codigo) ?? [])
      return { codigo: f.codigo, rotulo: f.rotulo, termos: arvore.termos + subfacetas.reduce((n, sf) => n + sf.arvore.termos, 0), arvore, subfacetas }
    })
  return { grupos, semFaceta: arvoreDe(sem) }
}

/** O verbete está na árvore, em qualquer altura dela. */
export const estaNaArvore = (arvore: Arvore, id: string): boolean => arvore.raizes.includes(id) || [...arvore.filhos.values()].some((l) => l.includes(id))

/** Os termos acima de `id` na árvore (do mais alto ao pai), para abrir o caminho até o verbete escolhido. */
export function caminhoAte(arvore: Arvore, id: string): string[] {
  const paiDe = new Map<string, string>()
  for (const [pai, lista] of arvore.filhos) for (const f of lista) paiDe.set(f, pai)
  const caminho: string[] = []
  let atual = paiDe.get(id)
  while (atual && !caminho.includes(atual)) {
    caminho.unshift(atual)
    atual = paiDe.get(atual)
  }
  return caminho
}

/** A frase da relação com o termo mais amplo, na página do verbete. */
export const FRASE_DA_RELACAO: Record<RelacaoComPai, string> = {
  generica: 'é um tipo de',
  instancia: 'é um exemplo de',
  interpreta: 'interpreta',
}
