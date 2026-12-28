/** Os subtipos dos objetos (`forma`, `forma_do_objeto`; pacote de 29/12/2026 em diante). As regras estão em `../formas.ts`. */
import { executar, geracaoDoBanco } from '../cliente'
import { type Forma, type Formas, SEM_FORMAS } from '../formas'
import { type L, n, s } from './base'
import { tabelaDoComum } from './sitios'

let guardado: { motor: number; formas: Promise<Formas> } | null = null

/** A árvore e a forma de cada objeto (uma leitura por pacote aberto); vazias num pacote sem as tabelas. */
export function formasDosObjetos(): Promise<Formas> {
  const motor = geracaoDoBanco()
  if (guardado?.motor !== motor) {
    const entrada = { motor, formas: ler() }
    guardado = entrada
    entrada.formas.catch(() => {
      if (guardado === entrada) guardado = null
    })
  }
  return guardado.formas
}

async function ler(): Promise<Formas> {
  if (!(await tabelaDoComum('forma'))) return SEM_FORMAS
  const [arvore, objetos] = await Promise.all([executar<L>('SELECT codigo, pai, rotulo, completo, resto FROM main.forma'), executar<L>('SELECT objeto, forma, publicacao FROM main.forma_do_objeto')])
  return {
    arvore: new Map(arvore.map((l): [string, Forma] => [s(l.codigo)!, { codigo: s(l.codigo)!, pai: s(l.pai)!, rotulo: s(l.rotulo)!, completo: s(l.completo)!, resto: n(l.resto) ?? 0 }])),
    doObjeto: new Map(objetos.map((l) => [s(l.objeto)!, { forma: s(l.forma)!, fonte: s(l.publicacao)! }])),
  }
}
