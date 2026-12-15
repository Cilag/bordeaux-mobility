import { formatMaj } from './freshness'

// Bandeau « mise à jour » d'une rubrique :
// - newest    : dernière mise à jour à la source (jeu le plus récent) ;
// - fetchedAt : dernier téléchargement par le site ;
// - oldest    : jeu affiché le moins récent (à surveiller s'il est ancien).
export default function FreshnessBar({ newest, newestLabel, fetchedAt, oldest, realtime, loading }) {
  if (!newest && !fetchedAt) {
    return <p className="freshness-bar" role="status">{loading ? '🕒 Chargement des données…' : '🕒 Date de mise à jour indisponible'}</p>
  }
  return (
    <p className="freshness-bar" role="status">
      <span className="freshness-item">
        <span aria-hidden="true">🕒</span> Dernière mise à jour des données : <strong>{formatMaj(newest)}</strong>
        {newestLabel && <span className="freshness-src"> ({newestLabel})</span>}
      </span>
      {fetchedAt && (
        <span className="freshness-item">
          Actualisé {formatMaj(fetchedAt)}{realtime ? ' · rafraîchi toutes les 60 s' : ''}
        </span>
      )}
      {oldest && newest && oldest.getTime() !== newest.getTime() && (
        <span className="freshness-item freshness-old">Jeu le plus ancien : {formatMaj(oldest)}</span>
      )}
    </p>
  )
}
