import { Link, NavLink } from 'react-router-dom'
import { CATEGORIES } from '../categories/categories'
import { formatFreshness } from '../dashboard/freshness'
import './layout.css'

// En-tête commun : marque (retour à l'accueil) + onglets des rubriques.
// Sur mobile, les onglets défilent horizontalement sous la marque.
export default function AppHeader({ active = null, oldestDate = undefined }) {
  return (
    <header className="app-header">
      <div className="app-header-top">
        <Link to="/" className="app-brand" aria-label="Accueil — Mobilité Bordeaux Métropole">
          <span className="app-brand-mark" aria-hidden="true">◎</span>
          <span className="app-brand-text">Mobilité <strong>Bordeaux Métropole</strong></span>
        </Link>
        {oldestDate !== undefined && (
          <span className="app-header-freshness">Données les plus anciennes : {formatFreshness(oldestDate)}</span>
        )}
      </div>
      <nav className="category-tabs" aria-label="Rubriques">
        {CATEGORIES.map((c) => (
          <NavLink
            key={c.id}
            to={`/categorie/${c.id}`}
            className={({ isActive }) => `category-tab${isActive || active === c.id ? ' active' : ''}`}
            style={{ '--cat-color': c.color }}
          >
            <span aria-hidden="true">{c.icon}</span> {c.label}
          </NavLink>
        ))}
      </nav>
    </header>
  )
}
