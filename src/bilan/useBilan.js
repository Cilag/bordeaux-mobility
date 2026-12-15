import { useQuery } from '@tanstack/react-query'

// Offre de transport par commune, pré-agrégée côté serveur (api/bilan.js).
export function useOffre() {
  return useQuery({
    queryKey: ['bilan', 'offre'],
    queryFn: async () => {
      const r = await fetch('/api/bilan')
      if (!r.ok) {
        let detail = ''
        try { detail = (await r.json())?.error ?? '' } catch { /* corps non JSON */ }
        throw new Error(`HTTP ${r.status}${detail ? ` — ${detail}` : ''}`)
      }
      const j = await r.json()
      if (!j || typeof j.communes !== 'object') throw new Error('réponse bilan invalide')
      return j
    },
    staleTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}
