/**
 * A descrição iconográfica da CSSL como uma voz da página (auditoria de 29/11/2026, C-1, C-7, C-9): no molde da `Leitura`,
 * com «CSSL» e o identificador na coluna da esquerda e o texto ao lado, com os verbetes e os links. Os registros com o mesmo
 * texto (Prova 7 e Prova 8) são uma voz só, com os dois identificadores.
 *
 * A voz NÃO aceita seleção de trecho para hipótese (decisão 3 do usuário, 29/11: «Minhas notas sempre são referentes à peça e
 * nunca referentes aos livros. Só um espaço de nota é suficiente.»): por isso o texto não leva `data-trecho-fonte`, que é o
 * que a seleção procura (src/hipoteses/selecao.ts). As anotações ficam em «SKC notas», o espaço único da peça.
 */
import { useId, useState } from 'react'
import { TextoComTermos } from '../item/Secoes'
import type { Idioma } from '../item/Leitura'
import type { VozCssl } from './integracao'
import { linguaDoCampo } from './integracao'
import '../item/Leitura.css'
import './Integracao.css'

const NOME_DA_LINGUA: Record<string, string> = { de: 'alemão', en: 'inglês', fr: 'francês' }
/** A partir de quantos caracteres a descrição começa recolhida em umas 6 linhas, com «Ler tudo» (O-5, 04/12/2026). */
export const LIMITE_DA_DESCRICAO = 450

export function VozDaCssl({ voz, idioma }: { voz: VozCssl; idioma: Idioma }) {
  const r = voz.registros[0]!
  const identificadores = voz.registros.map((x) => x.identificador)
  const rotulo = `CSSL ${identificadores.join(' · ')}`
  const lingua = linguaDoCampo(r, 'iconografia')
  const pt = idioma === 'pt' ? r.pt.iconografia : undefined
  // Longa (a CSSL chega a 250 palavras): começa em umas 6 linhas, e «Ler tudo» abre o resto no lugar (O-5, 04/12/2026).
  const longa = (pt?.texto ?? r.iconografia ?? '').length > LIMITE_DA_DESCRICAO
  const [inteira, setInteira] = useState(false)
  const idDoTexto = useId()
  const recolhida = longa && !inteira
  return (
    <div className="leitura voz-cssl" role="group" aria-label={rotulo} data-testid="voz-cssl">
      <div className="leitura-fonte" data-testid="leitura-fonte">
        <span className="leitura-sigla">CSSL</span>
        {identificadores.map((id) => (
          <span key={id} className="leitura-numero voz-cssl-numero">
            {id}
          </span>
        ))}
      </div>
      <div className={`leitura-corpo${recolhida ? ' voz-cssl-recolhida' : ''}`} id={idDoTexto}>
        {pt ? (
          <p className="leitura-texto" lang="pt-BR">
            <TextoComTermos texto={pt.texto} termos={pt.termos} links={r.links.iconografia?.pt} citacoesClaras portugues />
            {pt.desatualizada && <span className="leitura-aviso-junto"> (tradução de uma versão anterior do texto)</span>}
          </p>
        ) : (
          <>
            {idioma === 'pt' && <p className="leitura-aviso">Sem tradução ainda; o original, em {NOME_DA_LINGUA[lingua] ?? lingua}.</p>}
            <p className="leitura-texto" lang={lingua}>
              <TextoComTermos texto={r.iconografia!} termos={[]} links={r.links.iconografia?.original} citacoesClaras />
            </p>
          </>
        )}
        {longa && (
          <button type="button" className="voz-cssl-ler-tudo" aria-expanded={inteira} aria-controls={idDoTexto} onClick={() => setInteira((x) => !x)}>
            {inteira ? 'Recolher' : 'Ler tudo'}
          </button>
        )}
      </div>
    </div>
  )
}
