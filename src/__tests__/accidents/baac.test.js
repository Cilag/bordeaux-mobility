import { describe, it, expect } from 'vitest'
import {
  splitCsvLine, parseBaacCsv, parseCoord, buildAccidents, pickResources, availableYears, modeFromCatv, yearUpdatedAt,
} from '../../datasets/accidents/baac'

// Extraits au format réel des fichiers 2025 (et en-tête Accident_Id de 2022).
const CARACT = [
  '"Num_Acc";"jour";"mois";"an";"hrmn";"lum";"dep";"com";"agg";"int";"atm";"col";"adr";"lat";"long"',
  '"202500000001";"5";"05";"2025";"15:35";"1";"02";"02363";"1";"1";"1";"7";"N/A";"49,51853600";"3,24798300"',
  '"202500000086";"10";"03";"2025";"19:03";"2";"33";"33063";"2";"1";"1";"6";"231 rue judaique";"44,84047000";" -0,59665900"',
  '"202500000090";"14";"07";"2025";"23:40";"4";"33";"33281";"1";"1";"1";"3";"ROCADE A 630";"44,81706000";" -0,67293000"',
].join('\r\n')
const VEHICULES = [
  '"Num_Acc";"id_vehicule";"num_veh";"senc";"catv";"obs";"obsm";"choc";"manv";"motor";"occutc"',
  '"202500000001";"155 975 242";"A01";"2";"33";"13";"0";"1";"1";"1";""',
  '"202500000086";"155 975 300";"A01";"1";"7";"0";"1";"1";"1";"1";""',
  '"202500000086";"155 975 301";"B01";"1";"80";"0";"2";"1";"1";"1";""',
  '"202500000090";"155 975 400";"A01";"1";"33";"0";"2";"1";"1";"1";""',
].join('\n')
const USAGERS = [
  '"Num_Acc";"id_usager";"id_vehicule";"num_veh";"place";"catu";"grav";"sexe";"an_nais";"trajet";"secu1";"secu2";"secu3";"locp";"actp";"etatp"',
  '"202500000001";"1";"155 975 242";"A01";"1";"1";"2";"1";"2004";"5";"2";"6";" -1";"0";"0";" -1"',
  '"202500000086";"2";"155 975 300";"A01";"1";"1";"1";"1";"1980";"5";"1";"-1";"-1";"0";"0";"-1"',
  '"202500000086";"3";"155 975 301";"B01";"1";"1";"3";"2";"1999";"5";"2";"-1";"-1";"0";"0";"-1"',
  '"202500000086";"4";"155 975 300";"A01";"1";"3";"4";"1";"1960";"5";"-1";"-1";"-1";"1";"1";"1"',
  '"202500000090";"5";"155 975 400";"A01";"1";"1";"2";"1";"1990";"5";"2";"-1";"-1";"0";"0";"-1"',
].join('\n')

describe('lecture des CSV BAAC', () => {
  it('découpe une ligne avec guillemets et espaces', () => {
    expect(splitCsvLine('"a";"b;c";" -0,5";"x""y"')).toEqual(['a', 'b;c', '-0,5', 'x"y'])
  })

  it('lit la virgule décimale et ignore 0 / vide', () => {
    expect(parseCoord(' -0,59665900')).toBeCloseTo(-0.596659)
    expect(parseCoord('0,0')).toBeNull()
    expect(parseCoord('')).toBeNull()
  })

  it('renomme Accident_Id (millésime 2022) en Num_Acc', () => {
    const rows = [...parseBaacCsv('"Accident_Id";"com"\n"202200000001";"33063"')]
    expect(rows).toEqual([{ Num_Acc: '202200000001', com: '33063' }])
  })

  it('ne garde que les accidents demandés', () => {
    const rows = [...parseBaacCsv(VEHICULES, new Set(['202500000090']))]
    expect(rows.map((r) => r.catv)).toEqual(['33'])
  })

  it('classe les catégories de véhicules', () => {
    expect(modeFromCatv('1')).toBe('velo')
    expect(modeFromCatv('80')).toBe('velo')
    expect(modeFromCatv('50')).toBe('edp')
    expect(modeFromCatv('33')).toBe('2rm')
    expect(modeFromCatv('7')).toBe('vl')
    expect(modeFromCatv('40')).toBe('tc')
    expect(modeFromCatv('99')).toBe('autre')
  })
})

describe('buildAccidents', () => {
  const { annee, accidents } = buildAccidents({ caracteristiques: CARACT, vehicules: VEHICULES, usagers: USAGERS }, 2025)

  it('ne garde que les communes de Bordeaux Métropole, triées par date', () => {
    expect(annee).toBe(2025)
    expect(accidents.map((a) => a.id)).toEqual(['202500000086', '202500000090'])
    expect(accidents.map((a) => a.commune)).toEqual(['Bordeaux', 'Mérignac'])
  })

  it('normalise date, heure, position et luminosité', () => {
    const a = accidents[0]
    expect(a).toMatchObject({ date: '2025-03-10', heure: 19, lat: 44.84047, lng: -0.59666, lum: 'aube', agg: true })
  })

  it('compte les victimes par gravité et par mode (piéton compris)', () => {
    const a = accidents[0]
    expect(a).toMatchObject({ tues: 0, hospitalises: 1, legers: 1, gravite: 'grave' })
    expect(a.modes.sort()).toEqual(['pieton', 'velo', 'vl'])
    expect(a.victimes).toEqual([['velo', 'hospitalise'], ['pieton', 'leger']])
  })

  it('classe en mortel un accident avec un tué', () => {
    expect(accidents[1]).toMatchObject({ gravite: 'mortel', tues: 1, modes: ['2rm'], lum: 'nuit' })
  })
})

describe('ressources data.gouv.fr', () => {
  const dataset = {
    resources: [
      { title: 'Caract_2025.csv', url: 'c25', last_modified: '2026-10-30T14:15:19+00:00' },
      { title: 'Vehicules_2025.csv', url: 'v25', last_modified: '2026-12-01T16:05:56+00:00' },
      { title: 'vehicules-immatricule-baac-2025.csv', url: 'immat25', last_modified: '2026-12-10T00:00:00+00:00' },
      { title: 'Usagers_2025.csv', url: 'u25', last_modified: '2026-10-30T14:14:45+00:00' },
      { title: 'Lieux_2025.csv', url: 'l25' },
      { title: 'carcteristiques-2022.csv', url: 'c22' },
      { title: 'vehicules-2022.csv', url: 'v22' },
      { title: 'usagers-2022.csv', url: 'u22' },
      { title: 'caracteristiques-2019.csv', url: 'c19' },
      { title: 'vehicules-2019.csv', url: 'v19' },
      { title: 'usagers-2019.csv', url: 'u19' },
    ],
  }

  it("repère les 3 fichiers d'une année malgré les variations de nommage", () => {
    expect(pickResources(dataset, 2025)).toEqual({ caracteristiques: 'c25', vehicules: 'v25', usagers: 'u25' })
    expect(pickResources(dataset, 2022)).toEqual({ caracteristiques: 'c22', vehicules: 'v22', usagers: 'u22' })
    expect(pickResources(dataset, 2024)).toBeNull()
  })

  it("date la mise à jour d'une année avec ses 3 fichiers seulement", () => {
    expect(yearUpdatedAt(dataset, 2025)).toBe('2026-12-01T16:05:56.000Z')
    expect(yearUpdatedAt(dataset, 2022)).toBeNull()
    expect(yearUpdatedAt(dataset, 2024)).toBeNull()
  })

  it('ne retient que les années complètes à partir de 2020', () => {
    expect(availableYears(dataset, new Date('2026-12-15'))).toEqual([2022, 2025])
  })
})
