// Extrait la date d'un jeu de données.
// 1) Lit le champ déclaré dans `dateField` sur la première feature ;
// 2) Si absent / invalide, replie sur `staticDate` du registre (date de
//    modification figée pour les jeux Opendatasoft sans champ date).
export function datasetDate(entry, dataset) {
  if (entry?.dateField) {
    const raw = dataset?.features?.[0]?.properties?.[entry.dateField]
    if (raw) {
      const d = new Date(raw)
      if (!isNaN(d.getTime())) return d
    }
  }
  if (entry?.staticDate) {
    const d = new Date(entry.staticDate)
    if (!isNaN(d.getTime())) return d
  }
  return null
}

export function formatFreshness(date) {
  if (!date || isNaN(date.getTime())) return 'date inconnue'
  return date.toLocaleDateString('fr-FR')
}

// Date la plus ancienne d'une liste (les valeurs nulles/invalides sont ignorées).
export function oldestDate(dates) {
  const valid = dates.filter((d) => d instanceof Date && !isNaN(d.getTime()))
  if (valid.length === 0) return null
  return new Date(Math.min(...valid.map((d) => d.getTime())))
}

// Dernière mise à jour réelle d'un jeu : date la plus récente du champ
// `dateField` sur l'ensemble des objets (la première feature n'est pas
// forcément la plus récente). Repli sur datasetDate.
export function latestDatasetDate(entry, dataset) {
  const feats = dataset?.features ?? []
  let max = -Infinity
  if (entry?.dateField) {
    for (const f of feats) {
      const raw = f?.properties?.[entry.dateField]
      if (!raw) continue
      const t = Date.parse(raw)
      if (Number.isFinite(t) && t > max) max = t
    }
  }
  return Number.isFinite(max) ? new Date(max) : datasetDate(entry, dataset)
}

// Date la plus récente d'une liste (les valeurs nulles/invalides sont ignorées).
export function newestDate(dates) {
  const valid = dates.filter((d) => d instanceof Date && !isNaN(d.getTime()))
  if (valid.length === 0) return null
  return new Date(Math.max(...valid.map((d) => d.getTime())))
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const hhmm = (d) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

// « aujourd'hui à 14:50 », « hier à 08:10 », « 03/02/2025 à 09:00 » ;
// l'heure est omise quand la source ne donne qu'une date (minuit pile).
export function formatMaj(date, now = new Date()) {
  if (!date || isNaN(date.getTime())) return 'date inconnue'
  const withTime = date.getHours() !== 0 || date.getMinutes() !== 0
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  let day = date.toLocaleDateString('fr-FR')
  if (sameDay(date, now)) day = 'aujourd\'hui'
  else if (sameDay(date, yesterday)) day = 'hier'
  return withTime ? `${day} à ${hhmm(date)}` : day
}

// Libellé de la fréquence de rafraîchissement d'un niveau (src/datasets/refresh.js).
export const TIER_LABELS = {
  'temps-reel': 'temps réel, actualisé toutes les 60 s',
  quotidien: 'inventaire, vérifié toutes les 30 min',
  referentiel: 'référentiel, vérifié chaque jour',
}
