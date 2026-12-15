import { deferredIds } from '../datasets/registry'
import { entriesForCategory } from '../categories/categories'

// scope : identifiant de domaine historique ('mobilite' | 'stationnement') ou
// rubrique de navigation (src/categories/categories.js).
function deferredFor(scope) {
  if (typeof scope === 'string') return deferredIds(scope)
  return entriesForCategory(scope).filter((e) => e.differe).map((e) => e.id)
}

export function initialState(scope) {
  return {
    domaine: scope,
    // disabledIds : id des jeux désactivés. Par défaut : les référentiels lourds
    // marqués `differe` dans le registre (téléchargés seulement s'ils sont cochés).
    filters: { categories: [], disabledIds: deferredFor(scope), modes: [], zone: null, annee: null, from: null, to: null },
  }
}

function toggle(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export function dashboardReducer(state, action) {
  switch (action.type) {
    case 'SET_DOMAINE':
      return initialState(action.domaine)
    case 'TOGGLE_CATEGORY':
      return { ...state, filters: { ...state.filters, categories: toggle(state.filters.categories, action.value) } }
    case 'TOGGLE_MODE':
      return { ...state, filters: { ...state.filters, modes: toggle(state.filters.modes, action.value) } }
    case 'SET_ZONE':
      return { ...state, filters: { ...state.filters, zone: action.value } }
    case 'SET_ANNEE':
      return { ...state, filters: { ...state.filters, annee: action.value } }
    case 'SET_CATEGORIES':
      // Remplace la liste complète des catégories sélectionnées.
      return { ...state, filters: { ...state.filters, categories: action.value } }
    case 'TOGGLE_DATASET':
      return { ...state, filters: { ...state.filters, disabledIds: toggle(state.filters.disabledIds, action.value) } }
    case 'SET_DISABLED_DATASETS':
      return { ...state, filters: { ...state.filters, disabledIds: action.value } }
    case 'SET_DATE_RANGE':
      return { ...state, filters: { ...state.filters, from: action.from, to: action.to, annee: null } }
    case 'RESET_FILTERS':
      return initialState(state.domaine)
    default:
      return state
  }
}
