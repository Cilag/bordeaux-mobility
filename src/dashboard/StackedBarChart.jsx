import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'

// Barres empilées génériques.
// data: [{ [labelKey]: '…', [serie]: n, … }] ; series: [{ key, label, color }]
// horizontal : barres couchées (libellés longs) ; onSelect(label) : clic.
export default function StackedBarChart({ data, labelKey, series, horizontal = false, onSelect, height }) {
  if (!data?.length) return <p className="state-msg">Aucune donnée à afficher.</p>
  const h = height ?? (horizontal ? Math.max(220, data.length * 30 + 70) : 280)
  const fmt = (v) => v?.toLocaleString?.('fr-FR') ?? v
  const click = onSelect ? (d) => onSelect(d?.payload?.[labelKey] ?? d?.[labelKey]) : undefined
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 24, left: horizontal ? 8 : 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8EE" horizontal={!horizontal} vertical={horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={{ fontSize: 11, fill: '#5A6B7D' }} tickFormatter={fmt} allowDecimals={false} />
            <YAxis type="category" dataKey={labelKey} width={150} tick={{ fontSize: 11, fill: '#1F2933' }} />
          </>
        ) : (
          <>
            <XAxis dataKey={labelKey} tick={{ fontSize: 11, fill: '#5A6B7D' }} />
            <YAxis tick={{ fontSize: 11, fill: '#5A6B7D' }} tickFormatter={fmt} allowDecimals={false} />
          </>
        )}
        <Tooltip cursor={{ fill: '#F1F4F7' }} formatter={(v, name) => [fmt(v), name]} labelStyle={{ color: '#1E3A5F', fontWeight: 600 }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: '#1F2933' }}>{v}</span>} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId="a"
            fill={s.color}
            radius={i === series.length - 1 ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : undefined}
            cursor={onSelect ? 'pointer' : undefined}
            onClick={click}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
