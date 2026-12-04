// tone ∈ 'fluide' | 'tendu' | 'sature' | undefined → pastille de couleur.
// formula : formule courte affichée sous le libellé (lisible sur mobile, sans survol).
export default function KpiCard({ label, value, formula, tone }) {
  return (
    <div className={`kpi-card${tone ? ` kpi-${tone}` : ''}`}>
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
      {formula && <span className="kpi-formula">{formula}</span>}
    </div>
  )
}
