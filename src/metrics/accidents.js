// Indicateurs de sécurité routière calculés sur les accidents normalisés
// (cf. src/datasets/accidents/loadAccidents.js). Fonctions pures, testées.

export const MODE_LABELS = {
  pieton: 'Piéton', velo: 'Vélo', edp: 'Trottinette / EDP', '2rm': 'Deux-roues motorisé',
  vl: 'Voiture / utilitaire', pl: 'Poids lourd', tc: 'Bus / tram / car', autre: 'Autre',
}
export const MODE_ORDER = ['pieton', 'velo', 'edp', '2rm', 'vl', 'pl', 'tc', 'autre']
export const GRAVITE_LABELS = { mortel: 'Mortel', grave: 'Grave (hospitalisé)', leger: 'Léger' }
export const GRAVITE_COLORS = { mortel: '#B91C1C', grave: '#EA580C', leger: '#F2B705' }
export const LUM_LABELS = { jour: 'Plein jour', aube: 'Aube / crépuscule', nuit: 'Nuit', inconnu: 'Non renseigné' }
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const MOIS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']

// filters : { annee?: number|null, commune?: string|null, mode?: string|null, gravite?: string|null }
export function filterAccidents(accidents, { annee = null, commune = null, mode = null, gravite = null } = {}) {
  return accidents.filter((a) =>
    (annee == null || a.annee === annee)
    && (!commune || a.commune === commune)
    && (!mode || a.modes.includes(mode))
    && (!gravite || a.gravite === gravite))
}

export function synthese(accidents) {
  let tues = 0, hospitalises = 0, legers = 0, mortels = 0
  for (const a of accidents) {
    tues += a.tues; hospitalises += a.hospitalises; legers += a.legers
    if (a.gravite === 'mortel') mortels++
  }
  const n = accidents.length
  // Indice de gravité : tués pour 100 accidents corporels.
  return { accidents: n, tues, hospitalises, legers, mortels, victimes: tues + hospitalises + legers, indiceGravite: n ? (tues / n) * 100 : null }
}

// Variation relative en % (null si base nulle).
export function variation(cur, prev) {
  if (prev == null || prev === 0 || cur == null) return null
  return ((cur - prev) / prev) * 100
}

export function parAnnee(accidents, annees) {
  const acc = Object.fromEntries(annees.map((y) => [y, { annee: y, mortel: 0, grave: 0, leger: 0, tues: 0, hospitalises: 0 }]))
  for (const a of accidents) {
    const r = acc[a.annee]
    if (!r) continue
    r[a.gravite]++
    r.tues += a.tues
    r.hospitalises += a.hospitalises
  }
  return annees.map((y) => ({ ...acc[y], total: acc[y].mortel + acc[y].grave + acc[y].leger }))
}

export function parCommune(accidents, limit = 15) {
  const acc = {}
  for (const a of accidents) {
    if (!acc[a.commune]) acc[a.commune] = { commune: a.commune, accidents: 0, tues: 0, hospitalises: 0, legers: 0 }
    const r = acc[a.commune]
    r.accidents++; r.tues += a.tues; r.hospitalises += a.hospitalises; r.legers += a.legers
  }
  return Object.values(acc).sort((x, y) => y.accidents - x.accidents).slice(0, limit)
}

// Victimes (tués / hospitalisés / légers) par mode de déplacement de la victime.
export function victimesParMode(accidents) {
  const acc = Object.fromEntries(MODE_ORDER.map((m) => [m, { mode: m, label: MODE_LABELS[m], tue: 0, hospitalise: 0, leger: 0 }]))
  for (const a of accidents) {
    for (const [m, g] of a.victimes) {
      const r = acc[m] ?? acc.autre
      if (g in r) r[g]++
    }
  }
  return MODE_ORDER.map((m) => ({ ...acc[m], total: acc[m].tue + acc[m].hospitalise + acc[m].leger })).filter((r) => r.total > 0)
}

export function parHeure(accidents) {
  const bins = Array.from({ length: 24 }, (_, h) => ({ bin: `${h} h`, lo: h, count: 0 }))
  for (const a of accidents) if (a.heure != null) bins[a.heure].count++
  return bins
}

// Jour de semaine (lundi = 0) d'une date AAAA-MM-JJ, sans dépendre du fuseau.
export function jourSemaine(date) {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

export function parJourSemaine(accidents) {
  const bins = JOURS.map((j, i) => ({ bin: j, lo: i, count: 0 }))
  for (const a of accidents) bins[jourSemaine(a.date)].count++
  return bins
}

export function parMois(accidents) {
  const bins = MOIS.map((m, i) => ({ bin: m, lo: i + 1, count: 0 }))
  for (const a of accidents) if (a.mois >= 1 && a.mois <= 12) bins[a.mois - 1].count++
  return bins
}

// Matrice jour × heure (heatmap) : [{ jour, heures: [n0..n23] }]
export function matriceJourHeure(accidents) {
  const rows = JOURS.map((j) => ({ jour: j, heures: Array(24).fill(0) }))
  for (const a of accidents) if (a.heure != null) rows[jourSemaine(a.date)].heures[a.heure]++
  return rows
}

export function parLuminosite(accidents) {
  const acc = {}
  for (const a of accidents) acc[a.lum] = (acc[a.lum] || 0) + 1
  return ['jour', 'aube', 'nuit', 'inconnu'].filter((k) => acc[k]).map((k) => ({ name: k, value: acc[k] }))
}

export function parGravite(accidents) {
  const acc = { mortel: 0, grave: 0, leger: 0 }
  for (const a of accidents) acc[a.gravite]++
  return ['mortel', 'grave', 'leger'].filter((k) => acc[k]).map((k) => ({ name: k, value: acc[k] }))
}

export function accidentsMortels(accidents) {
  return accidents
    .filter((a) => a.gravite === 'mortel')
    .map((a) => ({
      date: a.date, commune: a.commune, heure: a.heure, tues: a.tues, blesses: a.hospitalises + a.legers,
      modes: a.modes.map((m) => MODE_LABELS[m] ?? m).join(', '),
      lum: LUM_LABELS[a.lum] ?? a.lum,
    }))
    .sort((x, y) => (x.date < y.date ? 1 : -1))
}
