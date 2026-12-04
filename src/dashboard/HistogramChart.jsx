import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'

// Histogramme : data [{ bin, count, lo, hi }] ; colorOf(bin) optionnel.
export default function HistogramChart({ data, color = '#1E3A5F', colorOf, unitLabel = 'éléments', xLabel = '%' }) {
  if (!data?.length || !data.some((d) => d.count)) return <p className="state-msg">Aucune valeur à répartir.</p>
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }} barCategoryGap={1}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8EE" />
        <XAxis dataKey="bin" tick={{ fontSize: 10, fill: '#5A6B7D' }} interval={0} angle={-35} textAnchor="end" height={44}
          label={xLabel ? { value: xLabel, position: 'insideBottomRight', offset: -2, fontSize: 10, fill: '#5A6B7D' } : undefined} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5A6B7D' }} />
        <Tooltip cursor={{ fill: '#F1F4F7' }} formatter={(v) => [v.toLocaleString('fr-FR'), unitLabel]} />
        <Bar dataKey="count">
          {data.map((d) => <Cell key={d.bin} fill={colorOf ? colorOf(d) : color} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
