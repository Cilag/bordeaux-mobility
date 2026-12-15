// Bilan par commune : offre de transport (DataHub, via /api/bilan),
// accidentologie (BAAC, via /api/accidents) et population (INSEE),
// ramenées à des ratios comparables (pour 10 000 habitants, par km²).
// Fonctions pures, testées : src/__tests__/metrics/bilan.test.js.
import { COMMUNES, findCommune } from '../datasets/communes/communes.js'

const VULNERABLES = new Set(['pieton', 'velo', 'edp', '2rm'])
const per10k = (v, pop) => (v == null || !pop ? null : (v / pop) * 10000)
const perKm2 = (v, km2) => (v == null || !km2 ? null : v / km2)
const round = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d)

// Agrège les accidents par commune (période complète fournie).
// Renvoie { [insee]: { accidents, tues, graves, victimes, victimesVulnerables, victimesVelo, victimesPieton } }
export function accidentsParCommune(accidents) {
  const out = {}
  for (const a of accidents) {
    const c = findCommune(a.commune)
    if (!c) continue
    const r = (out[c.insee] ??= { accidents: 0, tues: 0, graves: 0, victimes: 0, victimesVulnerables: 0, victimesVelo: 0, victimesPieton: 0 })
    r.accidents++
    r.tues += a.tues
    if (a.gravite !== 'leger') r.graves++
    for (const [mode] of a.victimes) {
      r.victimes++
      if (VULNERABLES.has(mode)) r.victimesVulnerables++
      if (mode === 'velo') r.victimesVelo++
      if (mode === 'pieton') r.victimesPieton++
    }
  }
  return out
}

// offre : { [nomCommune]: { arrets, kmCouloirsBus, kmCyclables, stationsVcub, placesVcub,
//           placesParking, pointsCharge, arceaux, autopartage } } (clés = noms DataHub)
// accidents : lignes normalisées ; nbAnnees : durée couverte (moyenne annuelle).
export function bilanCommunes({ offre = null, accidents = [], nbAnnees = 1 }) {
  const offreParInsee = {}
  if (offre) {
    for (const [nom, v] of Object.entries(offre)) {
      const c = findCommune(nom)
      if (c) offreParInsee[c.insee] = v
    }
  }
  const acc = accidentsParCommune(accidents)
  const ans = Math.max(1, nbAnnees)
  return COMMUNES.map((c) => {
    const km2 = c.surfaceHa / 100
    const o = offre ? (offreParInsee[c.insee] ?? {}) : null
    const val = (k) => (o ? (o[k] ?? 0) : null)
    const a = acc[c.insee] ?? { accidents: 0, tues: 0, graves: 0, victimes: 0, victimesVulnerables: 0, victimesVelo: 0, victimesPieton: 0 }
    return {
      commune: c.nom,
      insee: c.insee,
      population: c.population,
      surface: round(km2, 1),
      densite: Math.round(c.population / km2),
      arrets: val('arrets'),
      arretsKm2: round(perKm2(val('arrets'), km2)),
      kmCyclables: round(val('kmCyclables')),
      kmCyclables10k: round(per10k(val('kmCyclables'), c.population)),
      kmCouloirsBus: round(val('kmCouloirsBus')),
      placesVcub: val('placesVcub'),
      placesVcub10k: round(per10k(val('placesVcub'), c.population)),
      placesParking: val('placesParking'),
      placesParking10k: round(per10k(val('placesParking'), c.population), 0),
      pointsCharge: val('pointsCharge'),
      pointsCharge10k: round(per10k(val('pointsCharge'), c.population)),
      arceaux10k: round(per10k(val('arceaux'), c.population), 0),
      accidents: a.accidents,
      accidentsAn10k: round(per10k(a.accidents / ans, c.population), 2),
      tues: a.tues,
      victimes: a.victimes,
      victimesVulnerables: a.victimesVulnerables,
      victimesVelo: a.victimesVelo,
      victimesPieton: a.victimesPieton,
      partVulnerables: a.victimes ? Math.round((a.victimesVulnerables / a.victimes) * 100) : null,
      victimesVeloAn10k: round(per10k(a.victimesVelo / ans, c.population), 2),
      victimesPietonAn10k: round(per10k(a.victimesPieton / ans, c.population), 2),
    }
  })
}

// Valeur métropolitaine (moyenne pondérée par la population) d'un ratio /10k hab
// ou /km² recalculé sur les totaux, pour servir de référence.
export function referenceMetropole(rows) {
  const sum = (k) => rows.reduce((s, r) => s + (r[k] ?? 0), 0)
  const pop = sum('population')
  const km2 = rows.reduce((s, r) => s + (r.surface ?? 0), 0)
  const hasOffre = rows.some((r) => r.arrets != null)
  const vict = sum('victimes')
  return {
    population: pop,
    surface: round(km2, 1),
    densite: Math.round(pop / km2),
    arretsKm2: hasOffre ? round(sum('arrets') / km2) : null,
    kmCyclables10k: hasOffre ? round(per10k(sum('kmCyclables'), pop)) : null,
    placesVcub10k: hasOffre ? round(per10k(sum('placesVcub'), pop)) : null,
    placesParking10k: hasOffre ? round(per10k(sum('placesParking'), pop), 0) : null,
    pointsCharge10k: hasOffre ? round(per10k(sum('pointsCharge'), pop)) : null,
    accidents: sum('accidents'),
    tues: sum('tues'),
    victimesVulnerables: sum('victimesVulnerables'),
    partVulnerables: vict ? Math.round((sum('victimesVulnerables') / vict) * 100) : null,
  }
}

// Ratio par rapport à la métropole (1 = dans la moyenne).
const ecart = (v, ref) => (v == null || ref == null || ref === 0 ? null : v / ref)

// Points de vigilance : règles simples, explicites et documentées dans
// l'interface (pas de boîte noire). seuil : écart à la moyenne métropolitaine.
export function pointsDeVigilance(rows, { seuil = 1.3, nbAnnees = 1, populationMin = 3000 } = {}) {
  const pop = rows.reduce((s, r) => s + r.population, 0)
  const tot = (k) => rows.reduce((s, r) => s + (r[k] ?? 0), 0)
  const ans = Math.max(1, nbAnnees)
  const ref = {
    accidentsAn10k: per10k(tot('accidents') / ans, pop),
    veloAn10k: per10k(tot('victimesVelo') / ans, pop),
    pietonAn10k: per10k(tot('victimesPieton') / ans, pop),
    kmCyclables10k: rows.some((r) => r.kmCyclables != null) ? per10k(tot('kmCyclables'), pop) : null,
    arretsKm2: rows.some((r) => r.arrets != null) ? tot('arrets') / rows.reduce((s, r) => s + r.surface, 0) : null,
    densite: pop / rows.reduce((s, r) => s + r.surface, 0),
  }
  const out = []
  for (const r of rows) {
    if (r.population < populationMin) continue // ratios instables sur les très petites communes
    const velo = ecart(r.victimesVeloAn10k, ref.veloAn10k)
    const cycl = ecart(r.kmCyclables10k, ref.kmCyclables10k)
    if (velo != null && velo >= seuil && (cycl == null || cycl < 1)) {
      out.push({ commune: r.commune, theme: 'velo', priorite: velo >= 2 ? 'haute' : 'moyenne',
        constat: `Victimes à vélo : ${velo.toFixed(1).replace('.', ',')} × la moyenne par habitant${cycl != null ? `, réseau cyclable ${Math.round((1 - cycl) * 100)} % sous la moyenne` : ''}.`,
        piste: 'Sécuriser les itinéraires cyclables (pistes séparées, carrefours, zones 30).' })
    }
    const pieton = ecart(r.victimesPietonAn10k, ref.pietonAn10k)
    if (pieton != null && pieton >= seuil) {
      out.push({ commune: r.commune, theme: 'pieton', priorite: pieton >= 2 ? 'haute' : 'moyenne',
        constat: `Piétons victimes : ${pieton.toFixed(1).replace('.', ',')} × la moyenne par habitant.`,
        piste: 'Apaiser la circulation : traversées sécurisées, réduction des vitesses, élargissement des trottoirs.' })
    }
    const dens = ecart(r.densite, ref.densite)
    const tc = ecart(r.arretsKm2, ref.arretsKm2)
    if (tc != null && dens != null && dens >= 1 && tc < 1 / seuil) {
      out.push({ commune: r.commune, theme: 'tc', priorite: 'moyenne',
        constat: `Densité de population ${Math.round(dens * 100)} % de la moyenne mais ${Math.round(tc * 100)} % des arrêts au km².`,
        piste: 'Renforcer la desserte en transports en commun (arrêts, fréquence, couloirs bus).' })
    }
    const accid = ecart(r.accidentsAn10k, ref.accidentsAn10k)
    if (accid != null && accid >= 1.5) {
      out.push({ commune: r.commune, theme: 'securite', priorite: accid >= 2 ? 'haute' : 'moyenne',
        constat: `Accidents corporels : ${accid.toFixed(1).replace('.', ',')} × la moyenne par habitant.`,
        piste: 'Analyser les axes accidentogènes sur la carte (rubrique Sécurité routière) et cibler les aménagements.' })
    }
  }
  const rank = { haute: 0, moyenne: 1 }
  return out.sort((a, b) => rank[a.priorite] - rank[b.priorite] || a.commune.localeCompare(b.commune, 'fr'))
}

// Victimes par mode et par année (tendance pour orienter les priorités).
export function victimesParModeEtAnnee(accidents, annees) {
  const rows = Object.fromEntries(annees.map((y) => [y, { annee: y, pieton: 0, velo: 0, edp: 0, '2rm': 0, vl: 0, autre: 0 }]))
  for (const a of accidents) {
    const r = rows[a.annee]
    if (!r) continue
    for (const [mode] of a.victimes) {
      const k = mode in r ? mode : 'autre'
      r[k]++
    }
  }
  return annees.map((y) => rows[y])
}

// Seuils de classes par quantiles (carte choroplèthe) : n − 1 bornes.
export function quantileBreaks(values, n = 5) {
  const v = values.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return []
  return Array.from({ length: n - 1 }, (_, i) => v[Math.floor(((i + 1) * v.length) / n)])
}
