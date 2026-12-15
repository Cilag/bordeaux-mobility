import { useRef } from 'react'
import { useQueries } from '@tanstack/react-query'
import { loadDataset } from '../datasets/loadDataset'
import { refreshFor } from '../datasets/refresh'

// Charge tous les jeux d'un domaine via useQueries.
// Renvoie un objet { [id]: { status, dataset, error, degraded } } — contrat identique
// à l'ancienne version (DashboardPage / LayerLegend ne changent pas).
//   status   ∈ 'chargement' | 'pret' | 'erreur'
//   degraded = true si la query a vu au moins un échec avant de succéder.
//
// NB : TanStack Query remet à zéro `failureCount` et `errorUpdateCount` au succès
// final (cf. query.ts reducer 'success'), donc on ne peut pas se contenter de lire
// ces champs sur le résultat post-succès. On encapsule donc loadDataset dans un
// wrapper qui incrémente un compteur de retries dans une ref locale ; après succès,
// degraded = compteur > 0.
// retriesRef : Map jamais prunée quand `entries` change — acceptable aujourd'hui
// car `entries` est stable par domaine (pas de churn d'IDs en pratique).
// skipIds : jeux désactivés → requête non lancée (enabled: false). S'ils ont
// déjà été chargés, la donnée en cache reste servie.
export function useDatasets(entries, skipIds = []) {
  const retriesRef = useRef(new Map())

  const results = useQueries({
    queries: entries.map((entry) => ({
      queryKey: ['dataset', entry.id],
      // Fraîcheur selon le jeu : 60 s + rafraîchissement auto pour le temps réel
      // (parkings, VCub, capteurs), 30 min pour les inventaires, 24 h pour
      // les référentiels (tracés, voirie). Cf. src/datasets/refresh.js.
      staleTime: refreshFor(entry.source?.datahubId).staleMs,
      refetchInterval: refreshFor(entry.source?.datahubId).refetchMs,
      enabled: !skipIds.includes(entry.id),
      // Pas d'AbortSignal transmis : en dev, le double montage StrictMode annulait
      // toute la première vague de requêtes (net::ERR_ABORTED en rouge dans l'onglet
      // Réseau) et les plus lourdes étaient téléchargées deux fois.
      queryFn: async () => {
        try {
          return await loadDataset(entry)
        } catch (err) {
          // Une annulation (changement de page, double montage StrictMode en dev)
          // n'est pas une panne de la source : on ne la compte pas.
          if (err?.name === 'AbortError') throw err
          const prev = retriesRef.current.get(entry.id) ?? 0
          retriesRef.current.set(entry.id, prev + 1)
          throw err
        }
      },
    })),
  })

  // Lecture intentionnelle de la ref pendant le render : queryFn a déjà
  // incrémenté le compteur de façon synchrone (en cas d'échec) avant que
  // useQueries ne renvoie l'état "success" courant. La valeur est donc
  // stable au moment du render.
  /* eslint-disable react-hooks/refs */
  return Object.fromEntries(entries.map((entry, i) => {
    const r = results[i]
    if (r.isPending && r.fetchStatus === 'idle') {
      return [entry.id, { status: 'inactif', dataset: null, error: null, degraded: false }]
    }
    if (r.isPending) {
      return [entry.id, { status: 'chargement', dataset: null, error: null, degraded: false }]
    }
    if (r.isError) {
      return [entry.id, { status: 'erreur', dataset: null, error: r.error?.message ?? 'unknown', degraded: false }]
    }
    const retries = retriesRef.current.get(entry.id) ?? 0
    // fetchedAt : heure du dernier téléchargement réussi (affichée « actualisé à »).
    return [entry.id, { status: 'pret', dataset: r.data, error: null, degraded: retries > 0, fetchedAt: r.dataUpdatedAt || null }]
  }))
  /* eslint-enable react-hooks/refs */
}
