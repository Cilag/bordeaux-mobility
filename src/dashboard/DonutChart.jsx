import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts'

// Diagramme en anneau générique avec part en % dans l'infobulle et la légende.
// data: [{ name, value }] ; colors: { [name]: couleur } ; labels: { [name]: libellé }
export default function DonutChart({ data, colors = {}, labels = {}, unit = '' }) {
  if (!data?.length) return <p className="state-msg">Aucune donnée à répartir.</p>
  const total = data.reduce((s, d) => s + d.value, 0)
  const pct = (v) => `${((v / total) * 100).toFixed(0)} %`
  const label = (n) => labels[n] ?? n
  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="80%" paddingAngle={1}>
          {data.map((d) => <Cell key={d.name} fill={colors[d.name] ?? '#1E3A5F'} />)}
        </Pie>
        <Tooltip formatter={(v, n) => [`${v.toLocaleString('fr-FR')}${unit} (${pct(v)})`, label(n)]} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }}
          formatter={(n) => { const d = data.find((x) => x.name === n); return `${label(n)} — ${d ? pct(d.value) : ''}` }} />
        <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" fontSize="20" fontWeight="700" fill="#1E3A5F">
          {total.toLocaleString('fr-FR')}
        </text>
      </PieChart>
    </ResponsiveContainer>
  )
}
