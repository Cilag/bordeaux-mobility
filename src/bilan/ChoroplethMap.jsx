import { GeoJSON } from 'react-leaflet'
import BaseMap from '../shared/BaseMap'
import { findCommune } from '../datasets/communes/communes'
import { quantileBreaks } from '../metrics/bilan'

// Palette séquentielle (5 classes, quantiles) : clair = faible, foncé = élevé.
const PALETTES = {
  vert: ['#E6F4EA', '#B7E1C1', '#7CC793', '#3E9E63', '#1B6B3E'],
  rouge: ['#FDECEA', '#F8BFB6', '#EF8A7A', '#D94B3A', '#9F1D14'],
}

const classOf = (value, breaks) => (value == null ? -1 : breaks.filter((b) => value >= b).length)

// contours : features FV_COMMU_S ; rows : lignes du bilan ; indicateur : { key, label, palette, format }
export default function ChoroplethMap({ contours, nameField, rows, indicateur, selected, onSelect }) {
  const byInsee = new Map(rows.map((r) => [r.insee, r]))
  const values = rows.map((r) => r[indicateur.key])
  const breaks = quantileBreaks(values)
  const palette = PALETTES[indicateur.palette] ?? PALETTES.vert
  const rowOf = (f) => byInsee.get(findCommune(f.properties?.[nameField])?.insee)
  const style = (f) => {
    const r = rowOf(f)
    const k = classOf(r?.[indicateur.key], breaks)
    const isSel = r && selected === r.commune
    return {
      color: isSel ? '#111827' : '#ffffff', weight: isSel ? 3 : 1.2,
      fillColor: k < 0 ? '#D1D5DB' : palette[k], fillOpacity: 0.78,
    }
  }
  const onEach = (f, layer) => {
    const r = rowOf(f)
    const v = r?.[indicateur.key]
    layer.bindTooltip(`<strong>${r?.commune ?? f.properties?.[nameField]}</strong><br/>${indicateur.label} : ${v == null ? '—' : indicateur.format(v)}`, { sticky: true })
    if (onSelect && r) layer.on('click', () => onSelect(r.commune))
  }
  return (
    <div className="bilan-map">
      <BaseMap zoom={11}>
        {contours.length > 0 && (
          <GeoJSON
            key={`${indicateur.key}-${selected ?? ''}-${rows.length}`}
            data={{ type: 'FeatureCollection', features: contours }}
            style={style}
            onEachFeature={onEach}
          />
        )}
      </BaseMap>
      <div className="bilan-map-legend" aria-label={`Légende : ${indicateur.label}`}>
        <strong>{indicateur.label}</strong>
        <div className="bilan-map-scale">
          {palette.map((c, i) => (
            <span key={c} style={{ background: c }} title={i === 0 ? `< ${indicateur.format(breaks[0] ?? 0)}` : `≥ ${indicateur.format(breaks[i - 1] ?? 0)}`} />
          ))}
        </div>
        <div className="bilan-map-ends"><span>faible</span><span>élevé</span></div>
      </div>
    </div>
  )
}
