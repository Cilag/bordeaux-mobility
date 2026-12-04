import FreshnessBadge from './FreshnessBadge'

// Carte titrée générique. status ∈ 'chargement' | 'pret' | 'erreur' | 'vide'.
// formula / sources : affichés dans un volet repliable « Formule et sources ».
// wide : la carte occupe toute la largeur de la grille (tableaux).
export default function ChartCard({ title, status = 'pret', date = null, formula = null, sources = null, wide = false, children }) {
  return (
    <section className={`chart-card${wide ? ' chart-card--wide' : ''}`}>
      <header className="chart-card-head">
        <h3>{title}</h3>
        {status === 'pret' && <FreshnessBadge date={date} />}
      </header>
      {(formula || sources) && (
        <details className="chart-formula">
          <summary>ƒ Formule et sources</summary>
          {formula && <p className="chart-formula-text">{formula}</p>}
          {sources && <p className="chart-formula-sources">Sources : {sources}</p>}
        </details>
      )}
      <div className="chart-card-body">
        {status === 'chargement' && <p className="state-msg">Chargement…</p>}
        {status === 'erreur' && <p className="state-msg state-error">Source indisponible</p>}
        {status === 'vide' && <p className="state-msg">Aucune donnée pour cette zone/période</p>}
        {status === 'pret' && children}
      </div>
    </section>
  )
}
