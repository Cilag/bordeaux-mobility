import { Link } from 'react-router-dom'
import { formatFreshness } from './freshness'

const DOMAINE_LABELS = { mobilite: 'Mobilité', stationnement: 'Stationnement' }

export default function TopBar({ domaine, oldestDate }) {
  return (
    <header className="topbar">
      <span className="topbar-title">
        Observatoire<span className="topbar-title-long"> Mobilité & Stationnement</span>
      </span>
      <nav className="domaine-toggle" aria-label="Domaine du tableau de bord">
        {Object.entries(DOMAINE_LABELS).map(([key, label]) => (
          <Link
            key={key}
            to={`/dashboard/${key}`}
            className={key === domaine ? 'active' : ''}
          >
            {label}
          </Link>
        ))}
      </nav>
      <span className="topbar-freshness">
        <span className="topbar-freshness-label">Données les plus anciennes : </span>
        <span className="topbar-freshness-label-short">MAJ min. </span>
        {formatFreshness(oldestDate)}
      </span>
    </header>
  )
}
