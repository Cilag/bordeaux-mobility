import { useQuery, useQueries } from '@tanstack/react-query'
import { loadAccidentsYear, loadAccidentsYears } from '../datasets/accidents/loadAccidents'

// Données annuelles : publiées une fois par an → aucune revalidation en cours
// de session (le CDN garde chaque année 7 jours côté serveur).
const DAY = 24 * 60 * 60 * 1000

// Charge la liste des millésimes puis chaque année en parallèle (une requête
// par année : une année en échec n'empêche pas d'afficher les autres).
export function useAccidents() {
  const yearsQ = useQuery({ queryKey: ['accidents', 'annees'], queryFn: () => loadAccidentsYears(), staleTime: DAY, gcTime: DAY })
  const annees = yearsQ.data ?? []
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
    return [annee, { status, data: r.data ?? null, error: r.error?.message ?? null }]
  }))
  const accidents = results.flatMap((r) => r.data?.accidents ?? [])
  const loading = yearsQ.isPending || results.some((r) => r.isPending)
  const errors = annees.filter((a) => parAnnee[a].status === 'erreur')
  const degraded = results.some((r) => r.data?.degraded)
  // Date de génération la plus récente (fraîcheur affichée sur les graphiques).
  const generatedAt = results.map((r) => r.data?.generatedAt).filter(Boolean).sort().pop() ?? null
  return { annees, parAnnee, accidents, loading, errors, degraded, generatedAt }
}
