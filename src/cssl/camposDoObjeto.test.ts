import { describe, expect, it } from 'vitest'
import { separarDoObjeto } from './camposDoObjeto'

const sem = (texto: string) => ({ texto, termos: [], links: [] })

describe('separarDoObjeto', () => {
  it('material com a cor e as frases seguintes', () => {
    const r = separarDoObjeto(sem('Conoid? (Keel 1995: § 246). Material: alabaster?; colour: whitish. Translucent. Measurements: 9 mm.'), 'original')
    expect(r.material?.texto).toBe('alabaster?; colour: whitish. Translucent.')
  })

  it('tira material, peso e conservação do objeto, no original', () => {
    const r = separarDoObjeto(sem('Conoid, type IV (Keel 1995: § 253). Material: stone. Preservation: intact. Weight: 2.63 gr. Measurements: 13.0 mm (D).'), 'original')
    expect(r.objeto.texto).toBe('Conoid, type IV (Keel 1995: § 253). Measurements: 13.0 mm (D).')
    expect(r.material?.texto).toBe('stone.')
    expect(r.conservacao?.texto).toBe('intact.')
    expect(r.peso?.texto).toBe('2.63 gr.')
  })

  it('leva as frases seguintes da conservação até o próximo rótulo', () => {
    const r = separarDoObjeto(sem('Scarab. Material: carnelian. Preservation: broken. Scarab head broken off; only fragment of ring available. Measurements: 10.5 mm (L).'), 'original')
    expect(r.conservacao?.texto).toBe('broken. Scarab head broken off; only fragment of ring available.')
    expect(r.objeto.texto).toBe('Scarab. Measurements: 10.5 mm (L).')
    expect(r.material?.texto).toBe('carnelian.')
  })

  it('no português, com as marcas de termos no lugar', () => {
    const texto = 'Escaravelho. Material: cornalina. Conservação: quebrado. Cabeça do escaravelho quebrada. Medidas: 10,5 mm (C).'
    const i = texto.indexOf('escaravelho quebrada')
    const j = texto.indexOf('cornalina')
    const r = separarDoObjeto({ texto, termos: [{ glId: 'GL-1', inicio: i, fim: i + 11 }, { glId: 'GL-2', inicio: j, fim: j + 9 }], links: [] }, 'pt')
    expect(r.conservacao?.texto).toBe('quebrado. Cabeça do escaravelho quebrada.')
    const t = r.conservacao!.termos[0]!
    expect(r.conservacao!.texto.slice(t.inicio, t.fim)).toBe('escaravelho')
    const o = r.material!.termos[0]!
    expect(r.material!.texto.slice(o.inicio, o.fim)).toBe('cornalina')
    expect(r.objeto.texto).toBe('Escaravelho. Medidas: 10,5 mm (C).')
    expect(r.peso).toBeNull()
  })

  it('peso no fim do texto e sem conservação', () => {
    const r = separarDoObjeto(sem('Finger ring. Material: gold. Measurements: 20.5 mm (L). Weight: 17.20 gr.'), 'original')
    expect(r.objeto.texto).toBe('Finger ring. Measurements: 20.5 mm (L).')
    expect(r.peso?.texto).toBe('17.20 gr.')
    expect(r.conservacao).toBeNull()
  })

  it('sem os rótulos, nada muda', () => {
    const t = sem('Scaraboid. Measurements: 12 mm.')
    expect(separarDoObjeto(t, 'original').objeto).toBe(t)
  })
})
