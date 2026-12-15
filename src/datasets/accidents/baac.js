// Fichiers BAAC (accidents corporels de la circulation routière, ONISR /
// ministère de l'Intérieur) publiés sur data.gouv.fr :
// https://www.data.gouv.fr/fr/datasets/53698f4ca3a729239d2036df/
//
// Un millésime = 4 CSV liés par Num_Acc : caractéristiques, lieux, véhicules,
// usagers. On n'utilise que caractéristiques (date, lieu, luminosité),
// véhicules (catégorie) et usagers (gravité), filtrés sur les 28 communes de
// Bordeaux Métropole puis normalisés en une ligne compacte par accident.
// Ce module est pur (aucun accès réseau) : il sert à la fonction Vercel
// api/accidents.js, au script scripts/build-accidents.mjs et aux tests.
//
// Particularités de format rencontrées (2020 → 2025) :
// - séparateur « ; », champs entre guillemets, en-tête Accident_Id en 2022
//   au lieu de Num_Acc ;
// - lat/long avec virgule décimale et parfois une espace (« -0,59665900 ») ;
// - codes -1 / vides pour « non renseigné ».

export const DATAGOUV_DATASET_ID = '53698f4ca3a729239d2036df'
// Première année conservée (demande utilisateur : 2020 → 2026). La
// nomenclature BAAC est stable depuis 2019, ce qui rend les années comparables.
export const PREMIERE_ANNEE = 2020

// Codes INSEE des 28 communes de Bordeaux Métropole.
export const COMMUNES_BM = {
  33003: 'Ambarès-et-Lagrave', 33004: 'Ambès', 33013: 'Artigues-près-Bordeaux',
  33032: 'Bassens', 33039: 'Bègles', 33056: 'Blanquefort', 33063: 'Bordeaux',
  33065: 'Bouliac', 33069: 'Le Bouscat', 33075: 'Bruges', 33096: 'Carbon-Blanc',
  33119: 'Cenon', 33162: 'Eysines', 33167: 'Floirac', 33192: 'Gradignan',
  33200: 'Le Haillan', 33249: 'Lormont', 33273: 'Martignas-sur-Jalle',
  33281: 'Mérignac', 33312: 'Parempuyre', 33318: 'Pessac',
  33376: 'Saint-Aubin-de-Médoc', 33434: 'Saint-Louis-de-Montferrand',
  33449: 'Saint-Médard-en-Jalles', 33487: 'Saint-Vincent-de-Paul',
  33519: 'Le Taillan-Médoc', 33522: 'Talence', 33550: "Villenave-d'Ornon",
}

// Catégorie de véhicule (catv) → mode de déplacement agrégé.
const CATV_MODE = {
  1: 'velo', 80: 'velo',
  50: 'edp', 60: 'edp',
  2: '2rm', 30: '2rm', 31: '2rm', 32: '2rm', 33: '2rm', 34: '2rm', 35: '2rm', 36: '2rm', 41: '2rm', 42: '2rm', 43: '2rm',
  7: 'vl', 10: 'vl',
  13: 'pl', 14: 'pl', 15: 'pl', 16: 'pl', 17: 'pl', 20: 'pl', 21: 'pl',
  37: 'tc', 38: 'tc', 39: 'tc', 40: 'tc',
}
export function modeFromCatv(catv) {
  return CATV_MODE[Number(catv)] ?? 'autre'
}

// Gravité usager (grav) : 1 indemne, 2 tué, 3 blessé hospitalisé, 4 blessé léger.
const GRAV = { 2: 'tue', 3: 'hospitalise', 4: 'leger' }

// Luminosité : 1 plein jour, 2 crépuscule/aube, 3–5 nuit.
function lumLabel(lum) {
  const n = Number(lum)
  if (n === 1) return 'jour'
  if (n === 2) return 'aube'
  if (n >= 3 && n <= 5) return 'nuit'
  return 'inconnu'
}

// Découpe une ligne CSV (séparateur sep, guillemets doubles, "" échappé).
export function splitCsvLine(line, sep = ';') {
  const out = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++ } else quoted = false
      } else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out.map((v) => v.trim())
}

// Itère les lignes d'un CSV BAAC sous forme d'objets { colonne: valeur }.
// filter(row) optionnel, appelé avant la construction de l'objet complet
// via un accès rapide à Num_Acc (évite d'allouer 50 000 objets inutiles).
export function* parseBaacCsv(text, keepAcc = null) {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let start = 0
  let header = null
  let accIdx = 0
  let sep = ';'
  while (start < clean.length) {
    let end = clean.indexOf('\n', start)
    if (end === -1) end = clean.length
    const line = clean.slice(start, end).replace(/\r$/, '')
    start = end + 1
    if (!line) continue
    if (!header) {
      sep = line.includes(';') ? ';' : ','
      header = splitCsvLine(line, sep).map((h) => (h === 'Accident_Id' ? 'Num_Acc' : h))
      accIdx = header.indexOf('Num_Acc')
      continue
    }
    if (keepAcc) {
      // Num_Acc est la première colonne : test sans découper toute la ligne.
      const m = line.match(/^"?(\d+)"?/)
      if (accIdx === 0 && m && !keepAcc.has(m[1])) continue
    }
    const vals = splitCsvLine(line, sep)
    const row = {}
    header.forEach((h, i) => { row[h] = vals[i] ?? '' })
    if (keepAcc && !keepAcc.has(row.Num_Acc)) continue
    yield row
  }
}

export function parseCoord(v) {
  if (v == null) return null
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n !== 0 ? n : null
}

// Code commune sur 5 caractères (les fichiers 2020+ donnent déjà le code INSEE).
function inseeOf(row) {
  const com = String(row.com ?? '').trim()
  if (/^\d{5}$/.test(com)) return com
  const dep = String(row.dep ?? '').replace(/0$/, '').padStart(2, '0')
  return `${dep}${com.padStart(3, '0')}`
}

const round5 = (v) => (v == null ? null : Math.round(v * 1e5) / 1e5)

// Construit les accidents normalisés de Bordeaux Métropole pour une année.
// Entrées : textes CSV bruts. Sortie : { annee, accidents: [...] } triés par date.
// Ligne accident :
//   id, date (AAAA-MM-JJ), heure (0–23), commune (nom), insee, lat, lng,
//   lum, agg (true = en agglomération), gravite ('mortel'|'grave'|'leger'),
//   tues, hospitalises, legers, modes (véhicules + 'pieton' s'il y en a un),
//   victimes: [[mode, 'tue'|'hospitalise'|'leger'], ...]
export function buildAccidents({ caracteristiques, vehicules, usagers }, annee = null) {
  const byAcc = new Map()
  for (const r of parseBaacCsv(caracteristiques)) {
    const insee = inseeOf(r)
    if (!COMMUNES_BM[insee]) continue
    const [hh] = String(r.hrmn ?? '').split(':')
    const an = Number(r.an) || annee
    const mois = String(r.mois).padStart(2, '0')
    const jour = String(r.jour).padStart(2, '0')
    byAcc.set(r.Num_Acc, {
      id: r.Num_Acc,
      date: `${an}-${mois}-${jour}`,
      heure: Number.isFinite(Number(hh)) ? Number(hh) : null,
      commune: COMMUNES_BM[insee],
      insee,
      lat: round5(parseCoord(r.lat)),
      lng: round5(parseCoord(r.long)),
      lum: lumLabel(r.lum),
      agg: String(r.agg) === '2',
      gravite: 'leger',
      tues: 0,
      hospitalises: 0,
      legers: 0,
      modes: [],
      victimes: [],
    })
  }
  const keep = new Set(byAcc.keys())

  const vehMode = new Map() // `${Num_Acc}|${id_vehicule ou num_veh}` → mode
  for (const v of parseBaacCsv(vehicules, keep)) {
    const mode = modeFromCatv(v.catv)
    vehMode.set(`${v.Num_Acc}|${v.id_vehicule || v.num_veh}`, mode)
    const acc = byAcc.get(v.Num_Acc)
    if (!acc.modes.includes(mode)) acc.modes.push(mode)
  }

  for (const u of parseBaacCsv(usagers, keep)) {
    const g = GRAV[Number(u.grav)]
    const acc = byAcc.get(u.Num_Acc)
    const pieton = Number(u.catu) === 3
    if (pieton && !acc.modes.includes('pieton')) acc.modes.push('pieton')
    if (!g) continue
    const mode = pieton ? 'pieton' : (vehMode.get(`${u.Num_Acc}|${u.id_vehicule || u.num_veh}`) ?? 'autre')
    acc.victimes.push([mode, g])
    if (g === 'tue') acc.tues++
    else if (g === 'hospitalise') acc.hospitalises++
    else acc.legers++
  }

  const accidents = [...byAcc.values()].map((a) => ({
    ...a,
    gravite: a.tues > 0 ? 'mortel' : a.hospitalises > 0 ? 'grave' : 'leger',
  }))
  accidents.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id)))
  const an = annee ?? (accidents[0] ? Number(accidents[0].date.slice(0, 4)) : null)
  return { annee: an, accidents }
}

// Repère, dans la fiche data.gouv.fr du jeu (API /api/1/datasets/<id>/),
// les URL des 3 fichiers utiles pour une année donnée.
// Les titres varient selon les millésimes (« Caract_2025.csv »,
// « carcteristiques-2022.csv », « vehicules-immatricules-baac-2023.csv »…).
export function pickResources(dataset, annee) {
  const res = (dataset?.resources ?? []).filter((r) => String(r.title ?? '').includes(String(annee)))
  const find = (re) => res.find((r) => re.test(String(r.title).toLowerCase()) && !/immatricul/.test(String(r.title).toLowerCase()))?.url ?? null
  const out = {
    caracteristiques: find(/^car[a-z]*[-_]/),
    vehicules: find(/^vehicules[-_]/),
    usagers: find(/^usagers[-_]/),
  }
  return out.caracteristiques && out.vehicules && out.usagers ? out : null
}

// Années pour lesquelles les 3 fichiers sont publiés, à partir de PREMIERE_ANNEE.
export function availableYears(dataset, now = new Date()) {
  const years = []
  for (let y = PREMIERE_ANNEE; y <= now.getFullYear(); y++) {
    if (pickResources(dataset, y)) years.push(y)
  }
  return years
}

// Date de dernière mise à jour (ISO) des 3 fichiers d'une année sur
// data.gouv.fr (champ last_modified des ressources), ou null.
export function yearUpdatedAt(dataset, annee) {
  const urls = pickResources(dataset, annee)
  if (!urls) return null
  const wanted = new Set(Object.values(urls))
  const dates = (dataset?.resources ?? [])
    .filter((r) => wanted.has(r.url))
    .map((r) => Date.parse(r.last_modified))
    .filter(Number.isFinite)
  return dates.length ? new Date(Math.max(...dates)).toISOString() : null
}
