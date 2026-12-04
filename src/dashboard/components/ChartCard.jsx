import FreshnessBadge from './FreshnessBadge'
import MathFormula from './MathFormula'

// Carte titrée générique. status ∈ 'chargement' | 'pret' | 'erreur' | 'vide'.
// tex   : formule LaTeX affichée en permanence sous le titre (KaTeX).
// calc  : même formule avec les valeurs du moment (LaTeX), si pertinent.
// vars  : [[symbole LaTeX, définition], ...] ; formula : précision en texte libre.
// wide  : la carte occupe toute la largeur de la grille (tableaux).
export default function ChartCard({
  title, status = 'pret', date = null, tex = null, calc = null, vars = null,
  formula = null, sources = null, wide = false, children,
}) {
  const hasMath = tex || calc
  return (
    <section className={`chart-card${wide ? ' chart-card--wide' : ''}`}>
      <header className="chart-card-head">
        <h3>{title}</h3>
        {status === 'pret' && <FreshnessBadge date={date} />}
      </header>
      {hasMath && (
        <div className="chart-math" aria-label="Formule">
          {tex && <MathFormula tex={tex} display />}
          {calc && status === 'pret' && <MathFormula tex={calc} display className="math-calc" />}
        </div>
      )}
      {(vars?.length || formula || sources) && (
        <details className="chart-formula">
          <summary>{hasMath ? 'Variables et sources' : 'ƒ Formule et sources'}</summary>
          {vars?.length > 0 && (
            <ul className="chart-vars">
              {vars.map(([sym, def]) => (
                <li key={sym}><MathFormula tex={sym} /> : {def}</li>
              ))}
            </ul>
          )}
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
