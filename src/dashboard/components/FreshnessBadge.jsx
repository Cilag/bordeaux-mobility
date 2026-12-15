import { formatMaj } from '../freshness'

// Dernière mise à jour à la source du jeu dont dépend le graphique.
export default function FreshnessBadge({ date, label = 'Dernière mise à jour du jeu de données' }) {
  return (
    <span className="freshness-badge" title={label}>
      📅 MAJ {formatMaj(date)}
    </span>
  )
}
