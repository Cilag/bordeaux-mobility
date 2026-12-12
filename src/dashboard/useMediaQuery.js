import { useSyncExternalStore } from 'react'

// Points de rupture partagés avec dashboard.css (garder les deux synchronisés).
export const BREAKPOINTS = {
  phone: '(max-width: 599.98px)',
  compact: '(max-width: 1023.98px)', // téléphone + tablette : filtres en tiroir
}

function getMql(query) {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : null
}

// Abonnement à une media query CSS, compatible SSR/tests (jsdom sans matchMedia → false).
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = getMql(query)
      if (!mql) return () => {}
      mql.addEventListener?.('change', onChange)
      return () => mql.removeEventListener?.('change', onChange)
    },
    () => getMql(query)?.matches ?? false,
    () => false,
  )
}

// Largeur de l'axe des libellés (barres horizontales) : réduite sur téléphone
// pour laisser de la place aux barres ; Recharts passe à la ligne si besoin.
export function useCategoryAxisWidth(base) {
  const phone = useMediaQuery(BREAKPOINTS.phone)
  return phone ? Math.min(base, 92) : base
}

// Marges du graphique : plus serrées sur téléphone.
export function useChartMargin() {
  const phone = useMediaQuery(BREAKPOINTS.phone)
  return phone
    ? { top: 4, right: 12, left: 0, bottom: 4 }
    : { top: 4, right: 32, left: 16, bottom: 4 }
}
