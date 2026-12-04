// Indicateurs métier calculés à partir des features DataHub.
// Fonctions pures : (features, resolver) → lignes / agrégats prêts à afficher.
// Les formules elles-mêmes sont dans ./formulas.js.
import {
  tauxOccupation, tauxOccupationPondere, niveauTension, disponibiliteVcub, desequilibreVcub,
} from './formulas'

const n = (v) => {
  if (v == null || v === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}
const nomDe = (p) => p?.nom || p?.libelle || p?.ident || '—'

// Parkings hors voirie (ST_PARK_P) : une ligne par parking avec capacité connue.
// C = total (capacité temps réel), L = libres.
export function parkingRows(features, resolveCommune = () => null) {
  const rows = []
  for (const f of features ?? []) {
    const p = f?.properties || {}
    const capacite = n(p.total)
    const libres = n(p.libres)
    if (capacite == null || capacite <= 0) continue
    const taux = tauxOccupation(capacite, libres)
    rows.push({
      nom: nomDe(p),
      commune: resolveCommune(f) ?? '—',
      capacite,
      libres: libres == null ? null : Math.min(Math.max(libres, 0), capacite),
      taux: taux == null ? null : +taux.toFixed(1),
      tension: niveauTension(taux),
    })
  }
  return rows
}

// Stations VCub (CI_VCUB_P) : V = nbvelos, P = nbplaces (docks libres).
export function vcubRows(features, resolveCommune = () => null) {
  const rows = []
  for (const f of features ?? []) {
    const p = f?.properties || {}
    const velos = n(p.nbvelos)
    const placesLibres = n(p.nbplaces)
    if (velos == null || placesLibres == null) continue
    const v = Math.max(0, velos)
    const pl = Math.max(0, placesLibres)
    const dispo = disponibiliteVcub(v, pl)
    let etat = 'ok'
    if (v + pl === 0) etat = 'hors-service'
    else if (v === 0) etat = 'vide'
    else if (pl === 0) etat = 'pleine'
    rows.push({
      nom: nomDe(p),
      commune: p.commune || resolveCommune(f) || '—',
      velos: v,
      placesLibres: pl,
      capacite: v + pl,
      dispo: dispo == null ? null : +dispo.toFixed(1),
      etat,
    })
  }
  return rows
}

// Occupation pondérée par commune : τ̄ = Σ(C − L) / ΣC.
export function occupationParCommune(rows) {
  const groups = new Map()
  for (const r of rows) {
    if (!r.commune || r.commune === '—' || r.libres == null) continue
    if (!groups.has(r.commune)) groups.set(r.commune, [])
    groups.get(r.commune).push({ capacite: r.capacite, libres: r.libres })
  }
  return [...groups.entries()]
    .map(([commune, ps]) => {
      const taux = tauxOccupationPondere(ps)
      return {
        commune,
        occupancy: taux == null ? null : +taux.toFixed(1),
        capacite: ps.reduce((s, p) => s + p.capacite, 0),
        libres: ps.reduce((s, p) => s + p.libres, 0),
        parkings: ps.length,
      }
    })
    .filter((d) => d.occupancy != null)
    .sort((a, b) => b.occupancy - a.occupancy)
}

// Synthèse stationnement pour la rangée de KPI.
export function syntheseParkings(rows) {
  const avecLibres = rows.filter((r) => r.libres != null)
  const taux = tauxOccupationPondere(avecLibres.map((r) => ({ capacite: r.capacite, libres: r.libres })))
  return {
    taux,
    tension: niveauTension(taux),
    libres: avecLibres.reduce((s, r) => s + r.libres, 0),
    capacite: avecLibres.reduce((s, r) => s + r.capacite, 0),
    satures: avecLibres.filter((r) => r.tension === 'sature').length,
    n: avecLibres.length,
  }
}

// Synthèse VCub pour la rangée de KPI.
export function syntheseVcub(rows) {
  const enService = rows.filter((r) => r.etat !== 'hors-service')
  const velos = enService.reduce((s, r) => s + r.velos, 0)
  const places = enService.reduce((s, r) => s + r.placesLibres, 0)
  return {
    velos,
    placesLibres: places,
    dispo: disponibiliteVcub(velos, places),
    desequilibre: desequilibreVcub(enService),
    critiques: enService.filter((r) => r.etat === 'vide' || r.etat === 'pleine').length,
    n: enService.length,
  }
}

// Événements de circulation en cours à l'instant `now` :
// début ≤ now et (fin absente ou fin ≥ now).
export function evenementsEnCours(features, now = new Date(), { start = 'date_debut', end = 'date_fin' } = {}) {
  const t = now.getTime()
  const parse = (v) => {
    if (v == null || v === '') return null
    const d = new Date(String(v).split('#')[0])
    return isNaN(d.getTime()) ? null : d.getTime()
  }
  let count = 0
  for (const f of features ?? []) {
    const s = parse(f?.properties?.[start])
    const e = parse(f?.properties?.[end])
    if (s != null && s > t) continue
    if (e != null && e < t) continue
    if (s == null && e == null) continue
    count++
  }
  return count
}
