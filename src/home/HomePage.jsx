import { Link } from 'react-router-dom'
import AppHeader from '../layout/AppHeader'
import { CATEGORIES, entriesForCategory } from '../categories/categories'
import { tierOf } from '../datasets/refresh'
import './home.css'

// Rythme de mise à jour d'une rubrique, sans rien télécharger : déduit des
// niveaux de fraîcheur de ses jeux (src/datasets/refresh.js).
function cadence(category) {
  if (category.type === 'accidents') return { label: 'Mise à jour annuelle', live: false }
  if (category.type === 'bilan') return { label: 'Inventaires du jour + accidents annuels', live: false }
  const tiers = entriesForCategory(category).map((e) => tierOf(e.source?.datahubId))
  if (tiers.includes('temps-reel')) return { label: 'Temps réel, actualisé toutes les 60 s', live: true }
  return { label: 'Inventaires mis à jour chaque jour', live: false }
}

// Accueil : aucune donnée téléchargée. Chaque carte ouvre une rubrique qui ne
// charge que ses propres jeux (TBM, VCub, parkings…) au moment où on l'ouvre.
export default function HomePage() {
  return (
    <div className="home">
      <AppHeader />
      <main className="home-main">
        <section className="home-hero">
          <h1>Se déplacer dans la métropole bordelaise</h1>
          <p>
            Choisissez une rubrique : seules ses données sont chargées, en temps réel
            quand la source le permet, avec une carte interactive et des graphiques.
          </p>
        </section>
        <ul className="home-grid">
          {CATEGORIES.map((c) => {
            const n = c.type ? null : entriesForCategory(c).length
            return (
              <li key={c.id}>
                <Link to={`/categorie/${c.id}`} className="home-card" style={{ '--cat-color': c.color }}>
                  <span className="home-card-icon" aria-hidden="true">{c.icon}</span>
                  <span className="home-card-title">{c.label}</span>
                  <span className="home-card-desc">{c.description}</span>
                  <span className={`home-card-fresh${cadence(c).live ? ' is-live' : ''}`}>{cadence(c).label}</span>
                  <span className="home-card-meta">
                    {n != null ? `${n} jeux de données Bordeaux Métropole` : c.source}
                    <span className="home-card-go" aria-hidden="true">→</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
        <p className="home-foot">
          Sources : DataHub Bordeaux Métropole (Open Data, temps réel) et data.gouv.fr (accidents corporels, ONISR).
        </p>
      </main>
    </div>
  )
}
