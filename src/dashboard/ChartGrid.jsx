import ChartCard from './components/ChartCard'
import DataTable from './components/DataTable'
import FeaturesByDatasetChart from './FeaturesByDatasetChart'
import ModeDistributionChart from './ModeDistributionChart'
import FeaturesByZoneChart from './FeaturesByZoneChart'
import ParkingCapacityByCommuneChart from './ParkingCapacityByCommuneChart'
import HorizontalBarChart from './HorizontalBarChart'
import CyclingByYearChart from './CyclingByYearChart'
import ParkingOccupancyChart from './ParkingOccupancyChart'
import BikeTrafficChart from './BikeTrafficChart'
import VcubOccupancyChart from './VcubOccupancyChart'
import ScatterCorrelationChart from './ScatterCorrelationChart'
import DonutChart from './DonutChart'
import HistogramChart from './HistogramChart'
import FormulasPanel from './FormulasPanel'

// charts: [{ key, title, status, date, type, data, props?, formula?, sources?, wide?, byCommune? }]
// onSelectZone(commune) : clic sur une barre ou une cellule « commune »
// (cross-filtering : filtre la carte et les autres graphiques).
export default function ChartGrid({ charts, onSelectZone }) {
  return (
    <div className="chart-grid">
      {charts.map((c) => {
        const onSelect = c.byCommune ? onSelectZone : undefined
        return (
          <ChartCard
            key={c.key}
            title={c.title}
            status={c.status}
            date={c.date}
            formula={c.formula}
            sources={c.sources}
            tex={c.tex}
            calc={c.calc}
            vars={c.vars}
            wide={c.wide}
          >
            {c.type === 'features-par-jeu' && <FeaturesByDatasetChart data={c.data} />}
            {c.type === 'mode-distribution' && <ModeDistributionChart data={c.data} />}
            {c.type === 'features-par-zone' && <FeaturesByZoneChart data={c.data} onSelect={onSelect} />}
            {c.type === 'capacite-par-commune' && <ParkingCapacityByCommuneChart data={c.data} onSelect={onSelect} />}
            {c.type === 'horizontal-bar' && <HorizontalBarChart data={c.data} {...c.props} onSelect={onSelect} />}
            {c.type === 'cycling-by-year' && <CyclingByYearChart data={c.data} />}
            {c.type === 'parking-occupancy' && <ParkingOccupancyChart data={c.data} {...c.props} onSelect={onSelect} />}
            {c.type === 'velo-traffic-par-zone' && <BikeTrafficChart data={c.data} />}
            {c.type === 'vcub-occupancy' && <VcubOccupancyChart data={c.data} onSelect={onSelect} />}
            {c.type === 'scatter' && <ScatterCorrelationChart data={c.data} {...c.props} onSelect={onSelect} />}
            {c.type === 'donut' && <DonutChart data={c.data} {...c.props} />}
            {c.type === 'histogram' && <HistogramChart data={c.data} {...c.props} />}
            {c.type === 'formulas' && <FormulasPanel items={c.data} />}
            {c.type === 'table' && <DataTable rows={c.data} {...c.props} onSelectZone={onSelectZone} />}
          </ChartCard>
        )
      })}
    </div>
  )
}
