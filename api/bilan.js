// Function Vercel (Node runtime) — offre de transport par commune pour la
// rubrique « Bilans & aménagement ».
//
//   GET /api/bilan → {
//     communes: { [nom]: { arrets, kmCyclables, … } },      offre actuelle par commune
//     comptages: { [annee]: { metropole, communes } },       vitesses / trafic par année
//     jeuxManquants, misesAJour: { [jeu]: date }, generatedAt }
//
// Télécharge côté serveur ~9 jeux DataHub (≈ 15 Mo) et ne renvoie que des
// totaux par commune (≈ 5 Ko) : le navigateur n'a plus à charger les jeux
// bruts pour faire un bilan. Inventaires peu changeants → cache CDN 24 h.
// Clé DATAHUB_API_KEY côté serveur uniquement (jamais exposée au client).
import { offreParCommune, comptagesParAnnee, JEUX_OFFRE, JEU_COMPTAGES } from '../src/metrics/offreParCommune.js'
import { makeZoneResolver, detectNameField } from '../src/dashboard/geo.js'
import { COMMUNES } from '../src/datasets/communes/communes.js'

const CACHE_OK = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800'

async function geojson(id, key) {
  const r = await fetch(`https://data.bordeaux-metropole.fr/geojson/features/${id}?key=${key}`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const j = await r.json()
  return { features: j?.features ?? [], mdate: latestMdate(j?.features ?? []) }
}

function latestMdate(features) {
  let max = -Infinity
  for (const f of features) {
    const t = Date.parse(f?.properties?.mdate)
    if (Number.isFinite(t) && t > max) max = t
  }
  return Number.isFinite(max) ? new Date(max).toISOString() : null
}

export default async function handler(req, res) {
  const key = process.env.DATAHUB_API_KEY
  if (!key) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: 'DATAHUB_API_KEY non configurée (environnement Preview ?)' })
  }
  try {
    const contours = await geojson('FV_COMMU_S', key)
    const ids = [...JEUX_OFFRE, JEU_COMPTAGES]
    const settled = await Promise.allSettled(ids.map((id) => geojson(id, key)))
    const jeux = {}
    const misesAJour = {}
    ids.forEach((id, i) => {
      const s = settled[i]
      jeux[id] = s.status === 'fulfilled' ? s.value.features : null
      misesAJour[id] = s.status === 'fulfilled' ? s.value.mdate : null
    })
    const out = offreParCommune(contours.features, jeux)
    const nameField = detectNameField(contours.features)
    const comptages = jeux[JEU_COMPTAGES]
      ? comptagesParAnnee(jeux[JEU_COMPTAGES], {
        nomParInsee: Object.fromEntries(COMMUNES.map((c) => [c.insee, c.nom])),
        resolveNom: nameField ? makeZoneResolver(contours.features, nameField) : () => null,
      })
      : null
    if (!comptages) out.jeuxManquants.push(JEU_COMPTAGES)
    // Bilan partiel si un jeu manque : pas de cache long, on retentera.
    res.setHeader('Cache-Control', out.jeuxManquants.length ? 'public, max-age=0, s-maxage=300' : CACHE_OK)
    return res.status(200).json({ ...out, comptages, misesAJour, generatedAt: new Date().toISOString() })
  } catch (err) {
    const detail = String(err.message ?? 'erreur').replaceAll(key, '[redacted]')
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'DataHub indisponible', detail, region: process.env.VERCEL_REGION ?? null })
  }
}
