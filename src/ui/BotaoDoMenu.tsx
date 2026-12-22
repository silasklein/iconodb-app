import { useState } from 'react'
import { Menu } from '../telas/Menu'
import { IconButton } from './IconButton'

/**
 * O ícone Menu do celular (navegação A, escolhida pelo usuário em 22/12/2026): em toda tela, à direita no topo, abre a folha com
 * as seções. No computador a barra superior tem o dela.
 */
export function BotaoDoMenu() {
  const [gatilho, setGatilho] = useState<HTMLElement | null>(null)
  return (
    <>
      <IconButton icon="menu" label="Abrir o menu" size={22} expandido={gatilho !== null} abre="dialog" tipPosition="end" onClick={(e) => setGatilho(e.currentTarget)} />
      {gatilho && <Menu variante="folha" gatilho={gatilho} aoFechar={() => setGatilho(null)} />}
    </>
  )
}
