import { lazy, Suspense } from 'react'
import { useParams, Navigate } from 'react-router-dom'
import { categoryById, DEFAULT_CATEGORY } from './categories'

// Chaque type de page est un chunk séparé : ouvrir « Stationnement » ne
// télécharge pas le code de la page Accidents, et inversement.
const DashboardPage = lazy(() => import('../dashboard/DashboardPage'))
const AccidentsPage = lazy(() => import('../accidents/AccidentsPage'))
const BilanPage = lazy(() => import('../bilan/BilanPage'))

export default function CategoryPage() {
  const { id } = useParams()
  const category = categoryById(id)
  if (!category) return <Navigate to={`/categorie/${DEFAULT_CATEGORY}`} replace />
  return (
    <Suspense fallback={<p className="state-msg page-loading">Chargement de la rubrique…</p>}>
      {category.type === 'accidents' && <AccidentsPage category={category} />}
      {category.type === 'bilan' && <BilanPage category={category} />}
      {!category.type && <DashboardPage category={category} />}
    </Suspense>
  )
}
