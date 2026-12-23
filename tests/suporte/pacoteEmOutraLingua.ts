/// <reference types="node" />
/**
 * O pacote sintético com o original de algumas obras noutra língua (10/12/2026: a MAQ em francês, a KATZ em inglês):
 * `publication.language` e `passage.language` trocados nas obras pedidas (`{ TESTEN: 'fr' }`). Só os testes importam este arquivo.
 */
import { pacoteComSql } from './pacoteComSql'

export const pacoteEmOutraLingua = (linguas: Readonly<Record<string, string>>): Promise<string> =>
  pacoteComSql(Object.fromEntries(Object.entries(linguas).map(([sigla, lingua]) => [`pub-${sigla}`, `UPDATE publication SET language = '${lingua}'; UPDATE passage SET language = '${lingua}';`])))
