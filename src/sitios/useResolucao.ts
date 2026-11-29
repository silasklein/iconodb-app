/**
 * A resolução dos sítios (src/sitios/resolucao.ts) para as telas (Parte 2C, bloco 2): o pacote dos sítios (`pacoteDeSitios`) +
 * a camada. Onde se lista, se conta ou se dá nome a um sítio, vale o DESTINO: o sítio mesclado (do livro, pelo pacote, ou pela
 * pessoa) some das listas e leva ao sítio em que entrou. Sem pacote (ou com a leitura falhando), `PACOTE_VAZIO`: só a camada.
 */
import { useEffect, useMemo, useState } from 'react'
import { aoReabrir, geracaoDoBanco } from '../banco/cliente'
import { numerosDosObjetosNasArvores } from '../banco/consultas'
import { useRedirecionamentos, type Redirecionamentos } from '../pacote/redirecionamentos'
import type { Estado } from '../usuario/fusao'
import { useLido } from '../usuario/useLido'
import { arvoreDoSitio, objetosDoPacoteNaArvore } from './contagem'
import type { CodigoDePeriodo } from '../objetos-skc/numeracao'
import { periodoDoNumero, type PorPeriodo } from './periodos'
import { eSitioSkc } from './modelo'
import { pacoteDeSitios, pacoteDeSitiosPronto } from './pacote'
import { PACOTE_VAZIO, resolverSitios, type PacoteDeSitios, type Resolucao } from './resolucao'

/** O pacote dos sítios, ou `PACOTE_VAZIO` sem pacote (nunca rejeita). */
export const pacoteDeSitiosOuVazio = (): Promise<PacoteDeSitios> => Promise.resolve().then(pacoteDeSitios).catch(() => PACOTE_VAZIO)

/** O pacote dos sítios para uma tela: null enquanto a leitura não terminou; `PACOTE_VAZIO` sem pacote ou se ela falhou. */
export function usePacoteDeSitios(): PacoteDeSitios | null {
  const [pacote, setPacote] = useState<PacoteDeSitios | null>(pacoteDeSitiosPronto)
  useEffect(() => {
    let vivo = true
    const ler = () => void pacoteDeSitiosOuVazio().then((p) => vivo && setPacote(p))
    ler()
    const parar = aoReabrir(ler)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return pacote
}

/** Um número por objeto (o pacote, a resolução): a chave de um `useLido` que muda quando ele muda; `-` para null. */
const numeros = new WeakMap<object, number>()
let ultimoNumero = 0
export function chaveDoObjeto(o: object | null | undefined): string {
  if (!o) return '-'
  let n = numeros.get(o)
  if (n === undefined) numeros.set(o, (n = ++ultimoNumero))
  return String(n)
}

let guardada: { pacote: PacoteDeSitios; sitios: unknown; resolucao: Resolucao } | null = null

/**
 * A resolução sobre este estado e este pacote, a mesma enquanto nenhum dos dois muda (os registros `sitio`): todas as telas
 * (cada cartão de objeto pergunta o nome do sítio) e a busca dividem uma conta só.
 */
function resolucaoGuardada(estado: Estado, pacote: PacoteDeSitios): Resolucao {
  const sitios = estado.registros.get('sitio')
  if (guardada?.pacote === pacote && guardada.sitios === sitios) return guardada.resolucao
  const resolucao = resolverSitios(estado, pacote)
  guardada = { pacote, sitios, resolucao }
  return resolucao
}

/** A resolução de agora: null enquanto o pacote não chegou; refaz quando um `sitio` muda ou o pacote chega. */
export function useResolucaoDeSitios(): Resolucao | null {
  const pacote = usePacoteDeSitios()
  return useLido(['sitio'], `resolucao|${chaveDoObjeto(pacote)}`, (e) => (pacote ? resolucaoGuardada(e, pacote) : null))
}

/** A resolução sobre este estado, fora de uma tela (a busca, as sugestões). */
export async function resolucaoDeSitios(estado: Estado): Promise<Resolucao> {
  return resolucaoGuardada(estado, await pacoteDeSitiosOuVazio())
}

/**
 * Para as funções que já recebiam os redirecionamentos das publicações (src/sitios/doUsuario.ts): um mapa de cada sítio que
 * não é o destino dele para o destino, isto é, os `SI-…` publicados (`redirecionados`, como antes) e os absorvidos (do livro
 * ou do usuário). Só ids de sítio.
 */
export function destinosDosSitios(r: Resolucao, redirecionados?: Redirecionamentos | null): Redirecionamentos {
  const ja = destinosGuardados.get(r)
  if (ja && ja.redirecionados === (redirecionados ?? null)) return ja.mapa
  const mapa = new Map<string, string>()
  for (const [de] of redirecionados ?? []) if (eSitioSkc(de)) mapa.set(de, r.destino(de))
  for (const k of r.sitios) {
    const d = r.destino(k)
    if (d !== k) mapa.set(k, d)
  }
  destinosGuardados.set(r, { redirecionados: redirecionados ?? null, mapa })
  return mapa
}

/** O último mapa de cada resolução (cada cartão de objeto pede o seu). */
const destinosGuardados = new WeakMap<Resolucao, { redirecionados: Redirecionamentos | null; mapa: Redirecionamentos }>()

/** `destinosDosSitios` para as telas: enquanto a resolução não chegou, só os redirecionamentos (null enquanto nem eles). */
export function useDestinosDosSitios(): Redirecionamentos | null {
  const redirecionados = useRedirecionamentos()
  const r = useResolucaoDeSitios()
  return useMemo(() => (r ? destinosDosSitios(r, redirecionados) : redirecionados), [r, redirecionados])
}

let semRepetir: { motor: number; porArvore: Map<string, Promise<ReadonlySet<string>>> } | null = null
// Atualizar os livros na sessão («versão nova» → Preparando → `reabrirBanco`) mantém o motor: a leitura guardada das árvores é
// esquecida, como as outras do pacote (revisão do branch da Nunn, I4).
aoReabrir(() => {
  semRepetir = null
})

/** As trocas de sítio (`item-sitio`): número do objeto → o sítio a que a pessoa o ligou. */
export type TrocasDosObjetos = ReadonlyMap<string, { sitio: string | null }>

/**
 * Para cada destino com absorvidos ou partes, quantos objetos do pacote há na árvore dele, cada um uma vez, sem os que a pessoa
 * ligou a um sítio da mesma árvore (`trocas`; eles contam pela pessoa: `objetosDoPacoteNaArvore`). Os outros sítios não entram
 * (a soma das contagens já é a certa). As árvores que ainda não estão guardadas vão juntas numa leitura só
 * (`numerosDosObjetosNasArvores`; Tarefa 25b da Nunn: antes, uma rodada de consultas por árvore, ~85 no pacote real), e cada
 * uma fica guardada enquanto o mesmo pacote está aberto (o motor e a reabertura).
 */
export async function objetosDoPacoteSemRepetir(r: Resolucao, trocas?: TrocasDosObjetos | null): Promise<ReadonlyMap<string, number>> {
  const saida = new Map<string, number>()
  for (const { d, arvore, numeros } of await numerosDasArvores(r)) saida.set(d, objetosDoPacoteNaArvore(r, arvore, numeros, trocas))
  return saida
}

/**
 * `objetosDoPacoteSemRepetir` por período (o filtro de período dos Sítios, 29/11/2026): para cada destino com absorvidos ou
 * partes, os objetos do pacote da árvore de cada período, cada um uma vez, com a mesma regra das trocas. Todo destino da conta
 * tem a sua entrada, mesmo vazia (um período sem objeto na árvore é 0, não a soma dos sítios).
 */
export async function objetosDoPacoteSemRepetirPorPeriodo(r: Resolucao, trocas?: TrocasDosObjetos | null): Promise<PorPeriodo> {
  const saida = new Map<string, Map<CodigoDePeriodo, number>>()
  for (const { d, arvore, numeros } of await numerosDasArvores(r)) {
    const porPeriodo = new Map<CodigoDePeriodo, Set<string>>()
    for (const numero of numeros) {
      const p = periodoDoNumero(numero)
      if (p) porPeriodo.set(p, (porPeriodo.get(p) ?? new Set()).add(numero))
    }
    saida.set(d, new Map([...porPeriodo].map(([p, ns]) => [p, objetosDoPacoteNaArvore(r, arvore, ns, trocas)] as const)))
  }
  return saida
}

/** `objetosDoPacoteSemRepetirPorPeriodo` para uma tela: null enquanto não chegou. */
export function useObjetosDoPacoteSemRepetirPorPeriodo(r: Resolucao | null, trocas: TrocasDosObjetos | null): PorPeriodo | null {
  const [mapa, setMapa] = useState<{ mapa: PorPeriodo } | null>(null)
  useEffect(() => {
    if (!r) return
    let vivo = true
    objetosDoPacoteSemRepetirPorPeriodo(r, trocas).then(
      (m) => vivo && setMapa({ mapa: m }),
      () => undefined,
    )
    return () => {
      vivo = false
    }
  }, [r, trocas])
  return mapa?.mapa ?? null
}

/** Os números dos objetos do pacote de cada árvore com absorvidos ou partes (guardados por pacote aberto). */
async function numerosDasArvores(r: Resolucao): Promise<{ d: string; arvore: string[]; numeros: ReadonlySet<string> }[]> {
  const motor = geracaoDoBanco()
  if (semRepetir?.motor !== motor) semRepetir = { motor, porArvore: new Map() }
  const cache = semRepetir.porArvore
  const arvores = r.sitios
    .filter((k) => r.destino(k) === k)
    .map((d) => ({ d, arvore: arvoreDoSitio(r, d) }))
    .filter((x) => x.arvore.length > 1)
    .map((x) => ({ ...x, chave: x.arvore.join('\u0000') }))
  const novas = [...new Map(arvores.filter((x) => !cache.has(x.chave)).map((x) => [x.chave, x.arvore])).entries()]
  if (novas.length > 0) {
    const juntas = numerosDosObjetosNasArvores(novas.map(([, arvore]) => arvore))
    novas.forEach(([chave], i) => {
      const pedido = juntas.then((todas) => todas[i]!)
      cache.set(chave, pedido)
      pedido.catch(() => {
        if (cache.get(chave) === pedido) cache.delete(chave)
      })
    })
  }
  return Promise.all(arvores.map(async ({ d, arvore, chave }) => ({ d, arvore, numeros: await cache.get(chave)! })))
}

/** `objetosDoPacoteSemRepetir` para uma tela: null enquanto não chegou (quem usa soma, como antes). */
export function useObjetosDoPacoteSemRepetir(r: Resolucao | null, trocas: TrocasDosObjetos | null): ReadonlyMap<string, number> | null {
  const [mapa, setMapa] = useState<{ mapa: ReadonlyMap<string, number> } | null>(null)
  useEffect(() => {
    if (!r) return
    let vivo = true
    objetosDoPacoteSemRepetir(r, trocas).then(
      (m) => vivo && setMapa({ mapa: m }),
      () => undefined,
    )
    return () => {
      vivo = false
    }
  }, [r, trocas])
  // Enquanto a conta de uma resolução nova não chega, vale a da anterior (as árvores raramente mudam).
  return mapa?.mapa ?? null
}
