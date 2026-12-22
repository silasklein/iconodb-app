import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { ICON_NAMES } from './Icon'

/**
 * A regra dos ícones (conferência de 22/12/2026, aprovada pelo usuário): os ícones não têm rótulo, então cada desenho tem uma
 * função só, em todas as telas. Este teste lê o código das telas e recusa os cruzamentos que a conferência desfez.
 */
const SRC = join(process.cwd(), 'src')
const arquivos = (pasta: string): string[] =>
  readdirSync(pasta).flatMap((n) => {
    const p = join(pasta, n)
    if (statSync(p).isDirectory()) return arquivos(p)
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) && !p.includes('/test/') ? [p] : []
  })
const codigo = arquivos(SRC)
  .filter((p) => !p.endsWith('ui/Icon.tsx'))
  .map((p) => ({ arquivo: relative(SRC, p), texto: readFileSync(p, 'utf8') }))
const onde = (r: RegExp) => codigo.filter((c) => r.test(c.texto)).map((c) => c.arquivo)

describe('a regra dos ícones: uma função para cada um', () => {
  it('uma seção que abre aqui usa ⌄ e ⌃, nunca +, − ou ›', () => {
    expect(onde(/\? '(recolher|expandir)' : '(adicionar|detalhe|reduzir)'/)).toEqual([])
    expect(onde(/\? '(adicionar|detalhe|reduzir)' : '(recolher|expandir)'/)).toEqual([])
    expect(onde(/\? 'expandir' : 'recolher'/)).toEqual([])
    expect(onde(/\? 'recolher' : 'expandir'/).length).toBeGreaterThan(8)
  })

  it('o livro aberto é o texto do livro; o Glossário é só a seção', () => {
    expect(onde(/name="glossario"|icon="glossario"/)).toEqual([])
    expect(onde(/name="livro"/)).toContain('leitura/LerNoLivro.tsx')
  })

  it('o alfinete é só a seção Sítios: mostrar no mapa usa o mapa, em todos os lugares', () => {
    expect(onde(/name="sitios"|icon="sitios"/)).toEqual([])
    expect(onde(/name="mapa"/).sort()).toEqual(['telas/Sitio.tsx', 'telas/Sitios.tsx'])
  })

  it('+ e − do zoom são o par adicionar e reduzir; ver o mapa inteiro é ajustar', () => {
    expect(onde(/'reduzir'|icon="reduzir"/).sort()).toEqual(['sitios/Mapa.tsx', 'telas/Imagem.tsx'])
    expect(onde(/name="ampliar"/)).toEqual([])
  })

  it('todo ícone do conjunto é usado em alguma tela', () => {
    const semUso = ICON_NAMES.filter((n) => onde(new RegExp(`['"]${n}['"]`)).length === 0)
    // notas, legenda e baixar entram no Menu com as telas do celular (plano 2)
    expect(semUso.filter((n) => !['notas', 'legenda', 'baixar'].includes(n))).toEqual([])
  })
})
