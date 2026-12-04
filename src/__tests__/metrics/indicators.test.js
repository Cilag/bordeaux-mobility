import { describe, it, expect } from 'vitest'
import {
  parkingRows, vcubRows, occupationParCommune, syntheseParkings, syntheseVcub, evenementsEnCours,
} from '../../metrics/indicators'

const pt = (properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties })

describe('indicateurs métier', () => {
  const parkings = parkingRows([
    pt({ nom: 'A', total: 100, libres: 5, commune: 'Bordeaux' }),
    pt({ nom: 'B', total: 300, libres: 150 }),
    pt({ nom: 'C', total: 0, libres: 0 }), // capacité nulle : ignoré
    pt({ nom: 'D', total: 50, libres: null }), // libres inconnu : gardé, taux null
  ], (f) => f.properties.commune ?? 'Mérignac')

  it('parkingRows : taux et tension', () => {
    expect(parkings).toHaveLength(3)
    expect(parkings[0]).toMatchObject({ nom: 'A', taux: 95, tension: 'sature', commune: 'Bordeaux' })
    expect(parkings[1]).toMatchObject({ nom: 'B', taux: 50, tension: 'fluide', commune: 'Mérignac' })
    expect(parkings[2]).toMatchObject({ nom: 'D', taux: null, tension: 'inconnu' })
  })

  it('syntheseParkings pondère par la capacité et ignore les libres inconnus', () => {
    const s = syntheseParkings(parkings)
    // (95 + 150) / 400
    expect(s.taux).toBeCloseTo(61.25)
    expect(s.libres).toBe(155)
    expect(s.satures).toBe(1)
    expect(s.n).toBe(2)
  })

  it('occupationParCommune trie par occupation décroissante', () => {
    const rows = occupationParCommune(parkings)
    expect(rows.map((r) => r.commune)).toEqual(['Bordeaux', 'Mérignac'])
    expect(rows[0]).toMatchObject({ occupancy: 95, capacite: 100, libres: 5, parkings: 1 })
  })

  it('vcubRows et syntheseVcub', () => {
    const rows = vcubRows([
      pt({ nom: 'S1', nbvelos: 0, nbplaces: 10, commune: 'Bordeaux' }),
      pt({ nom: 'S2', nbvelos: 8, nbplaces: 0, commune: 'Bordeaux' }),
      pt({ nom: 'S3', nbvelos: 4, nbplaces: 4, commune: 'Talence' }),
      pt({ nom: 'S4', nbvelos: 0, nbplaces: 0, commune: 'Talence' }),
    ])
    expect(rows.map((r) => r.etat)).toEqual(['vide', 'pleine', 'ok', 'hors-service'])
    const s = syntheseVcub(rows)
    expect(s).toMatchObject({ velos: 12, placesLibres: 14, critiques: 2, n: 3 })
    expect(s.dispo).toBeCloseTo((12 / 26) * 100)
  })

  it('evenementsEnCours', () => {
    const now = new Date('2026-12-04T10:00:00Z')
    const n = evenementsEnCours([
      pt({ date_debut: '2026-12-01', date_fin: '2026-12-10' }), // en cours
      pt({ date_debut: '2026-12-01', date_fin: null }), // ouvert : en cours
      pt({ date_debut: '2026-12-20', date_fin: '2026-12-21' }), // futur
      pt({ date_debut: '2026-11-01', date_fin: '2026-11-02' }), // passé
      pt({}), // sans dates : ignoré
    ], now)
    expect(n).toBe(2)
  })
})
