// Carte de chaleur jour × heure (HTML/CSS, sans librairie).
// rows: [{ jour, heures: [n0..n23] }]
export default function HeatmapJourHeure({ rows }) {
  const max = Math.max(1, ...rows.flatMap((r) => r.heures))
  return (
    <div className="heatmap" role="table" aria-label="Accidents par jour de la semaine et heure">
      <div className="heatmap-row heatmap-head" role="row">
        <span role="columnheader" />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} role="columnheader" className="heatmap-hour">{h % 3 === 0 ? `${h}h` : ''}</span>
        ))}
      </div>
      {rows.map((r) => (
        <div key={r.jour} className="heatmap-row" role="row">
          <span role="rowheader" className="heatmap-day">{r.jour}</span>
          {r.heures.map((n, h) => (
            <span
              key={h}
              role="cell"
              className="heatmap-cell"
              title={`${r.jour} ${h} h – ${h + 1} h : ${n} accident${n > 1 ? 's' : ''}`}
              style={{ background: n ? `rgba(185, 28, 28, ${0.08 + 0.92 * (n / max)})` : '#F4F6F8' }}
            />
          ))}
        </div>
      ))}
      <div className="heatmap-scale"><span>0</span><span className="heatmap-gradient" /><span>{max}</span></div>
    </div>
  )
}
