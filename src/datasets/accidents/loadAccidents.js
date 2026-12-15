// Chargement côté client des accidents pré-agrégés (cf. api/accidents.js).
// Repli : si la fonction est indisponible, on tente un instantané statique
// public/data/accidents/<annee>.json (généré par `npm run build:accidents`).
import { PREMIERE_ANNEE } from './baac.js'

const GRAVITES = new Set(['mortel', 'grave', 'leger'])

// Normalise / valide une réponse : le front ne dépend que de ce contrat.
export function normalizeAccidentsPayload(json, annee) {
  if (!json || !Array.isArray(json.accidents)) throw new Error('réponse accidents invalide')
  const accidents = json.accidents
    .filter((a) => a && typeof a.id === 'string' && typeof a.date === 'string')
    .map((a) => ({
      id: a.id,
      date: a.date,
      annee: Number(a.date.slice(0, 4)) || annee,
      mois: Number(a.date.slice(5, 7)) || null,
      heure: Number.isInteger(a.heure) && a.heure >= 0 && a.heure < 24 ? a.heure : null,
      commune: a.commune || '—',
      lat: Number.isFinite(a.lat) ? a.lat : null,
      lng: Number.isFinite(a.lng) ? a.lng : null,
      lum: a.lum ?? 'inconnu',
      agg: a.agg === true,
      gravite: GRAVITES.has(a.gravite) ? a.gravite : 'leger',
      tues: a.tues | 0,
      hospitalises: a.hospitalises | 0,
      legers: a.legers | 0,
      modes: Array.isArray(a.modes) ? a.modes : [],
      victimes: Array.isArray(a.victimes) ? a.victimes : [],
    }))
  const date = (v) => (v && !Number.isNaN(Date.parse(v)) ? v : null)
  return { annee: Number(json.annee) || annee, miseAJour: date(json.miseAJour), generatedAt: date(json.generatedAt), accidents, degraded: false }
}

async function getJson(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

export async function loadAccidentsYear(annee) {
  try {
    return normalizeAccidentsPayload(await getJson(`/api/accidents?annee=${annee}`), annee)
  } catch (err) {
    try {
      const snap = normalizeAccidentsPayload(await getJson(`/data/accidents/${annee}.json`), annee)
      return { ...snap, degraded: true }
    } catch {
      throw err
    }
  }
}

// Millésimes disponibles + date de dernière mise à jour du jeu sur
// data.gouv.fr ; repli sur la plage attendue si l'API ne répond pas (les
// années absentes s'afficheront alors en erreur, sans bloquer les autres).
export async function loadAccidentsYears(now = new Date()) {
  try {
    const json = await getJson('/api/accidents')
    const years = (json?.annees ?? []).filter((y) => Number.isInteger(y) && y >= PREMIERE_ANNEE)
    if (years.length) {
      const maj = json.derniereMiseAJour && !Number.isNaN(Date.parse(json.derniereMiseAJour)) ? json.derniereMiseAJour : null
      return { annees: years, derniereMiseAJour: maj, misesAJour: json.misesAJour ?? {} }
    }
  } catch { /* repli ci-dessous */ }
  const annees = []
  for (let y = PREMIERE_ANNEE; y < now.getFullYear(); y++) annees.push(y)
  return { annees, derniereMiseAJour: null, misesAJour: {} }
}
