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

// Agrège plusieurs jeux par commune en une ligne d'indicateurs.
// layers : { [id]: features[] } ; areas : { commune: km² }
// mesures : [{ key, layer, value?: (feature) => number }] — value par défaut = 1 (comptage).
// Chaque ligne reçoit aussi `surface` et, pour chaque mesure, `${key}Km2` = valeur / surface.
export function statsParCommune(layers, resolveCommune, areas, mesures) {
  const rows = new Map()
  const row = (c) => {
    if (!rows.has(c)) {
      const r = { commune: c, surface: areas[c] ?? null }
      for (const m of mesures) r[m.key] = 0
      rows.set(c, r)
    }
    return rows.get(c)
  }
  Object.keys(areas).forEach(row)
  for (const m of mesures) {
    for (const f of layers[m.layer] ?? []) {
      const c = resolveCommune(f)
      if (!c) continue
      const v = m.value ? m.value(f) : 1
      if (Number.isFinite(v)) row(c)[m.key] += v
    }
  }
  return [...rows.values()].map((r) => {
    const out = { ...r }
    for (const m of mesures) {
      out[m.key] = +out[m.key].toFixed(m.decimals ?? 0)
      out[`${m.key}Km2`] = r.surface ? +(r[m.key] / r.surface).toFixed(2) : null
    }
    if (out.surface != null) out.surface = +out.surface.toFixed(1)
    return out
  })
}

// Répartition d'un champ catégoriel : [{ name, value }] (ordre de `ordre` si fourni).
export function repartition(rows, key, ordre = null) {
  const acc = {}
  for (const r of rows) acc[r[key]] = (acc[r[key]] || 0) + 1
  const names = ordre ?? Object.keys(acc)
  return names.filter((k) => acc[k]).map((k) => ({ name: k, value: acc[k] }))
}

// Événements de circulation : une ligne par événement, avec un statut.
export function evenementRows(features, resolveCommune = () => null, now = new Date()) {
  const t = now.getTime()
  const d = (v) => {
    if (!v) return null
    const x = new Date(String(v).split('#')[0])
    return isNaN(x.getTime()) ? null : x
  }
  const txt = (v) => (Array.isArray(v) ? v.join(', ') : v ?? '—')
  return (features ?? []).map((f) => {
    const p = f?.properties || {}
    const debut = d(p.date_debut)
    const fin = d(p.date_fin)
    let statut = 'en cours'
    if (debut && debut.getTime() > t) statut = 'à venir'
    else if (fin && fin.getTime() < t) statut = 'terminé'
    return {
      libelle: p.libelle || p.nom || '—',
      type: txt(p.type),
      motif: txt(p.description),
      commune: resolveCommune(f) ?? '—',
      debut: debut ? debut.toISOString().slice(0, 10) : null,
      fin: fin ? fin.toISOString().slice(0, 10) : null,
      dureeJours: debut && fin ? Math.round((fin - debut) / 86400000) : null,
      statut,
    }
  })
}
