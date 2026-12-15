// Offre de transport par commune à partir des GeoJSON DataHub (fonction pure,
// utilisée par api/bilan.js). Chaque objet est rattaché à la commune qui
// contient son centroïde ; les lignes sont mesurées en km (haversine).
import { makeZoneResolver, detectNameField, featureLengthKm } from '../dashboard/geo.js'

// Mesures : clé → { jeu, valeur(feature) } (valeur absente = comptage).
export const MESURES_OFFRE = {
  arrets: { jeu: 'SV_ARRET_P' },
  kmCouloirsBus: { jeu: 'SV_COULOIR_L', valeur: featureLengthKm },
  kmCyclables: { jeu: 'FV_TRVEL_L', valeur: featureLengthKm },
  stationsVcub: { jeu: 'CI_VCUB_P' },
  placesVcub: { jeu: 'CI_VCUB_P', valeur: (f) => (Number(f.properties?.nbvelos) || 0) + (Number(f.properties?.nbplaces) || 0) },
  placesParking: { jeu: 'ST_PARK_P', valeur: (f) => Number(f.properties?.total ?? f.properties?.np_total) || 0 },
  pointsCharge: { jeu: 'ST_IRVE_PDC_P' },
  arceaux: { jeu: 'ST_ARCEAU_P' },
  autopartage: { jeu: 'ST_AUTOPARTAGE_P' },
}
export const JEUX_OFFRE = [...new Set(Object.values(MESURES_OFFRE).map((m) => m.jeu))]

// contours : features FV_COMMU_S ; jeux : { [datahubId]: features[] | null }
// Renvoie { communes: { [nom]: { mesure: valeur } }, jeuxManquants: [...] }
export function offreParCommune(contours, jeux) {
  const nameField = detectNameField(contours)
  if (!nameField) throw new Error('contours des communes sans champ nom')
  const resolve = makeZoneResolver(contours, nameField)
  const communes = {}
  const jeuxManquants = JEUX_OFFRE.filter((id) => !Array.isArray(jeux[id]))
  for (const id of JEUX_OFFRE) {
    const feats = jeux[id]
    if (!Array.isArray(feats)) continue
    const mesures = Object.entries(MESURES_OFFRE).filter(([, m]) => m.jeu === id)
    for (const f of feats) {
      const nom = resolve(f)
      if (!nom) continue
      const c = (communes[nom] ??= {})
      for (const [k, m] of mesures) c[k] = (c[k] ?? 0) + (m.valeur ? m.valeur(f) : 1)
    }
  }
  for (const c of Object.values(communes)) {
    for (const k of Object.keys(c)) c[k] = Math.round(c[k] * 100) / 100
  }
  return { communes, jeuxManquants }
}

// ---------- Comptages routiers ponctuels (PC_CAPTE_PONCT_P) ----------
// Campagnes d'une semaine : trafic moyen jour ouvrable (tmjo_tv / tmjo_pl),
// vitesse V85 des véhicules légers (85 % roulent en dessous), année.
// Les sites changent d'une année à l'autre : ce sont des tendances, pas des
// mesures au même endroit (rappelé dans l'interface).
export const JEU_COMPTAGES = 'PC_CAPTE_PONCT_P'

export function mediane(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return null
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

function resumeComptages(rows) {
  const v85 = rows.map((r) => r.v85).filter((x) => x > 0)
  const tv = rows.map((r) => r.tv).filter((x) => x > 0)
  const pl = rows.reduce((s, r) => s + (r.pl > 0 ? r.pl : 0), 0)
  const tvTot = rows.reduce((s, r) => s + (r.tv > 0 && r.pl >= 0 ? r.tv : 0), 0)
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10)
  return {
    comptages: rows.length,
    v85Mediane: r1(mediane(v85)),
    partV85Sup50: v85.length ? Math.round((v85.filter((x) => x > 50).length / v85.length) * 100) : null,
    partV85Sup30: v85.length ? Math.round((v85.filter((x) => x > 30).length / v85.length) * 100) : null,
    tmjoMedian: tv.length ? Math.round(mediane(tv)) : null,
    partPL: tvTot ? r1((pl / tvTot) * 100) : null,
  }
}

// features : PC_CAPTE_PONCT_P ; resolveNom(feature) → nom de commune (repli
// quand le champ insee manque) ; nomParInsee : { insee: nom }.
// Renvoie { [annee]: { metropole: résumé, communes: { [nom]: résumé } } } à partir de premiereAnnee.
export function comptagesParAnnee(features, { premiereAnnee = 2020, nomParInsee = {}, resolveNom = () => null } = {}) {
  const groups = {}
  for (const f of features) {
    const p = f?.properties ?? {}
    const an = Number(p.annee)
    if (!Number.isInteger(an) || an < premiereAnnee || an > 2100) continue
    const nom = nomParInsee[String(p.insee ?? '').trim()] ?? resolveNom(f)
    const row = { v85: Number(p.v85_vl), tv: Number(p.tmjo_tv), pl: Number(p.tmjo_pl) }
    const g = (groups[an] ??= { all: [], communes: {} })
    g.all.push(row)
    if (nom) (g.communes[nom] ??= []).push(row)
  }
  const out = {}
  for (const [an, g] of Object.entries(groups)) {
    out[an] = {
      metropole: resumeComptages(g.all),
      communes: Object.fromEntries(Object.entries(g.communes).map(([nom, rows]) => [nom, resumeComptages(rows)])),
    }
  }
  return out
}
