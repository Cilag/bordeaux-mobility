import { describe, it, expect } from 'vitest'
import { simplifyLine, slimGeojson } from '../../datasets/slimGeojson'
import { featureLengthKm } from '../../dashboard/geo'

describe('slimGeojson', () => {
  it('retire les sommets alignés et garde les extrémités', () => {
    const l = [[0, 0], [0.5, 0.000001], [1, 0], [1, 1]]
    expect(simplifyLine(l)).toEqual([[0, 0], [1, 0], [1, 1]])
  })

  it('arrondit à 6 décimales, retire les champs techniques, garde les autres', () => {
    const out = slimGeojson({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [-0.52081804, 44.84557791] }, properties: { gid: 1, geom_o: 0, rg_fv_graph_nd: 3, nom: 'A', annee: 2020 } }],
    })
    expect(out.features[0].geometry.coordinates).toEqual([-0.520818, 44.845578])
    expect(out.features[0].properties).toEqual({ nom: 'A', annee: 2020 })
  })

  it('conserve la longueur d’une ligne à moins de 0,1 %', () => {
    const coords = Array.from({ length: 500 }, (_, i) => [-0.6 + i * 1e-4, 44.8 + Math.sin(i / 40) * 1e-3 + (i % 2) * 2e-7])
    const f = { geometry: { type: 'LineString', coordinates: coords } }
    const slim = slimGeojson({ type: 'FeatureCollection', features: [f] }).features[0]
    expect(slim.geometry.coordinates.length).toBeLessThan(coords.length / 2)
    expect(Math.abs(featureLengthKm(slim) - featureLengthKm(f)) / featureLengthKm(f)).toBeLessThan(0.001)
  })

  it('garde un anneau fermé valide (≥ 4 points)', () => {
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]
    const out = slimGeojson({ type: 'FeatureCollection', features: [{ geometry: { type: 'Polygon', coordinates: [sq] }, properties: {} }] })
    expect(out.features[0].geometry.coordinates[0].length).toBeGreaterThanOrEqual(4)
  })
})
