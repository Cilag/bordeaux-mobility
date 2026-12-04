import { describe, it, expect } from 'vitest'
import { regressionLineaire, histogramme } from '../../metrics/formulas'
import { statsParCommune, repartition, evenementRows } from '../../metrics/indicators'
import { polygonAreaKm2 } from '../../dashboard/geo'

describe('régression et histogramme', () => {
  it('regressionLineaire retrouve y = 2x + 1', () => {
    const r = regressionLineaire([0, 1, 2, 3], [1, 3, 5, 7])
    expect(r.a).toBeCloseTo(2)
    expect(r.b).toBeCloseTo(1)
    expect(r.r2).toBeCloseTo(1)
    expect(regressionLineaire([1, 1], [2, 3])).toBeNull()
  })
  it('histogramme inclut la borne haute du dernier intervalle', () => {
    const h = histogramme([0, 5, 10, 50, 100], [0, 10, 50, 100])
    expect(h.map((b) => b.count)).toEqual([2, 1, 2])
  })
})

describe('géométrie', () => {
  it('polygonAreaKm2 : un carré de 0,1° à 45° N ≈ 87,5 km²', () => {
    const sq = { type: 'Polygon', coordinates: [[[0, 45], [0.1, 45], [0.1, 45.1], [0, 45.1], [0, 45]]] }
    // 0,1° lat ≈ 11,12 km ; 0,1° lon × cos(45,05°) ≈ 7,85 km
    expect(polygonAreaKm2(sq)).toBeGreaterThan(86.5)
    expect(polygonAreaKm2(sq)).toBeLessThan(88.5)
  })
})

describe('statsParCommune', () => {
  it('compte, somme et rapporte à la surface', () => {
    const f = (c, props = {}) => ({ properties: { c, ...props } })
    const rows = statsParCommune(
      { a: [f('X'), f('X'), f('Y')], b: [f('X', { km: 1.5 }), f('Y', { km: 3 })] },
      (feat) => feat.properties.c,
      { X: 2, Y: 10, Z: 5 },
      [{ key: 'arrets', layer: 'a' }, { key: 'km', layer: 'b', value: (feat) => feat.properties.km, decimals: 1 }],
    )
    const X = rows.find((r) => r.commune === 'X')
    expect(X).toMatchObject({ surface: 2, arrets: 2, arretsKm2: 1, km: 1.5, kmKm2: 0.75 })
    expect(rows.find((r) => r.commune === 'Z')).toMatchObject({ arrets: 0, arretsKm2: 0 })
  })
})

describe('repartition et événements', () => {
  it('repartition suit l’ordre demandé et ignore les zéros', () => {
    expect(repartition([{ e: 'b' }, { e: 'a' }, { e: 'b' }], 'e', ['a', 'b', 'c'])).toEqual([
      { name: 'a', value: 1 }, { name: 'b', value: 2 },
    ])
  })
  it('evenementRows calcule statut et durée', () => {
    const now = new Date('2026-12-04T12:00:00Z')
    const rows = evenementRows([
      { properties: { libelle: 'A', type: ['Déviation', 'Sens interdit'], date_debut: '2026-12-01', date_fin: '2026-12-11' } },
      { properties: { libelle: 'B', date_debut: '2027-01-01' } },
    ], () => 'Bordeaux', now)
    expect(rows[0]).toMatchObject({ type: 'Déviation, Sens interdit', statut: 'en cours', dureeJours: 10, commune: 'Bordeaux' })
    expect(rows[1].statut).toBe('à venir')
  })
})
