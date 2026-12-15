// Function Vercel (Node runtime) — accidents corporels de la circulation
// routière sur Bordeaux Métropole, pré-agrégés côté serveur.
//
//   GET /api/accidents             → { annees: [2020, …] } (millésimes publiés)
//   GET /api/accidents?annee=2024  → { annee, source, generatedAt, accidents: [...] }
//
// Les CSV nationaux (~30 Mo par année) ne transitent jamais par le navigateur :
// la fonction les télécharge depuis data.gouv.fr, garde les ~800 accidents
// annuels des 28 communes et renvoie ~150 Ko (≈ 25 Ko gzip). Le jeu n'évolue
// qu'une fois par an : cache CDN 7 jours + stale-while-revalidate 30 jours,
// donc le téléchargement n'a lieu qu'au premier appel après expiration.
// Aucune clé n'est nécessaire (données publiques, Licence Ouverte).
import {
  DATAGOUV_DATASET_ID, PREMIERE_ANNEE, buildAccidents, pickResources, availableYears,
} from '../src/datasets/accidents/baac.js'

const DATASET_URL = `https://www.data.gouv.fr/api/1/datasets/${DATAGOUV_DATASET_ID}/`
const CACHE_OK = 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000'
const CACHE_LIST = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'


async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'bordeaux-mobility-portal' } })
  if (!r.ok) throw new Error(`HTTP ${r.status} sur ${new URL(url).pathname}`)
  return r.text()
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const raw = url.searchParams.get('annee')
  const maxYear = new Date().getFullYear()
  if (raw != null && !/^\d{4}$/.test(raw)) {
    return res.status(400).json({ error: 'paramètre annee invalide (AAAA attendu)' })
  }
  const annee = raw == null ? null : Number(raw)
  if (annee != null && (annee < PREMIERE_ANNEE || annee > maxYear)) {
    return res.status(400).json({ error: `annee hors période (${PREMIERE_ANNEE}–${maxYear})` })
  }

  try {
    const dataset = JSON.parse(await fetchText(DATASET_URL))
    if (annee == null) {
      res.setHeader('Cache-Control', CACHE_LIST)
      return res.status(200).json({ annees: availableYears(dataset), source: DATASET_URL })
    }
    const urls = pickResources(dataset, annee)
    if (!urls) {
      res.setHeader('Cache-Control', CACHE_LIST)
      return res.status(404).json({ error: `millésime ${annee} pas encore publié` })
    }
    const [caracteristiques, vehicules, usagers] = await Promise.all([
      fetchText(urls.caracteristiques), fetchText(urls.vehicules), fetchText(urls.usagers),
    ])
    const out = buildAccidents({ caracteristiques, vehicules, usagers }, annee)
    res.setHeader('Cache-Control', CACHE_OK)
    return res.status(200).json({ ...out, source: urls.caracteristiques, generatedAt: new Date().toISOString() })
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'data.gouv.fr indisponible', detail: err.message, region: process.env.VERCEL_REGION ?? null })
  }
}
