import { describe, it, expect } from 'vitest'
import { COMMUNES, communeKey, findCommune } from '../../datasets/communes/communes'
import { bilanCommunes, referenceMetropole, pointsDeVigilance, accidentsParCommune, victimesParModeEtAnnee, quantileBreaks } from '../../metrics/bilan'
import { offreParCommune, comptagesParAnnee, mediane } from '../../metrics/offreParCommune'

const acc = (o) => ({ annee: 2025, date: '2025-05-01', tues: 0, hospitalises: 0, legers: 1, gravite: 'leger', modes: ['vl'], victimes: [['vl', 'leger']], ...o })

describe('référentiel des communes', () => {
  it('contient les 28 communes de la métropole', () => {
    expect(COMMUNES).toHaveLength(28)
    expect(COMMUNES.reduce((s, c) => s + c.population, 0)).toBeGreaterThan(800000)
  })

  it('rapproche les noms quelle que soit la graphie', () => {
    expect(communeKey('VILLENAVE D\'ORNON')).toBe(communeKey("Villenave-d'Ornon"))
    expect(findCommune('MERIGNAC')?.insee).toBe('33281')
    expect(findCommune('St-Médard-en-Jalles')?.insee).toBe('33449')
    expect(findCommune('Paris')).toBeNull()
  })
})

describe('bilanCommunes', () => {
  const accidents = [
    acc({ commune: 'Bordeaux', victimes: [['velo', 'hospitalise']], gravite: 'grave', hospitalises: 1, legers: 0 }),
    acc({ commune: 'Bordeaux', victimes: [['pieton', 'tue']], gravite: 'mortel', tues: 1, legers: 0 }),
    acc({ commune: 'TALENCE' }),
  ]
  const offre = { BORDEAUX: { arrets: 995, kmCyclables: 268, placesVcub: 2680 }, TALENCE: { arrets: 83 } }
  const rows = bilanCommunes({ offre, accidents, nbAnnees: 1 })
  const bdx = rows.find((r) => r.commune === 'Bordeaux')

  it('produit une ligne par commune, accidents compris', () => {
    expect(rows).toHaveLength(28)
    expect(bdx).toMatchObject({ accidents: 2, tues: 1, victimesVulnerables: 2, partVulnerables: 100, victimesVelo: 1, victimesPieton: 1 })
    expect(rows.find((r) => r.commune === 'Talence').accidents).toBe(1)
  })

  it('ramène les valeurs à la population et à la surface', () => {
    expect(bdx.accidentsAn10k).toBeCloseTo((2 / 267991) * 10000, 2)
    expect(bdx.kmCyclables10k).toBeCloseTo(10, 0)
    expect(bdx.arretsKm2).toBeCloseTo(995 / 49.774, 1)
    expect(rows.find((r) => r.commune === 'Ambès').arrets).toBe(0) // offre connue mais vide
  })

  it("laisse l'offre à null quand elle est indisponible", () => {
    const sans = bilanCommunes({ offre: null, accidents })
    expect(sans[0].arrets).toBeNull()
    expect(referenceMetropole(sans).kmCyclables10k).toBeNull()
  })

  it('calcule la référence métropolitaine', () => {
    const ref = referenceMetropole(rows)
    expect(ref.accidents).toBe(3)
    expect(ref.partVulnerables).toBe(67)
  })
})

describe('points de vigilance', () => {
  it('signale une commune très au-dessus de la moyenne en victimes à vélo', () => {
    const accidents = [
      ...Array.from({ length: 20 }, () => acc({ commune: 'Talence', victimes: [['velo', 'leger']] })),
      ...Array.from({ length: 20 }, () => acc({ commune: 'Bordeaux', victimes: [['velo', 'leger']] })),
    ]
    const offre = Object.fromEntries(COMMUNES.map((c) => [c.nom, { kmCyclables: c.nom === 'Talence' ? 1 : c.population / 1000, arrets: 10 }]))
    const pts = pointsDeVigilance(bilanCommunes({ offre, accidents }))
    const talence = pts.filter((p) => p.commune === 'Talence')
    expect(talence.map((p) => p.theme)).toContain('velo')
    expect(pts.find((p) => p.commune === 'Bordeaux' && p.theme === 'velo')).toBeUndefined()
  })

  it("ignore les communes de moins de 3 000 habitants", () => {
    const accidents = Array.from({ length: 10 }, () => acc({ commune: 'Saint-Vincent-de-Paul', victimes: [['pieton', 'leger']] }))
    expect(pointsDeVigilance(bilanCommunes({ accidents }))).toEqual([])
  })
})

describe('agrégations diverses', () => {
  it('compte par commune et par mode/année', () => {
    const list = [acc({ commune: 'Pessac', annee: 2024, victimes: [['2rm', 'leger'], ['vl', 'leger']] })]
    expect(accidentsParCommune(list)['33318']).toMatchObject({ accidents: 1, victimes: 2, victimesVulnerables: 1 })
    expect(victimesParModeEtAnnee(list, [2024, 2025])).toEqual([
      { annee: 2024, pieton: 0, velo: 0, edp: 0, '2rm': 1, vl: 1, autre: 0 },
      { annee: 2025, pieton: 0, velo: 0, edp: 0, '2rm': 0, vl: 0, autre: 0 },
    ])
  })

  it('calcule des seuils de quantiles', () => {
    expect(quantileBreaks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual([3, 5, 7, 9])
    expect(quantileBreaks([null])).toEqual([])
  })
})

describe('offre et comptages (serveur)', () => {
  const square = (nom, x0) => ({ type: 'Feature', properties: { nom }, geometry: { type: 'Polygon', coordinates: [[[x0, 44], [x0 + 1, 44], [x0 + 1, 45], [x0, 45], [x0, 44]]] } })
  const contours = [square('BORDEAUX', 0), square('TALENCE', 1)]
  const pt = (x, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [x, 44.5] } })

  it("rattache l'offre aux communes", () => {
    const { communes, jeuxManquants } = offreParCommune(contours, {
      SV_ARRET_P: [pt(0.5), pt(0.6), pt(1.5)],
      CI_VCUB_P: [pt(0.5, { nbvelos: 3, nbplaces: 7 })],
      ST_PARK_P: [pt(1.2, { total: 400 })],
    })
    expect(communes.BORDEAUX).toMatchObject({ arrets: 2, stationsVcub: 1, placesVcub: 10 })
    expect(communes.TALENCE).toMatchObject({ arrets: 1, placesParking: 400 })
    expect(jeuxManquants).toContain('FV_TRVEL_L')
  })

  it('résume les comptages par année et par commune', () => {
    expect(mediane([3, 1, 2])).toBe(2)
    expect(mediane([1, 2, 3, 4])).toBe(2.5)
    const feats = [
      pt(0.5, { annee: '2024', insee: '33063', v85_vl: 45, tmjo_tv: 1000, tmjo_pl: 50 }),
      pt(0.5, { annee: '2024', insee: '33063', v85_vl: 55, tmjo_tv: 3000, tmjo_pl: 150 }),
      pt(1.5, { annee: '2024', insee: null, v85_vl: 62, tmjo_tv: 500, tmjo_pl: 0 }),
      pt(0.5, { annee: '1900', insee: '33063', v85_vl: 30 }),
    ]
    const out = comptagesParAnnee(feats, { nomParInsee: { 33063: 'Bordeaux' }, resolveNom: () => 'TALENCE' })
    expect(Object.keys(out)).toEqual(['2024'])
    expect(out[2024].metropole).toMatchObject({ comptages: 3, v85Mediane: 55, partV85Sup50: 67, tmjoMedian: 1000, partPL: 4.4 })
    expect(out[2024].communes.Bordeaux).toMatchObject({ comptages: 2, v85Mediane: 50 })
    expect(out[2024].communes.TALENCE).toMatchObject({ comptages: 1, v85Mediane: 62 })
  })
})
