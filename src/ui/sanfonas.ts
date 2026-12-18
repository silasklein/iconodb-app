import { useCallback, useState } from 'react'

/**
 * As seções e os grupos de filtros que abrem e fecham (sanfonas; busca hierárquica, 18/12/2026, telas aprovadas pelo usuário):
 * a escolha fica lembrada NESTE aparelho, no localStorage, por sanfona. Não é da camada do usuário e nunca vira evento nem vai
 * ao Dropbox. Sem escolha guardada, vale o padrão da tela (que pode mudar com a largura: aberta no computador, fechada no
 * celular). Toda leitura e escrita é protegida: sem localStorage (modo privado, dados bloqueados), a escolha vale até recarregar.
 */
const CHAVE = 'iconodb:sanfonas'

/** Só quando o localStorage não pode ser usado. */
let naMemoria: Record<string, boolean> = {}

function guardadas(): Record<string, boolean> {
  try {
    const texto = localStorage.getItem(CHAVE)
    const lido: unknown = texto ? JSON.parse(texto) : {}
    return lido && typeof lido === 'object' && !Array.isArray(lido) ? (lido as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

/** A escolha guardada para a sanfona, ou null (vale o padrão da tela). */
export function escolhaDaSanfona(id: string): boolean | null {
  const v = id in naMemoria ? naMemoria[id] : guardadas()[id]
  return typeof v === 'boolean' ? v : null
}

export function guardarSanfona(id: string, aberta: boolean): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...guardadas(), [id]: aberta }))
    delete naMemoria[id]
  } catch {
    naMemoria = { ...naMemoria, [id]: aberta }
  }
}

/** Esquece as escolhas (testes). */
export function esquecerSanfonas(): void {
  naMemoria = {}
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    /* sem localStorage: nada guardado */
  }
}

/** Aberta ou fechada: a escolha guardada, senão o padrão; `alternar` guarda a nova escolha. */
export function useSanfona(id: string, padrao: boolean): [boolean, () => void] {
  const [escolha, setEscolha] = useState<boolean | null>(() => escolhaDaSanfona(id))
  const aberta = escolha ?? padrao
  const alternar = useCallback(() => {
    const nova = !aberta
    guardarSanfona(id, nova)
    setEscolha(nova)
  }, [aberta, id])
  return [aberta, alternar]
}
