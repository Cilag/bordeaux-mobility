import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, ReferenceLine } from 'recharts'
import { niveauTension } from '../metrics/formulas'
import { useCategoryAxisWidth, useChartMargin } from './useMediaQuery'

const TENSION_COLORS = { fluide: '#16A34A', tendu: '#F59E0B', sature: '#DC2626', inconnu: '#9CA3AF' }

// Taux d'occupation en barres horizontales, couleur = niveau de tension.
// data: [{ [labelKey], occupancy (0–100), libres, total | capacite }, ...] déjà trié.
// onSelect(label) : clic sur une barre (cross-filtering par commune).
export default function ParkingOccupancyChart({ data, labelKey = 'nom', onSelect }) {
  const axisWidth = useCategoryAxisWidth(160)
  const margin = useChartMargin()
  if (!data?.length) return <p className="state-msg">Aucune donnée d'occupation disponible.</p>
  const height = Math.max(280, data.length * 32 + 60)

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={margin}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8EE" />
        <XAxis
          type="number"
          domain={[0, 100]}
          tick={{ fontSize: 11, fill: '#5A6B7D' }}
          tickFormatter={(v) => v + '%'}
        />
        <YAxis type="category" dataKey={labelKey} width={axisWidth} tick={{ fontSize: 11, fill: '#1F2933' }} />
        <ReferenceLine x={70} stroke={TENSION_COLORS.tendu} strokeDasharray="4 4" />
        <ReferenceLine x={90} stroke={TENSION_COLORS.sature} strokeDasharray="4 4" />
        <Tooltip
          cursor={{ fill: '#F1F4F7' }}
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null
            const row = payload[0].payload
            const cap = row.total ?? row.capacite
            return (
              <div className="chart-tooltip">
                <div className="chart-tooltip-title">{label}</div>
                <div>{`${row.occupancy.toFixed(0)} % occupé`}</div>
                <div>{`${row.libres.toLocaleString('fr-FR')} libres / ${cap.toLocaleString('fr-FR')} places`}</div>
                {row.parkings != null && <div>{`${row.parkings} parking(s)`}</div>}
              </div>
            )
          }}
        />
        <Bar
          dataKey="occupancy"
          radius={[0, 4, 4, 0]}
          cursor={onSelect ? 'pointer' : undefined}
          onClick={onSelect ? (d) => onSelect(d?.payload?.[labelKey] ?? d?.[labelKey]) : undefined}
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={TENSION_COLORS[niveauTension(entry.occupancy)]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
