/**
 * «Apagar os dados deste aparelho» (plano 7, 24/12/2026): tira daqui os livros, as imagens, a camada do usuário, o login e as
 * preferências. O Dropbox não muda.
 *
 * Em dois tempos, para não apagar o que o app tem aberto (o banco prende os arquivos dele): a tela confere e deixa um pedido; o app
 * recarrega, e apaga antes de abrir qualquer coisa. A conferência se repete na hora de apagar: o que ainda não subiu para o Dropbox
 * nunca se perde por aqui.
 */
import { TRAVA_DO_POOL } from '../banco/protocolo'
import { sair } from '../dropbox/auth'
import { contarImagensSoAqui } from '../imagens-usuario/fila'
import { eventosLocaisNaoEnviados } from '../usuario/armazem'
import { BANCO_USUARIO } from '../usuario/bancoUsuario'
import { carregarEstado } from '../usuario/estado'

const PEDIDO = 'iconodb:apagar-aparelho'
const BANCOS = [BANCO_USUARIO, 'iconodb-login']
/** Os rascunhos de formulários (só neste aparelho, de propósito): somem com o resto, e a tela diz quantos são. */
const RASCUNHOS = ['iconodb:nova-hipotese:', 'iconodb:nova-obra', 'iconodb:editar-obra:', 'iconodb:novo-objeto', 'iconodb:novo-sitio', 'iconodb:coordenada-sitio:']
const EMERGENCIA = 'iconodb:emergencia:'

export interface OQueSoEstaAqui {
  /** Alterações (notas, correções, hipóteses…) que ainda não subiram. */
  alteracoes: number
  /** Imagens suas com algum arquivo por subir. */
  imagens: number
  rascunhos: number
}

const chaves = (): string[] => {
  try {
    return Object.keys(localStorage).filter((c) => c.startsWith('iconodb'))
  } catch {
    return []
  }
}

/** Lança se não consegue contar: sem saber, não se apaga. */
export async function oQueSoEstaAqui(): Promise<OQueSoEstaAqui> {
  // na abertura o estado ainda não foi carregado, e com ele vazio nenhuma imagem contaria
  const estado = await carregarEstado()
  const [eventos, imagens] = await Promise.all([eventosLocaisNaoEnviados(), contarImagensSoAqui(estado)])
  const locais = chaves()
  return {
    // o texto que uma página guardou às pressas ao fechar ainda vai virar alteração
    alteracoes: eventos.length + locais.filter((c) => c.startsWith(EMERGENCIA)).length,
    imagens,
    rascunhos: locais.filter((c) => RASCUNHOS.some((r) => c.startsWith(r))).length,
  }
}

export const podeApagar = (o: OQueSoEstaAqui): boolean => o.alteracoes === 0 && o.imagens === 0

/** Deixa o pedido e recarrega o app: `apagarSePedido` faz o resto. */
export function pedirParaApagar(recarregar: () => void = () => window.location.reload()): void {
  localStorage.setItem(PEDIDO, '1')
  recarregar()
}

function apagarBanco(nome: string): Promise<void> {
  return new Promise((ok, falha) => {
    const r = indexedDB.deleteDatabase(nome)
    r.onsuccess = () => ok()
    r.onerror = () => falha(r.error ?? new Error(nome))
    // outra janela do app está com ele aberto; ela o solta sozinha (versionchange) ou não: não se espera para sempre
    r.onblocked = () => setTimeout(() => falha(new Error('blocked')), 3000)
  })
}

export type ResultadoDeApagar = 'nada-a-fazer' | 'apagado' | 'ha-por-enviar' | 'nao-deu'

/** A pasta do pool do SQLite: a primeira a sair, porque é a que outra janela do app prende. */
const antesDasOutras = (a: string, b: string) => Number(b.includes('sahpool')) - Number(a.includes('sahpool'))

async function apagarTudo(): Promise<void> {
  const raiz = await navigator.storage.getDirectory()
  const nomes: string[] = []
  for await (const nome of raiz.keys()) nomes.push(nome)
  for (const nome of nomes.sort(antesDasOutras)) await raiz.removeEntry(nome, { recursive: true })
  for (const nome of await caches.keys()) if (nome.startsWith('iconodb-')) await caches.delete(nome)
  await sair()
  for (const nome of BANCOS) await apagarBanco(nome)
  for (const c of chaves()) localStorage.removeItem(c)
  sessionStorage.clear()
}

let ultimo: ResultadoDeApagar = 'nada-a-fazer'
/** O que aconteceu com o pedido desta abertura: a tela de Sincronização o diz quando não deu certo. */
export const resultadoDeApagar = (): ResultadoDeApagar => ultimo

/** Há um pedido à espera? (Só a leitura; na abertura, para mostrar «Apagando…».) */
export function haPedidoDeApagar(): boolean {
  try {
    return localStorage.getItem(PEDIDO) === '1'
  } catch {
    return false
  }
}

/** Na abertura, antes de o app montar. O pedido sai primeiro: uma falha nunca se repete sozinha. */
export async function apagarSePedido(prazoDaTravaMs = 5000): Promise<ResultadoDeApagar> {
  if (!haPedidoDeApagar()) return (ultimo = 'nada-a-fazer')
  localStorage.removeItem(PEDIDO)
  try {
    if (!podeApagar(await oQueSoEstaAqui())) return (ultimo = 'ha-por-enviar')
    // a trava do banco: a janela que recarregou a solta logo; outra janela aberta, não
    if (navigator.locks) await navigator.locks.request(TRAVA_DO_POOL, { signal: AbortSignal.timeout(prazoDaTravaMs) }, apagarTudo)
    else await apagarTudo()
    return (ultimo = 'apagado')
  } catch (erro) {
    console.warn('IconoDB: os dados deste aparelho não foram todos apagados.', erro)
    return (ultimo = 'nao-deu')
  }
}
