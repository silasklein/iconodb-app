import { describe, expect, it } from 'vitest'
import { semONumero } from './Leitura'

describe('o número da seção só uma vez', () => {
  it.each([
    ['2025b · § 9.2', '9.2 Sobre universos', 'Sobre universos'],
    ['2019 · Beitin 3', 'Beitin 3. Selo cilíndrico', 'Selo cilíndrico'],
    ['§ 1.3', '1.3. Ísis', 'Ísis'],
    ['§ 1.3.B.II', '1.3.B.II. Ísis e o menino Hórus mamando em formato pequeno', 'Ísis e o menino Hórus mamando em formato pequeno'],
    ['nº 22', '22. Ísis entronizada', 'Ísis entronizada'],
    ['§ 1.3', '1.30. Outra seção', '1.30. Outra seção'],
    ['nº 2', '22. Ísis entronizada', '22. Ísis entronizada'],
    ['nº 22', '22', '22'],
    ['p. 47', 'Figuras sentadas', 'Figuras sentadas'],
  ])('%s · %s', (titulo, subtitulo, fica) => {
    expect(semONumero(titulo, subtitulo)).toBe(fica)
  })
})
