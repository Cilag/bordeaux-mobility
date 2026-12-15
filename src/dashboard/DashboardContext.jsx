/* eslint-disable react-refresh/only-export-components -- provider + hook colocated by design */
import { createContext, useContext, useReducer } from 'react'
import { dashboardReducer, initialState } from './dashboardReducer'

const DashboardContext = createContext(null)

// scope : domaine historique ou rubrique (cf. dashboardReducer.initialState).
export function DashboardProvider({ domaine, scope = domaine, children }) {
  const [state, dispatch] = useReducer(dashboardReducer, scope, initialState)
  return (
    <DashboardContext.Provider value={{ state, dispatch }}>
      {children}
    </DashboardContext.Provider>
  )
}

export function useDashboard() {
  const ctx = useContext(DashboardContext)
  if (!ctx) throw new Error('useDashboard doit être utilisé dans un DashboardProvider')
  return ctx
}
