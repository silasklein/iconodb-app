import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { estadoLogin } from '../dropbox/auth'
import { armazemPadrao } from '../pacote/armazem'
import { ARQUIVO_ESTADO, lerEstado } from '../pacote/local'

export type Destino = 'inicio' | '/preparando' | '/entrar'

/**
 * Para onde o app vai ao abrir:
 * - há pacote no aparelho: o Início, seja qual for o estado do token (um acesso expirado ou
 *   revogado nunca impede de consultar o que já está aqui);
 * - não há pacote e o login está ativo: /preparando (o primeiro download);
 * - não há pacote e não há login válido: /entrar.
 */
export async function decidirDestino(): Promise<Destino> {
  const pacote = await lerEstado().catch(() => null)
  if (pacote !== null) return 'inicio'
  const login = await estadoLogin().catch(() => 'sem-login' as const)
  return login === 'ativo' ? '/preparando' : '/entrar'
}

/** O estado do pacote está no aparelho? Só se o arquivo existe: lê-lo e conferi-lo (13 MB) demora no telefone. */
async function pareceHaverPacote(): Promise<boolean> {
  try {
    return await armazemPadrao().existe(ARQUIVO_ESTADO)
  } catch {
    return false
  }
}

/**
 * Guarda da rota "/": mostra o Início (os filhos) ou manda para a tela certa. Havendo o arquivo do estado, o Início aparece logo e a
 * conferência acaba por trás (24/12/2026); se o arquivo não se lê, ela manda para a tela certa. Sem ele, não mostra nada enquanto decide.
 */
export function RotaInicial({ children }: { children: ReactNode }) {
  const [destino, setDestino] = useState<Destino | null>(null)
  useEffect(() => {
    let vivo = true
    void pareceHaverPacote().then((ha) => vivo && ha && setDestino((d) => d ?? 'inicio'))
    void decidirDestino().then((d) => vivo && setDestino(d))
    return () => {
      vivo = false
    }
  }, [])
  if (destino === null) return null
  return destino === 'inicio' ? <>{children}</> : <Navigate to={destino} replace />
}
