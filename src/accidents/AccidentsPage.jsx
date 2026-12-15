import { useMemo, useState, lazy, Suspense } from 'react'
import AppHeader from '../layout/AppHeader'
import KpiRow from '../dashboard/KpiRow'
import { useAccidents } from './useAccidents'
import AccidentsMap from './AccidentsMap'
import { formatMaj } from '../dashboard/freshness'
import { filterAccidents, synthese, variation, MODE_LABELS, MODE_ORDER, GRAVITE_LABELS } from '../metrics/accidents'
import '../dashboard/dashboard.css'
import './accidents.css'

// Recharts chargé à part, comme sur les autres rubriques.
const AccidentsCharts = lazy(() => import('./AccidentsCharts'))

const fmtInt = (v) => (v == null ? '—' : Math.round(v).toLocaleString('fr-FR'))
const fmtVar = (v) => (v == null ? null : `${v > 0 ? '+' : ''}${v.toFixed(0)} % vs année précédente`)

export default function AccidentsPage({ category }) {
  const { annees, parAnnee, accidents, loading, errors, degraded, miseAJour, fetchedAt } = useAccidents()
  const [annee, setAnnee] = useState(null) // null = toutes les années
  const [commune, setCommune] = useState(null)
  const [mode, setMode] = useState(null)
  const [gravite, setGravite] = useState(null)

  // Année par défaut : la plus récente publiée, dès qu'elle est connue.
  const derniere = annees.length ? annees[annees.length - 1] : null
  const anneeActive = annee === 'toutes' ? null : (annee ?? derniere)

  const majJeu = miseAJour ? new Date(miseAJour) : null
  const majAnnee = anneeActive && parAnnee[anneeActive]?.miseAJour ? new Date(parAnnee[anneeActive].miseAJour) : null
  const majAffichee = majAnnee ?? majJeu

  const communes = useMemo(() => [...new Set(accidents.map((a) => a.commune))].sort((a, b) => a.localeCompare(b, 'fr')), [accidents])
  // Base sans filtre d'année : pour l'évolution annuelle.
  const horsAnnee = useMemo(() => filterAccidents(accidents, { commune, mode, gravite }), [accidents, commune, mode, gravite])
  const visibles = useMemo(() => filterAccidents(horsAnnee, { annee: anneeActive }), [horsAnnee, anneeActive])
  const precedents = useMemo(
    () => (anneeActive && annees.includes(anneeActive - 1) ? filterAccidents(horsAnnee, { annee: anneeActive - 1 }) : null),
    [horsAnnee, anneeActive, annees],
  )

  const kpis = useMemo(() => {
    const s = synthese(visibles)
    const p = precedents ? synthese(precedents) : null
    const tone = (cur, prev) => (prev == null ? undefined : cur > prev ? 'sature' : cur < prev ? 'fluide' : undefined)
    return [
      { label: 'Accidents corporels', value: fmtInt(s.accidents), formula: fmtVar(variation(s.accidents, p?.accidents)) ?? `${annees.length} années`, tone: tone(s.accidents, p?.accidents) },
      { label: 'Personnes tuées', value: fmtInt(s.tues), formula: fmtVar(variation(s.tues, p?.tues)) ?? 'décès à 30 jours', tone: tone(s.tues, p?.tues) },
      { label: 'Blessés hospitalisés', value: fmtInt(s.hospitalises), formula: fmtVar(variation(s.hospitalises, p?.hospitalises)) ?? 'plus de 24 h', tone: tone(s.hospitalises, p?.hospitalises) },
      { label: 'Blessés légers', value: fmtInt(s.legers), formula: fmtVar(variation(s.legers, p?.legers)) ?? 'soignés sans hospitalisation' },
      { label: 'Indice de gravité', value: s.indiceGravite == null ? '—' : s.indiceGravite.toFixed(1).replace('.', ','), formula: 'tués pour 100 accidents' },
    ]
  }, [visibles, precedents, annees.length])

  const filtresActifs = commune || mode || gravite
  const toggleCommune = (c) => setCommune((cur) => (cur === c ? null : c))

  return (
    <div className="dashboard accidents-page">
      <AppHeader active={category.id} majDate={majJeu} />
      <div className="category-intro">
        <h1><span aria-hidden="true">{category.icon}</span> {category.label}</h1>
        <p>
          Accidents corporels de la circulation sur les 28 communes de Bordeaux Métropole, {annees[0] ?? 2020}–{derniere ?? '…'}.
          Source : fichiers BAAC de l&apos;ONISR publiés sur data.gouv.fr, filtrés et agrégés côté serveur.
        </p>
        <p className="freshness-bar" role="status">
          <span className="freshness-item">
            <span aria-hidden="true">🕒</span> Dernière mise à jour des données : <strong>{majJeu ? formatMaj(majJeu) : (loading ? 'chargement…' : 'date inconnue')}</strong> (data.gouv.fr)
          </span>
          {anneeActive && majAnnee && (
            <span className="freshness-item">Fichiers {anneeActive} : {formatMaj(majAnnee)}</span>
          )}
          {fetchedAt && <span className="freshness-item">Actualisé {formatMaj(new Date(fetchedAt))}</span>}
          <span className="freshness-item freshness-src">Publication annuelle : l&apos;année N paraît à l&apos;automne N+1</span>
        </p>
      </div>

      <div className="acc-toolbar" role="toolbar" aria-label="Filtres accidents">
        <div className="acc-years" role="group" aria-label="Année">
          <button type="button" className={anneeActive == null ? 'active' : ''} onClick={() => setAnnee('toutes')}>Toutes</button>
          {annees.map((a) => (
            <button
              key={a}
              type="button"
              className={`${anneeActive === a ? 'active' : ''} ${parAnnee[a]?.status === 'erreur' ? 'is-error' : ''}`}
              onClick={() => setAnnee(a)}
              title={parAnnee[a]?.status === 'erreur' ? `Année ${a} indisponible` : undefined}
            >
              {a}{parAnnee[a]?.status === 'chargement' ? '…' : ''}
            </button>
          ))}
        </div>
        <label>
          <span>Commune</span>
          <select value={commune ?? ''} onChange={(e) => setCommune(e.target.value || null)}>
            <option value="">Toute la métropole</option>
            {communes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span>Usager impliqué</span>
          <select value={mode ?? ''} onChange={(e) => setMode(e.target.value || null)}>
            <option value="">Tous</option>
            {MODE_ORDER.map((m) => <option key={m} value={m}>{MODE_LABELS[m]}</option>)}
          </select>
        </label>
        <label>
          <span>Gravité</span>
          <select value={gravite ?? ''} onChange={(e) => setGravite(e.target.value || null)}>
            <option value="">Toutes</option>
            {Object.entries(GRAVITE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {filtresActifs && (
          <button type="button" className="acc-reset" onClick={() => { setCommune(null); setMode(null); setGravite(null) }}>
            Réinitialiser
          </button>
        )}
      </div>

      {(errors.length > 0 || degraded) && (
        <p className="acc-warning" role="status">
          {errors.length > 0 && <>Années indisponibles pour le moment : {errors.join(', ')}. </>}
          {degraded && <>Certaines années viennent de l&apos;instantané de secours.</>}
        </p>
      )}

      <div className="acc-layout">
        <section className="acc-map-card" aria-label="Carte des accidents">
          {loading && !accidents.length
            ? <div className="skeleton skeleton-map" aria-busy="true">Chargement des accidents…</div>
            : <AccidentsMap accidents={visibles} />}
        </section>
        <div className="acc-side">
          <KpiRow kpis={kpis} />
        </div>
      </div>

      <div className="dashboard-bottom">
        {commune && (
          <div className="zone-banner" role="status">
            Filtré sur <strong>{commune}</strong>
            <button type="button" onClick={() => setCommune(null)}>Tout afficher</button>
          </div>
        )}
        <Suspense fallback={<p className="state-msg">Chargement des graphiques…</p>}>
          <AccidentsCharts
            visibles={visibles}
            horsAnnee={horsAnnee}
            annees={annees}
            anneeActive={anneeActive}
            loading={loading && !accidents.length}
            date={majAffichee}
            onSelectCommune={toggleCommune}
          />
        </Suspense>
      </div>
    </div>
  )
}
