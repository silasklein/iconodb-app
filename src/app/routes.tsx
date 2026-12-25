import { lazy, Suspense, type ReactElement } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { Biblia } from '../telas/Biblia'
import { Busca } from '../telas/Busca'
import { Bibliografia } from '../telas/Bibliografia'
import { Colecoes } from '../telas/Colecoes'
import { Entrar } from '../telas/Entrar'
import { Glossario } from '../telas/Glossario'
import { Grupo } from '../telas/Grupo'
import { Imagem } from '../telas/Imagem'
import { Item } from '../telas/Item'
import { Inicio } from '../telas/Inicio'
import { MinhasNotas } from '../telas/MinhasNotas'
import { Paragrafo } from '../telas/Paragrafo'
import { Leitura, ROTA_DA_LEITURA_DA_ENTRADA, ROTA_DA_LEITURA_DO_TRECHO } from '../telas/Leitura'
import { ROTA_DO_PARAGRAFO } from '../banco/paragrafos'
import { Preparando } from '../telas/Preparando'
import { Sitios } from '../telas/Sitios'
import { BarraSuperior } from '../ui/BarraSuperior'
import { Espera } from '../ui/Espera'
import { useBreakpoint } from '../ui/useBreakpoint'
import { RotaInicial } from './RotaInicial'
import { Contencao } from './Contencao'
import { AtalhosGlobais } from './useAtalhosDeNavegacao'
import { useRestaurarRolagem } from './useRestaurarRolagem'

/**
 * As telas raras saem do arquivo principal e vêm quando abertas (auditoria de 04/12/2026, T3): o Início não baixa nem
 * interpreta Revisão, Exportar, Excluídos, Nova obra, Novo objeto, Comparar, Sincronização, Novo sítio e Atalhos.
 * O service worker já guarda os pedaços, então abrir uma delas é imediato também sem internet.
 */
const EditarObra = lazy(() => import('../bibliografia/NovaObra').then((m) => ({ default: m.EditarObra })))
const NovaObra = lazy(() => import('../bibliografia/NovaObra').then((m) => ({ default: m.NovaObra })))
const Comparar = lazy(() => import('../telas/Comparar').then((m) => ({ default: m.Comparar })))
const Excluidos = lazy(() => import('../excluidos/Excluidos').then((m) => ({ default: m.Excluidos })))
const Exportar = lazy(() => import('../telas/Exportar').then((m) => ({ default: m.Exportar })))
const NovoObjeto = lazy(() => import('../telas/NovoObjeto').then((m) => ({ default: m.NovoObjeto })))
const Revisao = lazy(() => import('../telas/Revisao').then((m) => ({ default: m.Revisao })))
const Sincronizacao = lazy(() => import('../telas/Sincronizacao').then((m) => ({ default: m.Sincronizacao })))
const NovoSitio = lazy(() => import('../sitios/NovoSitio').then((m) => ({ default: m.NovoSitio })))
const Conferencia = lazy(() => import('../telas/Conferencia').then((m) => ({ default: m.Conferencia })))
const Atalhos = lazy(() => import('../telas/Atalhos').then((m) => ({ default: m.Atalhos })))

export interface Rota {
  path: string
  elemento: ReactElement
}

export const ROTAS: Rota[] = [
  {
    path: '/',
    elemento: (
      <RotaInicial>
        <BarraDasTelasLargas noInicio />
        <Inicio />
      </RotaInicial>
    ),
  },
  { path: '/entrar', elemento: <Entrar /> },
  { path: '/preparando', elemento: <Preparando /> },
  { path: '/busca', elemento: <Busca /> },
  { path: '/colecoes', elemento: <Colecoes /> },
  { path: '/grupo/:id', elemento: <Grupo /> },
  { path: '/item/:numero', elemento: <Item /> },
  // A página do § do livro em parágrafos (o GGG; Etapa 4, Tarefa 25): o português com o alemão e o inglês ao lado.
  { path: ROTA_DO_PARAGRAFO, elemento: <Paragrafo /> },
  // A leitura de uma obra de catálogo (o IPIAO no formato do §; plano «O IPIAO lido no formato do §», Tarefa 4): o passo de
  // texto que contém o trecho (rolado até ele) e o passo da entrada.
  { path: ROTA_DA_LEITURA_DO_TRECHO, elemento: <Leitura /> },
  { path: ROTA_DA_LEITURA_DA_ENTRADA, elemento: <Leitura /> },
  // Criar um objeto SKC (Tarefa 9). O objeto aberto é /item/<número> ou /item/<OB-…> (o Item resolve os dois).
  { path: '/objeto/novo', elemento: <NovoObjeto /> },
  { path: '/imagem/:id', elemento: <Imagem /> },
  // O Glossário é também a tela de /verbete/:id (lista e verbete juntos no computador): o mesmo elemento nas duas rotas.
  { path: '/glossario', elemento: <Glossario /> },
  { path: '/verbete/:id', elemento: <Glossario /> },
  { path: '/bibliografia', elemento: <Bibliografia /> },
  { path: '/obra/:id', elemento: <Bibliografia /> },
  // A obra nova do usuário (Parte 2C, bloco 3). `?citacao=<chave>&volta=<caminho>` vem da Revisão: liga a citação ao salvar.
  { path: '/obra/nova', elemento: <NovaObra /> },
  { path: '/obra/:id/editar', elemento: <EditarObra /> },
  // Passagens bíblicas (25/12/2026): os livros da Bíblia, os capítulos de um e o que os livros dizem de um capítulo
  { path: '/biblia', elemento: <Biblia /> },
  { path: '/biblia/:livro', elemento: <Biblia /> },
  { path: '/biblia/:livro/:capitulo', elemento: <Biblia /> },
  { path: '/sitios', elemento: <Sitios /> },
  // Criar um sítio do usuário (Tarefa 12). `?nome=` e `?para=<objeto>` vêm de "Novo sítio com mais dados…" na ficha de um objeto.
  { path: '/sitios/novo', elemento: <NovoSitio /> },
  { path: '/sitio/:id', elemento: <Sitios /> },
  { path: '/revisao', elemento: <Revisao /> },
  { path: '/conferir', elemento: <Conferencia /> },
  { path: '/atalhos', elemento: <Atalhos /> },
  { path: '/notas', elemento: <MinhasNotas /> },
  // A nota aberta é também a tela de /nota/:id ("nova" cria uma): no computador a lista e a nota juntas, no celular a nota sozinha.
  { path: '/nota/:id', elemento: <MinhasNotas /> },
  { path: '/sincronizacao', elemento: <Sincronizacao /> },
  // A bandeja de comparação (Tarefa 14): até 4 objetos lado a lado.
  { path: '/comparar', elemento: <Comparar /> },
  // «Cópias e exportação» (Tarefa 15; 2C, bloco 1): a cópia de segurança, a cópia completa com fotos (.zip), as regiões
  // (W3C Web Annotation) e as hipóteses para o MEDIATION. /exportar é o endereço antigo (Menu de antes, links guardados).
  { path: '/copias', elemento: <Exportar /> },
  { path: '/exportar', elemento: <Navigate to="/copias" replace /> },
  // O que a pessoa excluiu, para restaurar com aprovação (2C, bloco 1).
  { path: '/excluidos', elemento: <Excluidos /> },
]

/**
 * Telas sem a barra superior: a entrada e o primeiro download (antes de haver o que consultar) e o
 * visualizador de imagem (tela cheia). Um item que termina em "/" vale para tudo sob esse caminho.
 */
export const SEM_BARRA_SUPERIOR = ['/entrar', '/preparando', '/imagem/']
const semBarraSuperior = (pathname: string) => SEM_BARRA_SUPERIOR.some((p) => (p.endsWith('/') ? pathname.startsWith(p) : pathname === p))

/**
 * A barra superior das telas de computador (a partir de 768 px) fica fora das rotas, para
 * não remontar a cada tela. No Início o campo de busca é o da própria tela.
 */
function BarraDasTelasLargas({ noInicio = false }: { noInicio?: boolean }) {
  const { pathname } = useLocation()
  const computador = useBreakpoint() === 'computador'
  if (!computador || semBarraSuperior(pathname)) return null
  // Em "/" a barra só vem com o Início, depois que a guarda decidiu (RotaInicial): antes disso, ou se
  // o destino for outro, não há o que consultar e a barra não deve nem consultar o banco.
  if (pathname === '/' && !noInicio) return null
  return <BarraSuperior busca={pathname !== '/'} />
}

export function AppRoutes() {
  useRestaurarRolagem()
  const { pathname } = useLocation()
  return (
    <>
      <AtalhosGlobais />
      <BarraDasTelasLargas />
      <Contencao tela={pathname}>
        <Suspense fallback={<Espera />}>
          <Routes>
            {ROTAS.map((r) => (
              <Route key={r.path} path={r.path} element={r.elemento} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Contencao>
    </>
  )
}
