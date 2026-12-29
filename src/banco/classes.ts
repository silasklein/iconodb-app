/**
 * A classe do artefato de cada objeto (pedido do usuário de 04/12/2026): o filtro «Classe do artefato» do mapa dos Sítios e da
 * Busca (este no lugar do «Tipo» de texto livre; auditoria de UI, B-3). As classes juntam o vocabulário MEDIATION que já está
 * no pacote como o usuário pediu: «Selo» (de estampar e cilíndrico), «Impressão», «Suporte de culto / modelo arquitetônico»…
 *
 * De onde vem a classe, nesta ordem (a primeira fonte que a dá vale):
 * 1. o tipo de artefato do livro (`item_vocab`, lista `artifact_type`; hoje, o IPIAO): pelo código e pelos ancestrais dele;
 * 2. a série do livro em capítulos (a Nunn): G = Selo (de estampar ou cilíndrico, pela parte do catálogo), T = Estatueta,
 *    S = Escultura, R = Relevo, K = Recipiente (o catálogo da cerâmica);
 * 3. a CSSL: a primeira expressão do campo «objeto» (Scarab, Cylinder seal, Seal impression…).
 * 4. o marfim (pedido de 05/12/2026): classe de artefato própria (categoria difusa, de propósito). Automática só para o objeto
 *    de marfim sem nenhuma outra classe, pelo material no campo 5 ou 11 do livro («Elfenbein», «ivory»); nos outros, o
 *    usuário a escolhe na ficha.
 * A moeda (26/12/2026: Uehlinger 1999 e Wyssmann 2019) tem classe própria, pelo código TOOL.COIN; o resto de TOOL fica em «Outros».
 * «Pintura mural» e «Mosaico» (pedido de 27/12/2026: Erlich 2009 e Keel 1972), pelos códigos MURAL e MOSAIC, que não são do MEDIATION.
 * «Amuleto» (pedido de 27/12/2026: Herrmann), com os três grupos do catálogo dele: AMU.FIG, AMU.ANI e AMU.OBJ; só AMU, sem grupo.
 * «Sarcófago» e «Lamparina» (29/12/2026: Figueras 2013), pelos códigos SARC e LAMP, que não são do MEDIATION. A lápide, a placa ou a arquitrave que só tem
 * texto (INSCR) fica em «Outros»: «Inscrição» já é um filtro à parte, que vale para qualquer objeto (resposta dele de 29/12/2026, 08:56).
 * Sem nenhuma: «Sem classe» (as figuras do GGG sem ligação, a parte do IPIAO não examinada, os objetos SKC).
 *
 * Só funções puras: as consultas estão em `consultas.ts` (`classesDosObjetos`).
 */

export type Classe =
  | 'selo'
  | 'selo-estampar'
  | 'selo-cilindrico'
  | 'impressao'
  | 'estatueta'
  | 'estatua'
  | 'escultura'
  | 'mascara'
  | 'suporte'
  | 'relevo'
  | 'estela'
  | 'pintura-mural'
  | 'mosaico'
  | 'sarcofago'
  | 'lamparina'
  | 'recipiente'
  | 'amuleto'
  | 'amuleto-figura'
  | 'amuleto-animal'
  | 'amuleto-objeto'
  | 'pingente'
  | 'joia'
  | 'altar'
  | 'moeda'
  | 'marfim'
  | 'outros'
  | 'sem'

/** As classes na ordem do filtro, com o rótulo curto (pedido de 04/12: «estampar», «impressão»). As subclasses levam `pai`. */
export const CLASSES: readonly { codigo: Classe; rotulo: string; pai?: Classe }[] = [
  { codigo: 'selo', rotulo: 'Selo' },
  { codigo: 'selo-estampar', rotulo: 'estampar', pai: 'selo' },
  { codigo: 'selo-cilindrico', rotulo: 'cilíndrico', pai: 'selo' },
  { codigo: 'impressao', rotulo: 'Impressão' },
  { codigo: 'estatueta', rotulo: 'Estatueta' },
  { codigo: 'estatua', rotulo: 'Estátua' },
  { codigo: 'escultura', rotulo: 'Escultura' },
  { codigo: 'mascara', rotulo: 'Máscara' },
  { codigo: 'suporte', rotulo: 'Suporte de culto / modelo arquitetônico' },
  { codigo: 'relevo', rotulo: 'Relevo' },
  { codigo: 'estela', rotulo: 'Estela' },
  { codigo: 'pintura-mural', rotulo: 'Pintura mural' },
  { codigo: 'mosaico', rotulo: 'Mosaico' },
  { codigo: 'sarcofago', rotulo: 'Sarcófago' },
  { codigo: 'lamparina', rotulo: 'Lamparina' },
  { codigo: 'recipiente', rotulo: 'Recipiente' },
  { codigo: 'amuleto', rotulo: 'Amuleto' },
  { codigo: 'amuleto-figura', rotulo: 'figura humana ou deus', pai: 'amuleto' },
  { codigo: 'amuleto-animal', rotulo: 'animal', pai: 'amuleto' },
  { codigo: 'amuleto-objeto', rotulo: 'objeto', pai: 'amuleto' },
  { codigo: 'pingente', rotulo: 'Pingente' },
  { codigo: 'joia', rotulo: 'Joia' },
  { codigo: 'altar', rotulo: 'Altar e incensário' },
  { codigo: 'moeda', rotulo: 'Moeda' },
  { codigo: 'marfim', rotulo: 'Marfim' },
  { codigo: 'outros', rotulo: 'Outros' },
  { codigo: 'sem', rotulo: 'Sem classe' },
]
const CODIGOS = new Set<string>(CLASSES.map((c) => c.codigo))
export const classeValida = (x: string): x is Classe => CODIGOS.has(x)

/** O rótulo de uma classe; a subclasse, com o nome do pai («Selo de estampar») quando `completo`. */
export function rotuloDaClasse(c: Classe, completo = false): string {
  const x = CLASSES.find((y) => y.codigo === c)!
  if (!x.pai || !completo) return x.rotulo
  if (x.pai === 'amuleto') return `Amuleto: ${x.rotulo}`
  return c === 'selo-estampar' ? 'Selo de estampar' : 'Selo cilíndrico'
}

/** A classe do objeto cumpre o filtro? «Selo» marcado vale também para os de estampar e os cilíndricos. */
export function cumpre(classe: Classe, marcadas: ReadonlySet<Classe>): boolean {
  if (marcadas.size === 0 || marcadas.has(classe)) return true
  const pai = CLASSES.find((y) => y.codigo === classe)?.pai
  return pai !== undefined && marcadas.has(pai)
}

/**
 * A classe de um código MEDIATION do tipo de artefato, pelo primeiro segmento (os códigos são hierárquicos: SSA.F1.SC é
 * escaravelho, um selo de estampar). null para o que não é tipo de artefato conhecido.
 */
export function classeDoCodigo(codigo: string): Classe {
  const [raiz] = codigo.split('.')
  if (codigo.startsWith('SEAL.CYL')) return 'selo-cilindrico'
  if (codigo.startsWith('TOOL.COIN')) return 'moeda'
  if (codigo.startsWith('AMU.FIG')) return 'amuleto-figura'
  if (codigo.startsWith('AMU.ANI')) return 'amuleto-animal'
  if (codigo.startsWith('AMU.OBJ')) return 'amuleto-objeto'
  switch (raiz) {
    case 'AMU':
      return 'amuleto'
    case 'SSA':
      return 'selo-estampar'
    case 'SEAL':
      return 'selo'
    case 'IMP':
      return 'impressao'
    case 'FIG':
      return 'estatueta'
    case 'STA':
      return 'estatua'
    case 'SCULP':
      return 'escultura'
    case 'MSK':
      return 'mascara'
    case 'STAND':
    case 'MODEL':
    case 'MSH':
      return 'suporte'
    case 'RELIEF':
      return 'relevo'
    case 'STL':
      return 'estela'
    case 'MURAL':
      return 'pintura-mural'
    case 'MOSAIC':
      return 'mosaico'
    case 'SARC':
      return 'sarcofago'
    case 'LAMP':
      return 'lamparina'
    case 'VES':
      return 'recipiente'
    case 'PEN':
      return 'pingente'
    case 'ORN':
      return 'joia'
    case 'ALT':
    case 'INC':
      return 'altar'
    default:
      return 'outros'
  }
}

/** A classe pela série da Nunn (o caminho decide o selo: «Die Rollsiegel» é cilíndrico). null para outra série. */
export function classeDaSerie(serie: string, caminho: string | null): Classe | null {
  switch (serie) {
    case 'G':
      return caminho && /Rollsiegel/i.test(caminho) ? 'selo-cilindrico' : 'selo-estampar'
    case 'T':
      return 'estatueta'
    case 'S':
      return 'escultura'
    case 'R':
      return 'relevo'
    case 'K':
      return 'recipiente'
    default:
      return null
  }
}

/** A classe pela primeira expressão do campo «objeto» da CSSL (todo registro da CSSL é um selo ou uma impressão de selo). */
export function classeDaCssl(objeto: string | null): Classe {
  const cabeca = (objeto ?? '').toLowerCase()
  if (/^\s*(cylinder seal impression|seal impression)/.test(cabeca)) return 'impressao'
  if (/^\s*cylinder seal/.test(cabeca)) return 'selo-cilindrico'
  if (/^\s*(unknown seal type|material:|corresponds|erroneously|the item)/.test(cabeca) || cabeca.trim() === '') return 'selo'
  return 'selo-estampar'
}

/**
 * A classe do objeto SKC pelo tipo que a pessoa escreveu na ficha («Selo.», «Escaravelho de esteatita»…), pela primeira
 * palavra que diz a classe. Sem nenhuma conhecida: «Sem classe».
 */
export function classeDoTipoEmPortugues(tipo: string | null): Classe {
  const t = (tipo ?? '').toLocaleLowerCase('pt').normalize('NFD').replace(/\p{M}/gu, '')
  if (/\bimpressao\b/.test(t)) return 'impressao'
  if (/\bselo cilindrico\b|\bcilindro\b/.test(t)) return 'selo-cilindrico'
  if (/\b(escaravelho|escaraboide|conoide|selo de estampar|placa)\b/.test(t)) return 'selo-estampar'
  if (/\bselo\b/.test(t)) return 'selo'
  if (/\bestatueta|\bplaqueta|\bfigurinha/.test(t)) return 'estatueta'
  if (/\bestatua\b/.test(t)) return 'estatua'
  if (/\bescultura\b/.test(t)) return 'escultura'
  if (/\bmascara\b/.test(t)) return 'mascara'
  if (/\bsuporte\b|\bmodelo\b/.test(t)) return 'suporte'
  if (/\bpintura (mural|parietal|tumular)\b|\bafresco\b/.test(t)) return 'pintura-mural'
  if (/\bmosaico\b/.test(t)) return 'mosaico'
  if (/\brelevo\b/.test(t)) return 'relevo'
  if (/\bestela\b/.test(t)) return 'estela'
  if (/\b(recipiente|vaso|tigela|jarro|jarra|calice|cratera|anfora|frasco|bacia)\b/.test(t)) return 'recipiente'
  if (/\bamuleto\b/.test(t)) return 'amuleto'
  if (/\bpingente\b/.test(t)) return 'pingente'
  if (/\b(joia|anel|bracelete|colar)\b/.test(t)) return 'joia'
  if (/\b(altar|incensario)\b/.test(t)) return 'altar'
  if (/\bmoeda\b/.test(t)) return 'moeda'
  if (/\bmarfim\b/.test(t)) return 'marfim'
  return 'sem'
}
