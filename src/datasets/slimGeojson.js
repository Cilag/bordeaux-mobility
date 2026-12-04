// Allègement d'un GeoJSON DataHub côté serveur (proxy Vercel), avant mise en cache CDN.
// Objectif : rester sous la taille de réponse que le CDN Vercel accepte de mettre en
// cache (aménagements cyclables = 13,5 Mo bruts → jamais en cache → ~8 s par visite).
//
// 1. Coordonnées arrondies à 6 décimales (≈ 0,1 m) au lieu de 7.
// 2. Lignes et contours simplifiés par Douglas-Peucker, tolérance 1e-5° (≈ 1 m) :
//    les sommets quasi alignés sont retirés, la forme et les longueurs ne bougent
//    pas de façon visible (< 0,1 %).
// 3. Champs purement techniques retirés (déjà masqués dans les popups).

const DROP = new Set(['gid', 'geom_o', 'geom_err', 'gml_id', 'objectid', 'fid'])
const round = (v) => Math.round(v * 1e6) / 1e6

function perpDist(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)
  const tc = Math.max(0, Math.min(1, t))
  return Math.hypot(p[0] - (a[0] + tc * dx), p[1] - (a[1] + tc * dy))
}

// Douglas-Peucker itératif (pas de récursion profonde sur les longues lignes).
export function simplifyLine(coords, tol = 1e-5) {
  if (!Array.isArray(coords) || coords.length <= 2) return coords
  const keep = new Uint8Array(coords.length)
  keep[0] = 1
  keep[coords.length - 1] = 1
  const stack = [[0, coords.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()
    let maxD = 0
    let idx = -1
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(coords[i], coords[s], coords[e])
      if (d > maxD) { maxD = d; idx = i }
    }
    if (idx !== -1 && maxD > tol) {
      keep[idx] = 1
      stack.push([s, idx], [idx, e])
    }
  }
  return coords.filter((_, i) => keep[i])
}

const roundPt = (c) => [round(c[0]), round(c[1])]
const line = (cs) => simplifyLine(cs).map(roundPt)
// Un anneau doit garder au moins 4 points (fermé) : sinon on le garde tel quel, arrondi.
const ring = (cs) => { const r = simplifyLine(cs); return (r.length >= 4 ? r : cs).map(roundPt) }

export function slimGeometry(g) {
  if (!g || !g.coordinates) return g
  switch (g.type) {
    case 'Point': return { type: g.type, coordinates: roundPt(g.coordinates) }
    case 'MultiPoint': return { type: g.type, coordinates: g.coordinates.map(roundPt) }
    case 'LineString': return { type: g.type, coordinates: line(g.coordinates) }
    case 'MultiLineString': return { type: g.type, coordinates: g.coordinates.map(line) }
    case 'Polygon': return { type: g.type, coordinates: g.coordinates.map(ring) }
    case 'MultiPolygon': return { type: g.type, coordinates: g.coordinates.map((p) => p.map(ring)) }
    default: return g
  }
}

export function slimGeojson(fc) {
  if (!fc || !Array.isArray(fc.features)) return fc
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f) => {
      const props = {}
      for (const [k, v] of Object.entries(f.properties ?? {})) {
        if (!DROP.has(k) && !k.startsWith('rg_')) props[k] = v
      }
      return { type: 'Feature', geometry: slimGeometry(f.geometry), properties: props }
    }),
  }
}
