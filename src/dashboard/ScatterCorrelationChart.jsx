import { Scatter, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Line, ComposedChart } from 'recharts'
import { regressionLineaire } from '../metrics/formulas'

// Nuage de points + droite de régression y = a·x + b.
// data: [{ label, x, y }] ; xLabel / yLabel : libellés des axes.
export default function ScatterCorrelationChart({ data, xLabel, yLabel, color = '#1E3A5F', onSelect }) {
  if (!data?.length || data.length < 3) return <p className="state-msg">Pas assez de points (3 minimum) pour une corrélation.</p>
  const reg = regressionLineaire(data.map((d) => d.x), data.map((d) => d.y))
  const xs = data.map((d) => d.x)
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const line = reg ? [{ x: xMin, fit: reg.a * xMin + reg.b }, { x: xMax, fit: reg.a * xMax + reg.b }] : []
  const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('fr-FR') : (+v.toFixed(2)).toLocaleString('fr-FR'))
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart margin={{ top: 8, right: 16, left: 8, bottom: 24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8EE" />
        <XAxis type="number" dataKey="x" name={xLabel} tick={{ fontSize: 11, fill: '#5A6B7D' }} tickFormatter={fmt}
          label={{ value: xLabel, position: 'insideBottom', offset: -12, fontSize: 11, fill: '#5A6B7D' }} domain={['auto', 'auto']} />
        <YAxis type="number" dataKey="y" name={yLabel} tick={{ fontSize: 11, fill: '#5A6B7D' }} tickFormatter={fmt}
          label={{ value: yLabel, angle: -90, position: 'insideLeft', fontSize: 11, fill: '#5A6B7D' }} />
        <Tooltip
          cursor={{ strokeDasharray: '3 3' }}
          content={({ active, payload }) => {
            const p = payload?.find((x) => x.payload?.label)?.payload
            if (!active || !p) return null
            return (
              <div className="chart-tooltip">
                <div className="chart-tooltip-title">{p.label}</div>
                <div>{xLabel} : {fmt(p.x)}</div>
                <div>{yLabel} : {fmt(p.y)}</div>
              </div>
            )
          }}
        />
        <Scatter data={data} fill={color} cursor={onSelect ? 'pointer' : undefined}
          onClick={onSelect ? (d) => onSelect(d?.payload?.label ?? d?.label) : undefined} />
        {reg && <Line data={line} dataKey="fit" stroke="#C0772A" strokeWidth={2} dot={false} isAnimationActive={false} legendType="none" />}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

