import { describe, it, expect } from 'vitest'
import { tierOf, refreshFor } from '../../datasets/refresh'
import { REGISTRY } from '../../datasets/registry'
import { cacheControlFor } from '../../../api/datahub/[...path].js'

describe('niveaux de fraîcheur', () => {
  it('classe les jeux temps réel, quotidiens et référentiels', () => {
    expect(tierOf('ST_PARK_P')).toBe('temps-reel')
    expect(tierOf('SV_CHEM_L')).toBe('referentiel')
    expect(tierOf('ST_ARCEAU_P')).toBe('quotidien')
    expect(tierOf(undefined)).toBe('quotidien')
  })

  it('les ids temps réel existent dans le registre', () => {
    const ids = new Set(REGISTRY.map((e) => e.source.datahubId))
    for (const id of ['ST_PARK_P', 'CI_VCUB_P', 'PC_CAPTV_P', 'SV_VEHIC_P']) expect(ids.has(id)).toBe(true)
  })

  it('rafraîchit automatiquement le temps réel seulement', () => {
    expect(refreshFor('CI_VCUB_P').refetchMs).toBe(60_000)
    expect(refreshFor('ST_ARCEAU_P').refetchMs).toBe(false)
  })

  it('en-tête Cache-Control du proxy', () => {
    expect(cacheControlFor('/geojson/features/ST_PARK_P')).toContain('s-maxage=60')
    expect(cacheControlFor('/geojson/features/SV_CHEM_L')).toContain('s-maxage=86400')
  })
})
