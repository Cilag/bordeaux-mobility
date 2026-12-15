import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'

// Évolution annuelle : V85 médiane (ligne, km/h) et part des comptages
// au-dessus de 50 km/h (barres, %). data: [{ annee, v85Mediane, partV85Sup50, comptages }]
export default function VitesseChart({ data }) {
  const rows = data.filter((d) => d.v85Mediane != null)
  if (!rows.length) return <p className="state-msg">Aucun comptage sur la période.</p>
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8EE" vertical={false} />
        <XAxis dataKey="annee" tick={{ fontSize: 11, fill: '#5A6B7D' }} />
        <YAxis yAxisId="kmh" tick={{ fontSize: 11, fill: '#5A6B7D' }} domain={[0, 'auto']} unit=" km/h" width={64} />
        <YAxis yAxisId="pct" orientation="right" tick={{ fontSize: 11, fill: '#5A6B7D' }} domain={[0, 100]} unit=" %" width={48} />
        <Tooltip formatter={(v, name) => [typeof v === 'number' ? v.toLocaleString('fr-FR') : v, name]}
          labelFormatter={(a) => { const r = rows.find((x) => x.annee === a); return `${a} · ${r?.comptages ?? 0} comptages` }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: '#1F2933' }}>{v}</span>} />
        <Bar yAxisId="pct" dataKey="partV85Sup50" name="Comptages avec V85 > 50 km/h (%)" fill="#F8BFB6" radius={[4, 4, 0, 0]} />
        <Line yAxisId="kmh" dataKey="v85Mediane" name="V85 médiane (km/h)" stroke="#B91C1C" strokeWidth={2.5} dot={{ r: 4 }} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
