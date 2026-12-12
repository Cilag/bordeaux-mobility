import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { useCategoryAxisWidth, useChartMargin } from './useMediaQuery'

// data: [{ commune, disponibles, libres, total }, ...] trié par total desc (max 15)
// disponibles = Σ nbvelos, libres = Σ nbplaces (docks libres), total = disponibles + libres
// Disponibilité D = disponibles / total (cf. src/metrics/formulas.js#disponibiliteVcub)
export default function VcubOccupancyChart({ data, onSelect }) {
  const axisWidth = useCategoryAxisWidth(150)
  const margin = useChartMargin()
  if (!data?.length) return <p className="state-msg">Aucune station VCub disponible.</p>
  const height = Math.max(280, data.length * 32 + 60)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={margin}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8EE" />
        <XAxis
          type="number"
          tick={{ fontSize: 11, fill: '#5A6B7D' }}
          tickFormatter={(v) => v.toLocaleString('fr-FR')}
        />
        <YAxis
          type="category"
          dataKey="commune"
          width={axisWidth}
          tick={{ fontSize: 11, fill: '#1F2933' }}
        />
        <Tooltip
          cursor={{ fill: '#F1F4F7' }}
          labelStyle={{ color: '#1E3A5F', fontWeight: 600 }}
          formatter={(v, name) => [v.toLocaleString('fr-FR'), name]}
        />
        <Legend iconType="square" wrapperStyle={{ fontSize: 11 }} />
        {[
          { key: 'disponibles', name: 'Vélos disponibles', fill: '#2C8C5C' },
          { key: 'libres', name: 'Places libres', fill: '#9CA3AF', radius: [0, 4, 4, 0] },
        ].map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.name}
            stackId="vcub"
            fill={s.fill}
            radius={s.radius}
            cursor={onSelect ? 'pointer' : undefined}
            onClick={onSelect ? (d) => onSelect(d?.payload?.commune ?? d?.commune) : undefined}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
