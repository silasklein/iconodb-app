import './LegendaDaLetra.css'

/** O que a letra dos números diz (Muller 2002, I, p. 5), numa linha embaixo do quadro: cada palavra na letra que explica. */
export function LegendaDaLetra() {
  return (
    <p className="legenda-da-letra">
      <b>negrito</b>: inteiro · normal: restituído, até 10 % de diferença · (entre parênteses): hipotético · <i>itálico</i>: incompleto
    </p>
  )
}
