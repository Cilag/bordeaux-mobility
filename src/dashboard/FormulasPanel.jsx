import MathFormula from './components/MathFormula'

// Récapitulatif des formules du domaine avec le calcul sur les données du moment.
// items: [{ titre, tex, calc?, note? }]
export default function FormulasPanel({ items }) {
  if (!items?.length) return null
  return (
    <div className="formulas-panel">
      {items.map((it) => (
        <div key={it.titre} className="formula-item">
          <h4>{it.titre}</h4>
          <MathFormula tex={it.tex} display />
          {it.calc && <MathFormula tex={it.calc} display className="math-calc" />}
          {it.note && <p className="formula-note">{it.note}</p>}
        </div>
      ))}
    </div>
  )
}
