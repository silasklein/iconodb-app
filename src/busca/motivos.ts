/**
 * Os motivos da busca avançada (aprovada em 25/12/2026, 23:58): os verbetes do glossário como filtro. Um motivo vale para o objeto de que uma hipótese o
 * diz, no livro, na CSSL ou nas suas, e leva os objetos dos termos mais específicos (a hierarquia, com o termo mais amplo que a
 * pessoa escolheu) e os dos verbetes mesclados nele. A leitura que o livro só questiona não conta, como na página do verbete.
 */
import { geracaoDoBanco } from '../banco/cliente'
import { facetasDoGlossario, objetosDosTermos, verbetesParaEscolher, type VerbeteComFaceta } from '../banco/consultas'
import { formasEmUso, verbetesSkc } from '../glossario/doUsuario'
import { mesclasDoGlossario } from '../glossario/mesclas'
import { tesauroDoUsuario } from '../glossario/tesauroDoUsuario'
import { lerAncora, objetoDaHipotese } from '../hipoteses/modelo'
import { numeroDoObjeto } from '../objetos-skc/atual'
import type { Estado } from '../usuario/estado'
import { numeroDeObjeto } from '../usuario/indice'
import { fold, type FoldTabela } from './fold'

/** Tudo o que é preciso para filtrar e escolher por motivo, sobre um pacote e um estado do usuário. */
export interface Motivos {
  /** O nome de agora do verbete (a forma em uso, senão a do livro). */
  nome(id: string): string
  /** Os objetos do motivo, com os dos termos abaixo dele. */
  objetos(id: string): ReadonlySet<string>
  verbetes: readonly VerbeteComFaceta[]
  facetas: readonly { codigo: string; rotulo: string }[]
}

let doPacote: { motor: number; pedido: Promise<{ verbetes: VerbeteComFaceta[]; objetos: Map<string, Set<string>>; facetas: { codigo: string; rotulo: string }[] }> } | null = null
let pronto: { pacote: object; chaves: unknown[]; motivos: Motivos } | null = null

function lerDoPacote() {
  const motor = geracaoDoBanco()
  if (doPacote?.motor !== motor) {
    const pedido = Promise.all([verbetesParaEscolher(), facetasDoGlossario()]).then(async ([verbetes, facetas]) => {
      const pais = new Set(facetas.map((f) => f.pai))
      return {
        verbetes,
        objetos: await objetosDosTermos(verbetes.map((v) => v.id), true),
        // as facetas em que há verbetes: as subfacetas, e as que não se dividem
        facetas: facetas.map((f) => ({ codigo: f.codigo, rotulo: maiuscula(pais.has(f.codigo) ? `${f.rotulo}, em geral` : f.rotulo) })),
      }
    })
    const entrada = { motor, pedido }
    doPacote = entrada
    pedido.catch(() => {
      if (doPacote === entrada) doPacote = null
    })
  }
  return doPacote.pedido
}

/** Põe `x` na lista da chave. */
function guardarEm<T>(mapa: Map<string, T[]>, chave: string, x: T): void {
  const lista = mapa.get(chave)
  if (lista) lista.push(x)
  else mapa.set(chave, [x])
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Refaz só quando muda o pacote, um verbete, uma hipótese ou um objeto da camada. */
export async function motivosDeAgora(estado: Estado): Promise<Motivos> {
  const pacote = await lerDoPacote()
  const chaves = (['verbete', 'hipotese', 'objeto'] as const).map((t) => estado.registros.get(t))
  if (pronto?.pacote === pacote && pronto.chaves.every((c, i) => c === chaves[i])) return pronto.motivos
  const motivos = montar(pacote, estado)
  pronto = { pacote, chaves, motivos }
  return motivos
}

function montar(pacote: Awaited<ReturnType<typeof lerDoPacote>>, estado: Estado): Motivos {
  const mesclas = mesclasDoGlossario(estado)
  const formas = formasEmUso(estado)
  const { pais, facetas } = tesauroDoUsuario(estado)
  const seus: VerbeteComFaceta[] = verbetesSkc(estado).map((v) => ({ id: v.id, pt: v.forma, outras: '', pai: null, faceta: null }))
  // o que ficou de uma mescla vale pelos que entraram nele
  const verbetes = [...pacote.verbetes, ...seus]
    .filter((v) => mesclas.destino(v.id) === v.id)
    .map((v) => ({ ...v, pt: formas.get(v.id) ?? v.pt, pai: pais.get(v.id) ?? v.pai, faceta: facetas.get(v.id) ?? v.faceta }))
  const nomes = new Map(verbetes.map((v) => [v.id, v.pt] as const))

  const diretos = new Map<string, Set<string>>()
  const juntar = (id: string, objetos: Iterable<string>) => {
    const gl = mesclas.destino(id)
    let c = diretos.get(gl)
    if (!c) diretos.set(gl, (c = new Set()))
    for (const o of objetos) c.add(o)
  }
  for (const [id, objetos] of pacote.objetos) juntar(id, objetos)
  for (const h of estado.registros.get('hipotese')?.values() ?? []) {
    if (h.excluido || h.campos.modalidade === 'questioned' || !Array.isArray(h.campos.termos)) continue
    const dono = objetoDaHipotese({ objeto: typeof h.campos.objeto === 'string' ? h.campos.objeto : null, ancora: lerAncora(h.campos.ancora) })
    const numero = numeroDeObjeto(dono) ?? (dono?.startsWith('OB-') ? numeroDoObjeto(estado, dono) : null)
    if (numero) for (const t of h.campos.termos) if (typeof t === 'string') juntar(t, [numero])
  }

  // os filhos de um mesclado passam ao que ficou
  const filhos = new Map<string, string[]>()
  for (const v of verbetes) {
    const pai = v.pai === null ? null : mesclas.destino(v.pai)
    if (pai !== null && pai !== v.id) guardarEm(filhos, pai, v.id)
  }
  const feitos = new Map<string, Set<string>>()
  const objetos = (id: string): Set<string> => {
    const gl = mesclas.destino(id)
    const feito = feitos.get(gl)
    if (feito) return feito
    const todos = new Set<string>()
    const vistos = new Set<string>([gl])
    for (const fila = [gl]; fila.length > 0; ) {
      const x = fila.pop()!
      for (const o of diretos.get(x) ?? []) todos.add(o)
      for (const f of filhos.get(x) ?? []) {
        if (vistos.has(f)) continue
        vistos.add(f)
        fila.push(f)
      }
    }
    feitos.set(gl, todos)
    return todos
  }
  return { nome: (id) => nomes.get(mesclas.destino(id)) ?? id, objetos, verbetes, facetas: pacote.facetas }
}

export interface OpcaoDeMotivo {
  id: string
  rotulo: string
  /** Quantos dos objetos dados têm o motivo. */
  n: number
}
export interface FacetaDeMotivos {
  codigo: string
  rotulo: string
  motivos: OpcaoDeMotivo[]
}

const COLACAO = new Intl.Collator('pt')
const porContagem = (a: OpcaoDeMotivo, b: OpcaoDeMotivo) => b.n - a.n || COLACAO.compare(a.rotulo, b.rotulo)
const contar = (m: Motivos, id: string, numeros: ReadonlySet<string>) => {
  let n = 0
  for (const o of m.objetos(id)) if (numeros.has(o)) n++
  return n
}

/** A lista para percorrer: por faceta, os motivos que não estão abaixo de outro da mesma faceta, do que tem mais objetos ao que tem menos. */
export function motivosPorFaceta(m: Motivos, numeros: ReadonlySet<string>): FacetaDeMotivos[] {
  const faceta = new Map(m.verbetes.map((v) => [v.id, v.faceta] as const))
  const grupos = new Map<string, OpcaoDeMotivo[]>()
  for (const v of m.verbetes) {
    if (v.faceta === null || (v.pai !== null && faceta.get(v.pai) === v.faceta)) continue
    const n = contar(m, v.id, numeros)
    if (n > 0) guardarEm(grupos, v.faceta, { id: v.id, rotulo: v.pt, n })
  }
  return m.facetas.flatMap((f) => {
    const motivos = grupos.get(f.codigo)
    return motivos ? [{ ...f, motivos: motivos.sort(porContagem) }] : []
  })
}

/** Os motivos cujo nome (em português; ou a forma alemã ou inglesa) tem as palavras escritas; os que começam pela primeira vêm antes. */
export function procurarMotivos(m: Motivos, numeros: ReadonlySet<string>, texto: string, tabela: FoldTabela, limite = 40): OpcaoDeMotivo[] {
  const palavras = fold(texto, tabela)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p !== '')
  if (palavras.length === 0) return []
  const casa = (t: string) => {
    const doTexto = t.split(/[^\p{L}\p{N}]+/u)
    return palavras.every((p) => doTexto.some((x) => x.startsWith(p)))
  }
  const achados: { opcao: OpcaoDeMotivo; ordem: number }[] = []
  for (const v of m.verbetes) {
    const pt = fold(v.pt, tabela)
    const ordem = casa(pt) ? (pt.startsWith(palavras[0]!) ? 0 : 1) : casa(fold(v.outras, tabela)) ? 2 : 3
    if (ordem === 3) continue
    const n = contar(m, v.id, numeros)
    if (n > 0) achados.push({ opcao: { id: v.id, rotulo: v.pt, n }, ordem })
  }
  return achados
    .sort((a, b) => a.ordem - b.ordem || porContagem(a.opcao, b.opcao))
    .slice(0, limite)
    .map((a) => a.opcao)
}
