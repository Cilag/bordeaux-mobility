import { describe, it, expect } from 'vitest'
import {
  tauxOccupation, tauxOccupationPondere, niveauTension, disponibiliteVcub,
  desequilibreVcub, densite, ratio, variation, pearson, normaliser,
} from '../../metrics/formulas'

describe('formules de croisement', () => {
  it('tauxOccupation : (C − L) / C', () => {
    expect(tauxOccupation(200, 50)).toBe(75)
    expect(tauxOccupation(100, 150)).toBe(0) // libres > capacité → borné
    expect(tauxOccupation(100, -5)).toBe(100)
    expect(tauxOccupation(0, 0)).toBeNull()
    expect(tauxOccupation('abc', 3)).toBeNull()
  })

  it('tauxOccupationPondere pondère par la capacité', () => {
    // moyenne simple = (100 + 0) / 2 = 50 ; pondérée = 10 / 1010 ≈ 0.99
    const t = tauxOccupationPondere([
      { capacite: 10, libres: 0 },
      { capacite: 1000, libres: 1000 },
    ])
    expect(t).toBeCloseTo(0.99, 2)
    expect(tauxOccupationPondere([])).toBeNull()
  })

  it('niveauTension', () => {
    expect(niveauTension(95)).toBe('sature')
    expect(niveauTension(75)).toBe('tendu')
    expect(niveauTension(10)).toBe('fluide')
    expect(niveauTension(null)).toBe('inconnu')
  })

  it('disponibiliteVcub et déséquilibre', () => {
    expect(disponibiliteVcub(5, 15)).toBe(25)
    expect(disponibiliteVcub(0, 0)).toBeNull()
    expect(desequilibreVcub([
      { velos: 0, placesLibres: 10 },
      { velos: 10, placesLibres: 0 },
      { velos: 5, placesLibres: 5 },
      { velos: 2, placesLibres: 8 },
    ])).toBe(50)
  })

  it('densite, ratio, variation', () => {
    expect(densite(50, 10)).toBe(5)
    expect(densite(50, 0)).toBeNull()
    expect(ratio(300, 3)).toBe(100)
    expect(ratio(1, 0)).toBeNull()
    expect(variation(100, 120)).toBe(20)
    expect(variation(0, 5)).toBeNull()
  })

  it('pearson', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1)
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1)
    expect(pearson([1, 2], [1, 2])).toBeNull()
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull()
  })

  it('normaliser', () => {
    expect(normaliser([0, 5, 10])).toEqual([0, 50, 100])
    expect(normaliser([3, 3])).toEqual([100, 100])
    expect(normaliser([null, 2, 4])).toEqual([null, 0, 100])
  })
})

import { memoizeByFeature } from '../../dashboard/geo'
describe('memoizeByFeature', () => {
  it('appelle le résolveur une seule fois par feature', () => {
    let calls = 0
    const r = memoizeByFeature(() => { calls++; return 'Bordeaux' })
    const f = { geometry: null }
    expect(r(f)).toBe('Bordeaux')
    expect(r(f)).toBe('Bordeaux')
    expect(calls).toBe(1)
    expect(r(null)).toBe('Bordeaux')
  })
})
