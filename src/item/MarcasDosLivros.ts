import { createContext, useContext } from 'react'
import { marcaDoLivro } from '../leitura/rotulos'

/** As marcas dos livros nesta peça que não são a do livro inteiro («KEEL» → «AOBP»): a página da peça as dá (`marcasDasObras`, 28/12/2026). */
export const MarcasDosLivros = createContext<ReadonlyMap<string, string>>(new Map())
/** A marca de um livro na página da peça: «ÄAPI», «AOBP», «IPIAO». */
export function useMarcaDoLivro(): (sigla: string) => string {
  const marcas = useContext(MarcasDosLivros)
  return (sigla) => marcas.get(sigla) ?? marcaDoLivro(sigla)
}
