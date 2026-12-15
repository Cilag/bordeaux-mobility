import { describe, it, expect } from 'vitest'
import {
  filterAccidents, synthese, variation, parAnnee, parCommune, victimesParMode,
  parHeure, jourSemaine, matriceJourHeure, parLuminosite, accidentsMortels,
} from '../../metrics/accidents'
import { normalizeAccidentsPayload } from '../../datasets/accidents/loadAccidents'

const raw = {
  annee: 2025,
  accidents: [
    { id: '1', date: '2025-03-10', heure: 19, commune: 'Bordeaux', lat: 44.8, lng: -0.6, lum: 'nuit', gravite: 'grave', tues: 0, hospitalises: 1, legers: 1, modes: ['vl', 'velo'], victimes: [['velo', 'hospitalise'], ['vl', 'leger']] },
    { id: '2', date: '2025-03-15', heure: 8, commune: 'Mérignac', lat: 44.8, lng: -0.7, lum: 'jour', gravite: 'mortel', tues: 1, hospitalises: 0, legers: 0, modes: ['2rm'], victimes: [['2rm', 'tue']] },
    { id: '3', date: '2024-06-01', heure: 99, commune: 'Bordeaux', lat: null, lng: null, lum: 'jour', gravite: 'nimporte', tues: 0, hospitalises: 0, legers: 2, modes: ['vl', 'pieton'], victimes: [['pieton', 'leger'], ['pieton', 'leger']] },
    { bad: true },
  ],
}
const { accidents } = normalizeAccidentsPayload(raw, 2025)

describe('normalizeAccidentsPayload', () => {
  it('écarte les lignes invalides et borne les valeurs', () => {
    expect(accidents).toHaveLength(3)
    expect(accidents[2]).toMatchObject({ annee: 2024, heure: null, gravite: 'leger', lat: null })
  })

  it('rejette une réponse sans tableau accidents', () => {
    expect(() => normalizeAccidentsPayload({ error: 'x' })).toThrow()
  })
})

describe('indicateurs accidents', () => {
  it('filtre par année, commune, mode et gravité', () => {
    expect(filterAccidents(accidents, { annee: 2025 })).toHaveLength(2)
    expect(filterAccidents(accidents, { commune: 'Bordeaux' })).toHaveLength(2)
    expect(filterAccidents(accidents, { mode: 'pieton' }).map((a) => a.id)).toEqual(['3'])
    expect(filterAccidents(accidents, { gravite: 'mortel' }).map((a) => a.id)).toEqual(['2'])
  })

  it('synthétise victimes et indice de gravité', () => {
    expect(synthese(accidents)).toMatchObject({ accidents: 3, tues: 1, hospitalises: 1, legers: 3, mortels: 1, victimes: 5 })
    expect(synthese(accidents).indiceGravite).toBeCloseTo(33.33, 1)
    expect(synthese([]).indiceGravite).toBeNull()
  })

  it('calcule une variation relative', () => {
    expect(variation(110, 100)).toBeCloseTo(10)
    expect(variation(5, 0)).toBeNull()
  })

  it('compte par année et par gravité, années vides comprises', () => {
    expect(parAnnee(accidents, [2023, 2024, 2025])).toEqual([
      { annee: 2023, mortel: 0, grave: 0, leger: 0, tues: 0, hospitalises: 0, total: 0 },
      { annee: 2024, mortel: 0, grave: 0, leger: 1, tues: 0, hospitalises: 0, total: 1 },
      { annee: 2025, mortel: 1, grave: 1, leger: 0, tues: 1, hospitalises: 1, total: 2 },
    ])
  })

  it('classe les communes', () => {
    expect(parCommune(accidents)[0]).toEqual({ commune: 'Bordeaux', accidents: 2, tues: 0, hospitalises: 1, legers: 3 })
  })

  it('répartit les victimes par mode', () => {
    const m = Object.fromEntries(victimesParMode(accidents).map((r) => [r.mode, r]))
    expect(m.pieton).toMatchObject({ leger: 2, total: 2 })
    expect(m['2rm']).toMatchObject({ tue: 1 })
    expect(m.pl).toBeUndefined()
  })

  it('calcule jour de semaine et matrice jour × heure', () => {
    expect(jourSemaine('2025-03-10')).toBe(0) // lundi
    expect(jourSemaine('2025-03-15')).toBe(5) // samedi
    const mat = matriceJourHeure(accidents)
    expect(mat[0].heures[19]).toBe(1)
    expect(mat[5].heures[8]).toBe(1)
    expect(parHeure(accidents).reduce((s, b) => s + b.count, 0)).toBe(2) // heure inconnue exclue
  })

  it('répartit par luminosité et liste les accidents mortels', () => {
    expect(parLuminosite(accidents)).toEqual([{ name: 'jour', value: 2 }, { name: 'nuit', value: 1 }])
    expect(accidentsMortels(accidents)).toEqual([
      { date: '2025-03-15', commune: 'Mérignac', heure: 8, tues: 1, blesses: 0, modes: 'Deux-roues motorisé', lum: 'Plein jour' },
    ])
  })
})
