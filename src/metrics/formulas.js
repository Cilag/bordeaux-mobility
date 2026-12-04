// Formules de croisement des données — fonctions pures, testées,
// documentées dans docs/audit/2026-12-audit-visualisation-performance.md.
// Convention : un résultat non calculable renvoie null (jamais NaN / Infinity).

const num = (v) => {
  if (v == null || v === '') return null // Number(null) === 0 : piège classique
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// Taux d'occupation d'un parking (%) : τ = (C − L) / C × 100
// C = capacité totale, L = places libres. L est borné à [0, C].
export function tauxOccupation(capacite, libres) {
  const c = num(capacite)
  const l = num(libres)
  if (c == null || l == null || c <= 0) return null
  const lb = Math.min(Math.max(l, 0), c)
  return ((c - lb) / c) * 100
}

// Taux d'occupation agrégé (pondéré par la capacité) :
// τ̄ = Σ(Cᵢ − Lᵢ) / ΣCᵢ × 100. N'est PAS la moyenne des τᵢ (qui sur-pondère
// les petits parkings).
export function tauxOccupationPondere(parkings) {
  let occ = 0
  let cap = 0
  for (const { capacite, libres } of parkings) {
    const c = num(capacite)
    const l = num(libres)
    if (c == null || l == null || c <= 0) continue
    cap += c
    occ += c - Math.min(Math.max(l, 0), c)
  }
  return cap > 0 ? (occ / cap) * 100 : null
}

// Niveau de tension d'un taux d'occupation, pour la couleur des graphiques.
export function niveauTension(taux) {
  if (taux == null) return 'inconnu'
  if (taux >= 90) return 'sature'
  if (taux >= 70) return 'tendu'
  return 'fluide'
}

// Disponibilité VCub d'une station : D = V / (V + P) × 100
// V = vélos disponibles, P = places (docks) libres. V + P = docks en service.
export function disponibiliteVcub(velos, placesLibres) {
  const v = num(velos)
  const p = num(placesLibres)
  if (v == null || p == null || v < 0 || p < 0 || v + p === 0) return null
  return (v / (v + p)) * 100
}

// Indice de déséquilibre VCub d'un ensemble de stations :
// part des stations vides (V = 0) ou pleines (P = 0). 0 % = réseau équilibré.
export function desequilibreVcub(stations) {
  let n = 0
  let critiques = 0
  for (const { velos, placesLibres } of stations) {
    const v = num(velos)
    const p = num(placesLibres)
    if (v == null || p == null || v + p === 0) continue
    n++
    if (v === 0 || p === 0) critiques++
  }
  return n > 0 ? (critiques / n) * 100 : null
}

// Densité : valeur par km² (ou par km de voirie, selon le dénominateur).
export function densite(valeur, surfaceKm2) {
  const v = num(valeur)
  const s = num(surfaceKm2)
  if (v == null || s == null || s <= 0) return null
  return v / s
}

// Ratio offre / demande, ex. places de parking par point de comptage.
export function ratio(offre, demande) {
  const o = num(offre)
  const d = num(demande)
  if (o == null || d == null || d === 0) return null
  return o / d
}

// Variation relative entre deux mesures (%) : Δ = (x₁ − x₀) / x₀ × 100
export function variation(avant, apres) {
  const a = num(avant)
  const b = num(apres)
  if (a == null || b == null || a === 0) return null
  return ((b - a) / a) * 100
}

// Coefficient de corrélation de Pearson entre deux séries appariées :
// r = Σ(xᵢ − x̄)(yᵢ − ȳ) / √(Σ(xᵢ − x̄)² · Σ(yᵢ − ȳ)²)
// Ex. km d'aménagements cyclables vs passages vélo, par commune.
// Renvoie null sous 3 paires valides ou si une série est constante.
export function pearson(xs, ys) {
  const pairs = []
  const n0 = Math.min(xs.length, ys.length)
  for (let i = 0; i < n0; i++) {
    const x = num(xs[i])
    const y = num(ys[i])
    if (x != null && y != null) pairs.push([x, y])
  }
  const n = pairs.length
  if (n < 3) return null
  let mx = 0
  let my = 0
  for (const [x, y] of pairs) { mx += x; my += y }
  mx /= n
  my /= n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my)
    sxx += (x - mx) ** 2
    syy += (y - my) ** 2
  }
  if (sxx === 0 || syy === 0) return null
  return sxy / Math.sqrt(sxx * syy)
}

// Score normalisé min-max sur [0, 100], pour comparer des indicateurs
// d'unités différentes sur un même graphique (radar, heatmap).
export function normaliser(valeurs) {
  const vs = valeurs.map(num)
  const ok = vs.filter((v) => v != null)
  if (!ok.length) return vs.map(() => null)
  const min = Math.min(...ok)
  const max = Math.max(...ok)
  return vs.map((v) => (v == null ? null : max === min ? 100 : ((v - min) / (max - min)) * 100))
}

// Régression linéaire par moindres carrés : y = a·x + b
// a = Σ(xᵢ − x̄)(yᵢ − ȳ) / Σ(xᵢ − x̄)²,  b = ȳ − a·x̄,  R² = r²
// Renvoie null sous 2 paires valides ou si x est constant.
export function regressionLineaire(xs, ys) {
  const pairs = []
  const n0 = Math.min(xs.length, ys.length)
  for (let i = 0; i < n0; i++) {
    const x = num(xs[i])
    const y = num(ys[i])
    if (x != null && y != null) pairs.push([x, y])
  }
  const n = pairs.length
  if (n < 2) return null
  const mx = pairs.reduce((s, [x]) => s + x, 0) / n
  const my = pairs.reduce((s, [, y]) => s + y, 0) / n
  let sxy = 0
  let sxx = 0
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my)
    sxx += (x - mx) ** 2
  }
  if (sxx === 0) return null
  const a = sxy / sxx
  const r = pearson(pairs.map((p) => p[0]), pairs.map((p) => p[1]))
  return { a, b: my - a * mx, r2: r == null ? null : r * r, n }
}

// Histogramme : nombre de valeurs dans chaque intervalle [bornes[i], bornes[i+1][
// (le dernier intervalle inclut sa borne haute).
export function histogramme(valeurs, bornes, format = (lo, hi) => `${lo}–${hi}`) {
  const bins = bornes.slice(0, -1).map((lo, i) => ({ bin: format(lo, bornes[i + 1]), lo, hi: bornes[i + 1], count: 0 }))
  for (const v0 of valeurs) {
    const v = num(v0)
    if (v == null) continue
    const last = bins.length - 1
    const i = bins.findIndex((b, k) => v >= b.lo && (v < b.hi || (k === last && v <= b.hi)))
    if (i >= 0) bins[i].count++
  }
  return bins
}
