import { Routes, Route, Navigate, useParams } from 'react-router-dom'
import HomePage from './home/HomePage'
import CategoryPage from './categories/CategoryPage'
import { LEGACY_DOMAINE_TO_CATEGORY, DEFAULT_CATEGORY } from './categories/categories'
import './App.css'

// Anciennes URL partagées (/dashboard/mobilite, /dashboard/stationnement).
function LegacyDashboardRedirect() {
  const { domaine } = useParams()
  return <Navigate to={`/categorie/${LEGACY_DOMAINE_TO_CATEGORY[domaine] ?? DEFAULT_CATEGORY}`} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/categorie/:id" element={<CategoryPage />} />
      <Route path="/dashboard/:domaine" element={<LegacyDashboardRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
