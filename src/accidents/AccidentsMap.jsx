import { CircleMarker, Popup } from 'react-leaflet'
import BaseMap from '../shared/BaseMap'
import { GRAVITE_COLORS, GRAVITE_LABELS, MODE_LABELS, LUM_LABELS } from '../metrics/accidents'

const RADIUS = { mortel: 7, grave: 5, leger: 3.5 }
// Les accidents mortels sont dessinés en dernier pour rester visibles.
const ORDER = { leger: 0, grave: 1, mortel: 2 }

const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })

// accidents : lignes normalisées (cf. loadAccidents). Rendu Canvas (preferCanvas
// de BaseMap) : ~5 000 points restent fluides sans regroupement.
export default function AccidentsMap({ accidents }) {
  const pts = accidents.filter((a) => a.lat != null && a.lng != null)
    .sort((a, b) => ORDER[a.gravite] - ORDER[b.gravite])
  return (
    <div className="accidents-map">
      <BaseMap zoom={11}>
        {pts.map((a) => (
          <CircleMarker
            key={a.id}
            center={[a.lat, a.lng]}
            radius={RADIUS[a.gravite]}
            pathOptions={{ color: '#fff', weight: 0.8, fillColor: GRAVITE_COLORS[a.gravite], fillOpacity: 0.85 }}
          >
            <Popup>
              <strong>{GRAVITE_LABELS[a.gravite]}</strong> · {a.commune}<br />
              {fmtDate(a.date)}{a.heure != null ? ` vers ${a.heure} h` : ''}<br />
              {a.tues > 0 && <>{a.tues} tué{a.tues > 1 ? 's' : ''} · </>}
              {a.hospitalises > 0 && <>{a.hospitalises} hospitalisé{a.hospitalises > 1 ? 's' : ''} · </>}
              {a.legers} blessé{a.legers > 1 ? 's' : ''} léger{a.legers > 1 ? 's' : ''}<br />
              Impliqués : {a.modes.map((m) => MODE_LABELS[m] ?? m).join(', ') || '—'}<br />
              {LUM_LABELS[a.lum]}
            </Popup>
          </CircleMarker>
        ))}
      </BaseMap>
      <div className="accidents-map-legend" aria-label="Légende">
        {['mortel', 'grave', 'leger'].map((g) => (
          <span key={g}><i style={{ background: GRAVITE_COLORS[g] }} />{GRAVITE_LABELS[g]}</span>
        ))}
        <span className="accidents-map-count">{pts.length.toLocaleString('fr-FR')} accidents localisés</span>
      </div>
    </div>
  )
}
