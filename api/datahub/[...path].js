// Function Vercel (Node runtime).
// Forward des requêtes /api/datahub/* vers data.bordeaux-metropole.fr
// en ajoutant la clé DATAHUB_API_KEY (env Vercel) côté serveur.
//
// - Cache CDN selon le jeu (src/datasets/refresh.js) : 60 s pour le temps réel,
//   1 h pour les inventaires, 24 h pour les référentiels (tracés, voirie).
// - Réponse streamée : une réponse bufferisée est plafonnée à 4,5 Mo par
//   Vercel, or certains jeux la dépassent (lignes-tbm-tracees ≈ 25 Mo).
// - GeoJSON allégé avant envoi (coordonnées, lignes simplifiées, champs
//   techniques) : le CDN ne met pas en cache les réponses trop lourdes.
import { Readable } from 'node:stream'
import { refreshFor } from '../../src/datasets/refresh.js'
import { slimGeojson } from '../../src/datasets/slimGeojson.js'

// Seuls les chemins GeoJSON du DataHub sont relayés (pas d'open proxy).
const ALLOWED_PATH = /^\/geojson\/features\/[A-Z0-9_]+(\?.*)?$/

export function cacheControlFor(subPath) {
  const id = subPath.match(/^\/geojson\/features\/([A-Z0-9_]+)/)?.[1]
  const { sMaxAge, swr } = refreshFor(id)
  return `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`
}

export default async function handler(req, res) {
  const key = process.env.DATAHUB_API_KEY
  if (!key) {
    return res.status(500).json({ error: 'DATAHUB_API_KEY not configured' })
  }

  // req.url ressemble à "/api/datahub/geojson/features/SV_ARRET_P"
  // on enlève le préfixe pour reconstruire l'URL upstream.
  const subPath = req.url.replace(/^\/api\/datahub/, '')
  if (!ALLOWED_PATH.test(subPath)) {
    return res.status(400).json({ error: 'chemin non autorisé' })
  }
  const separator = subPath.includes('?') ? '&' : '?'
  const upstream = `https://data.bordeaux-metropole.fr${subPath}${separator}key=${key}`

  try {
    const response = await fetch(upstream)
    res.status(response.status)
    res.setHeader('Content-Type', response.headers.get('content-type') ?? 'application/json')
    // Pas de cache CDN sur une erreur upstream : on retentera à la prochaine requête.
    res.setHeader('Cache-Control', response.ok ? cacheControlFor(subPath) : 'no-store')
    if (!response.body) return res.end()
    if (!response.ok) return Readable.fromWeb(response.body).pipe(res)
    // GeoJSON allégé (cf. src/datasets/slimGeojson.js) puis envoyé par morceaux
    // de 1 Mo : la réponse reste streamée (pas de plafond 4,5 Mo) et devient
    // assez petite pour être mise en cache par le CDN.
    let body = await response.text()
    try {
      body = JSON.stringify(slimGeojson(JSON.parse(body)))
    } catch {
      // JSON inattendu : on relaie tel quel plutôt que d'échouer.
    }
    const CHUNK = 1 << 20
    for (let i = 0; i < body.length; i += CHUNK) res.write(body.slice(i, i + CHUNK))
    res.end()
  } catch (err) {
    // Scrub la clé du message d'erreur au cas où fetch l'a incluse (DNS, abort, etc.).
    // err.cause porte la vraie raison réseau (ECONNRESET, ETIMEDOUT, UND_ERR_…).
    const scrub = (v) => (typeof v === 'string' ? v.replaceAll(key, '[redacted]') : v)
    const detail = scrub(err.message) ?? 'unknown error'
    const cause = scrub(err.cause?.code ?? err.cause?.message ?? null)
    res.status(502).json({ error: 'upstream fetch failed', detail, cause, region: process.env.VERCEL_REGION ?? null })
  }
}
