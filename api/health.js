// GET /api/health — diagnostic de connectivité Vercel → DataHub.
// N'utilise PAS la clé : un appel sans clé doit répondre 400 « key manquante »,
// ce qui prouve que le DataHub est joignable depuis la région de la function.
export default async function handler(req, res) {
  const started = Date.now()
  const out = {
    region: process.env.VERCEL_REGION ?? 'inconnue',
    keyConfigured: Boolean(process.env.DATAHUB_API_KEY),
  }
  try {
    const r = await fetch('https://data.bordeaux-metropole.fr/geojson/features/CI_EVENMT_P', {
      signal: AbortSignal.timeout(10_000),
    })
    out.datahub = { reachable: true, status: r.status, ms: Date.now() - started }
  } catch (err) {
    out.datahub = {
      reachable: false,
      error: err?.name ?? 'Error',
      cause: err?.cause?.code ?? err?.cause?.message ?? err?.message ?? null,
      ms: Date.now() - started,
    }
  }
  res.setHeader('Cache-Control', 'no-store')
  res.status(out.datahub.reachable && out.keyConfigured ? 200 : 503).json(out)
}
