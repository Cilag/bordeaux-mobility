import { useQuery, useQueries } from '@tanstack/react-query'
import { loadAccidentsYear, loadAccidentsYears } from '../datasets/accidents/loadAccidents'

// Données annuelles : publiées une fois par an → aucune revalidation en cours
// de session (le CDN garde chaque année 7 jours côté serveur).
const DAY = 24 * 60 * 60 * 1000

// Charge la liste des millésimes puis chaque année en parallèle (une requête
// par année : une année en échec n'empêche pas d'afficher les autres).
export function useAccidents() {
  const yearsQ = useQuery({ queryKey: ['accidents', 'annees'], queryFn: () => loadAccidentsYears(), staleTime: DAY, gcTime: DAY })
  const annees = yearsQ.data?.annees ?? []
  const results = useQueries({
    queries: annees.map((annee) => ({
      queryKey: ['accidents', annee],
      queryFn: () => loadAccidentsYear(annee),
      staleTime: DAY,
      gcTime: DAY,
      refetchOnWindowFocus: false,
    })),
  })
  const parAnnee = Object.fromEntries(annees.map((annee, i) => {
    const r = results[i]
    const status = r.isPending ? 'chargement' : r.isError ? 'erreur' : 'pret'
    return [annee, { status, data: r.data ?? null, error: r.error?.message ?? null, miseAJour: r.data?.miseAJour ?? yearsQ.data?.misesAJour?.[annee] ?? null }]
  }))
  const accidents = results.flatMap((r) => r.data?.accidents ?? [])
  const loading = yearsQ.isPending || results.some((r) => r.isPending)
  const errors = annees.filter((a) => parAnnee[a].status === 'erreur')
  const degraded = results.some((r) => r.data?.degraded)
  // Dernière mise à jour des fichiers sur data.gouv.fr (pas l'heure de calcul) :
  // date du jeu, sinon la plus récente des années chargées.
  const parAnneeMaj = results.map((r) => r.data?.miseAJour).filter(Boolean).sort()
  const miseAJour = yearsQ.data?.derniereMiseAJour ?? parAnneeMaj.pop() ?? null
  const fetchedAt = Math.max(0, ...results.map((r) => r.dataUpdatedAt || 0)) || null
  return { annees, parAnnee, accidents, loading, errors, degraded, miseAJour, fetchedAt }
}
