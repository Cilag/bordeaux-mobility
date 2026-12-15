import { describe, it, expect } from 'vitest'
import { datasetDate, formatFreshness, oldestDate } from '../../dashboard/freshness'

describe('datasetDate', () => {
  const entry = { dateField: 'mdate' }

  it('reads the date field from the first feature', () => {
    const ds = { features: [{ properties: { mdate: '2024-03-01' } }] }
    expect(datasetDate(entry, ds)).toEqual(new Date('2024-03-01'))
  })

  it('returns null when the entry has no dateField', () => {
    expect(datasetDate({ dateField: null }, { features: [] })).toBeNull()
  })

  it('returns null when the dataset has no features', () => {
    expect(datasetDate(entry, { features: [] })).toBeNull()
  })
})

describe('formatFreshness', () => {
  it('formats a valid date in French', () => {
    expect(formatFreshness(new Date('2024-03-01'))).toBe('01/03/2024')
  })

  it('returns "date inconnue" for null', () => {
    expect(formatFreshness(null)).toBe('date inconnue')
  })

  it('returns "date inconnue" for an invalid date', () => {
    expect(formatFreshness(new Date('not-a-date'))).toBe('date inconnue')
  })
})

describe('oldestDate', () => {
  it('returns the earliest valid date', () => {
    const r = oldestDate([new Date('2024-01-01'), new Date('2020-06-01'), null])
    expect(r).toEqual(new Date('2020-06-01'))
  })

  it('returns null when there is no valid date', () => {
    expect(oldestDate([null, undefined])).toBeNull()
  })
})

describe('latestDatasetDate / newestDate / formatMaj', () => {
  it('prend la date la plus récente de toutes les features', async () => {
    const { latestDatasetDate } = await import('../../dashboard/freshness')
    const ds = { features: [{ properties: { mdate: '2024-03-01' } }, { properties: { mdate: '2025-06-02T10:00:00' } }, { properties: {} }] }
    expect(latestDatasetDate({ dateField: 'mdate' }, ds)).toEqual(new Date('2025-06-02T10:00:00'))
  })

  it('renvoie la plus récente de plusieurs dates', async () => {
    const { newestDate } = await import('../../dashboard/freshness')
    expect(newestDate([null, new Date('2024-01-01'), new Date('2025-01-01')])).toEqual(new Date('2025-01-01'))
    expect(newestDate([])).toBeNull()
  })

  it("formate aujourd'hui / hier / date, avec l'heure si connue", async () => {
    const { formatMaj } = await import('../../dashboard/freshness')
    const now = new Date(2026, 11, 15, 15, 0)
    expect(formatMaj(new Date(2026, 11, 15, 14, 50), now)).toBe("aujourd'hui à 14:50")
    expect(formatMaj(new Date(2026, 11, 14, 8, 5), now)).toBe('hier à 08:05')
    expect(formatMaj(new Date(2025, 1, 3), now)).toBe('03/02/2025')
    expect(formatMaj(null, now)).toBe('date inconnue')
  })
})
