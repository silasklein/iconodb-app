/** A nota no lugar das páginas que o PDF não tem: uma linha à parte, com o texto e as posições intactos. */
import { render } from '@testing-library/react'
import { Pedaco } from './Italico'

const falta = (c: HTMLElement) => [...c.querySelectorAll('.falta')].map((f) => f.textContent!.trim())

it('o trecho que é só a nota', () => {
  const { container } = render(<p><Pedaco texto="Falta aqui a p. 29: fim do catálogo." b={0} /></p>)
  expect(falta(container)).toEqual(['Falta aqui a p. 29: fim do catálogo.'])
})

it('no meio de um parágrafo, e o texto inteiro fica igual', () => {
  const texto = 'que serve de […]\n\nFaltam aqui as pp. 20–21: fim do quadro.\n\n[…] como matéria'
  const { container } = render(<p><Pedaco texto={texto} b={40} /></p>)
  expect(falta(container)).toEqual(['Faltam aqui as pp. 20–21: fim do quadro.'])
  expect(container.textContent).toBe(texto)
})

it('a frase do livro que só se parece com ela fica como está', () => {
  expect(falta(render(<Pedaco texto="O autor diz: Falta aqui a p. 3 do manuscrito." b={0} />).container)).toEqual([])
})
