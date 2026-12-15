import { useMemo, useState, lazy, Suspense } from 'react'
import AppHeader from '../layout/AppHeader'
import KpiRow from '../dashboard/KpiRow'
import { useAccidents } from '../accidents/useAccidents'
import { useContours } from '../dashboard/useContours'
import { useOffre } from './useBilan'
import ChoroplethMap from './ChoroplethMap'
import { filterAccidents, synthese, variation } from '../metrics/accidents'
import { bilanCommunes, pointsDeVigilance, victimesParModeEtAnnee } from '../metrics/bilan'
import { findCommune, POPULATION_SOURCE } from '../datasets/communes/communes'
import { formatMaj } from '../dashboard/freshness'
import '../dashboard/dashboard.css'
import '../accidents/accidents.css'
import './bilan.css'

const BilanCharts = lazy(() => import('./BilanCharts'))

const nf = (d = 0) => (v) => (v == null ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d }))
const fmtVar = (v) => (v == null ? null : `${v > 0 ? '+' : ''}${v.toFixed(0)} % vs année précédente`)
const toneUp = (cur, prev) => (prev == null || cur == null ? undefined : cur > prev ? 'sature' : cur < prev ? 'fluide' : undefined)

// Indicateurs cartographiables (palette : vert = offre, rouge = risque).
const INDICATEURS = [
  { key: 'accidentsAn10k', label: 'Accidents pour 10 000 hab.', palette: 'rouge', format: nf(1) },
  { key: 'victimesVulnerables', label: 'Victimes piétons, vélos, 2RM, EDP', palette: 'rouge', format: nf(0) },
  { key: 'v85Mediane', label: 'Vitesse V85 médiane (km/h)', palette: 'rouge', format: nf(1) },
  { key: 'partV85Sup50', label: 'Comptages avec V85 > 50 km/h (%)', palette: 'rouge', format: nf(0) },
  { key: 'kmCyclables10k', label: 'Km cyclables pour 10 000 hab.', palette: 'vert', format: nf(1) },
  { key: 'arretsKm2', label: 'Arrêts de transport en commun / km²', palette: 'vert', format: nf(1) },
  { key: 'placesVcub10k', label: 'Places VCub pour 10 000 hab.', palette: 'vert', format: nf(1) },
  { key: 'placesParking10k', label: 'Places de parking en ouvrage / 10 000 hab.', palette: 'vert', format: nf(0) },
  { key: 'densite', label: 'Densité (hab./km²)', palette: 'vert', format: nf(0) },
]

export default function BilanPage({ category }) {
  const acc = useAccidents()
  const offreQ = useOffre()
  const { zones: contours, nameField } = useContours()
  const [annee, setAnnee] = useState(null)
  const [indicKey, setIndicKey] = useState('accidentsAn10k')
  const [commune, setCommune] = useState(null)

  const annees = acc.annees
  const derniere = annees.length ? annees[annees.length - 1] : null
  const anneeActive = annee ?? derniere
  const offre = offreQ.data ?? null
  const comptages = offre?.comptages ?? null

  const accAnnee = useMemo(() => filterAccidents(acc.accidents, { annee: anneeActive }), [acc.accidents, anneeActive])
  const accPrec = useMemo(() => filterAccidents(acc.accidents, { annee: anneeActive - 1 }), [acc.accidents, anneeActive])

  // Lignes communes : offre actuelle + accidents de l'année + vitesses de l'année.
  const rows = useMemo(() => {
    const base = bilanCommunes({ offre: offre?.communes ?? null, accidents: accAnnee, nbAnnees: 1 })
    const vit = {}
    for (const [nom, r] of Object.entries(comptages?.[anneeActive]?.communes ?? {})) {
      const c = findCommune(nom)
      if (c) vit[c.insee] = r
    }
    return base.map((r) => ({
      ...r,
      comptages: vit[r.insee]?.comptages ?? 0,
      v85Mediane: vit[r.insee]?.v85Mediane ?? null,
      partV85Sup50: vit[r.insee]?.partV85Sup50 ?? null,
      tmjoMedian: vit[r.insee]?.tmjoMedian ?? null,
    }))
  }, [offre, comptages, accAnnee, anneeActive])

  const vigilance = useMemo(() => {
    const pts = pointsDeVigilance(rows, { nbAnnees: 1 })
    // Vitesse : V85 médiane > 50 km/h sur au moins 5 comptages de l'année.
    rows.filter((r) => r.comptages >= 5 && r.v85Mediane > 50).forEach((r) => pts.push({
      commune: r.commune, theme: 'vitesse', priorite: r.v85Mediane > 60 ? 'haute' : 'moyenne',
      constat: `Vitesse V85 médiane de ${nf(1)(r.v85Mediane)} km/h sur ${r.comptages} comptages (${r.partV85Sup50} % au-dessus de 50 km/h).`,
      piste: 'Apaiser les vitesses : contrôle, réduction de la largeur des voies, plateaux, passage en zone 30 des rues résidentielles.',
    }))
    const rank = { haute: 0, moyenne: 1 }
    return pts.sort((a, b) => rank[a.priorite] - rank[b.priorite] || a.commune.localeCompare(b.commune, 'fr'))
  }, [rows])

  const kpis = useMemo(() => {
    const s = synthese(accAnnee)
    const p = accPrec.length ? synthese(accPrec) : null
    const vuln = (list) => list.reduce((n, a) => n + a.victimes.filter(([m]) => ['pieton', 'velo', 'edp', '2rm'].includes(m)).length, 0)
    const v = comptages?.[anneeActive]?.metropole
    const vp = comptages?.[anneeActive - 1]?.metropole
    return [
      { label: 'Accidents corporels', value: nf()(s.accidents), formula: fmtVar(variation(s.accidents, p?.accidents)) ?? `en ${anneeActive ?? '…'}`, tone: toneUp(s.accidents, p?.accidents) },
      { label: 'Personnes tuées', value: nf()(s.tues), formula: fmtVar(variation(s.tues, p?.tues)) ?? '', tone: toneUp(s.tues, p?.tues) },
      { label: 'Blessés hospitalisés', value: nf()(s.hospitalises), formula: fmtVar(variation(s.hospitalises, p?.hospitalises)) ?? '', tone: toneUp(s.hospitalises, p?.hospitalises) },
      { label: 'Victimes usagers vulnérables', value: nf()(vuln(accAnnee)), formula: 'piétons, vélos, trottinettes, 2RM', tone: p ? toneUp(vuln(accAnnee), vuln(accPrec)) : undefined },
      { label: 'Vitesse V85 médiane', value: v?.v85Mediane != null ? `${nf(1)(v.v85Mediane)} km/h` : '—', formula: v ? `${v.comptages} comptages · ${v.partV85Sup50} % > 50 km/h` : 'comptages routiers', tone: toneUp(v?.v85Mediane, vp?.v85Mediane) },
      { label: 'Trafic médian (jour ouvrable)', value: v?.tmjoMedian != null ? `${nf()(v.tmjoMedian)} véh./j` : '—', formula: v?.partPL != null ? `${nf(1)(v.partPL)} % de poids lourds` : 'comptages routiers' },
    ]
  }, [accAnnee, accPrec, comptages, anneeActive])

  const evolutionModes = useMemo(() => victimesParModeEtAnnee(acc.accidents, annees), [acc.accidents, annees])
  const evolutionVitesse = useMemo(() => annees.map((a) => ({ annee: a, ...(comptages?.[a]?.metropole ?? {}) })), [annees, comptages])
  const indicateur = INDICATEURS.find((i) => i.key === indicKey) ?? INDICATEURS[0]
  const majAcc = acc.miseAJour ? new Date(acc.miseAJour) : null
  const majOffre = offre?.generatedAt ? new Date(offre.generatedAt) : null
  const toggleCommune = (c) => setCommune((cur) => (cur === c ? null : c))

  return (
    <div className="dashboard bilan-page">
      <AppHeader active={category.id} majDate={majOffre ?? majAcc} />
      <div className="category-intro">
        <h1><span aria-hidden="true">{category.icon}</span> Bilan routier {anneeActive ?? ''}</h1>
        <p>
          Sécurité, vitesses et offre de transport de l&apos;année, commune par commune, rapportés à la population,
          pour repérer où agir en priorité sur l&apos;aménagement de l&apos;espace routier.
        </p>
        <p className="freshness-bar" role="status">
          <span className="freshness-item">🕒 Accidents : <strong>{majAcc ? formatMaj(majAcc) : '…'}</strong> (data.gouv.fr)</span>
          <span className="freshness-item">Offre et comptages : <strong>{majOffre ? formatMaj(majOffre) : (offreQ.isPending ? 'chargement…' : 'indisponible')}</strong> (DataHub)</span>
          <span className="freshness-item freshness-src">Population : {POPULATION_SOURCE}</span>
        </p>
      </div>

      <div className="acc-toolbar" role="toolbar" aria-label="Année du bilan">
        <div className="acc-years" role="group" aria-label="Année">
          {annees.map((a) => (
            <button key={a} type="button" className={anneeActive === a ? 'active' : ''} onClick={() => setAnnee(a)}>{a}</button>
          ))}
        </div>
      </div>

      {(offreQ.isError || acc.errors.length > 0) && (
        <p className="acc-warning" role="status">
          {offreQ.isError && <>Offre de transport et comptages indisponibles ({offreQ.error?.message}) : seules les données d&apos;accidents sont affichées. </>}
          {acc.errors.length > 0 && <>Accidents indisponibles pour : {acc.errors.join(', ')}.</>}
        </p>
      )}

      <section className="bilan-section" aria-label="Chiffres clés">
        <KpiRow kpis={kpis} />
      </section>

      <section className="bilan-section bilan-compare" aria-label="Comparaison des communes">
        <div className="bilan-map-card">
          <div className="bilan-map-tools">
            <label>
              <span>Indicateur cartographié</span>
              <select value={indicKey} onChange={(e) => setIndicKey(e.target.value)}>
                {INDICATEURS.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
              </select>
            </label>
            {commune && <button type="button" className="acc-reset" onClick={() => setCommune(null)}>Désélectionner {commune}</button>}
          </div>
          <ChoroplethMap contours={contours} nameField={nameField} rows={rows} indicateur={indicateur} selected={commune} onSelect={toggleCommune} />
        </div>
        <aside className="bilan-vigilance" aria-label="Points de vigilance">
          <h2>Points de vigilance {anneeActive}</h2>
          <p className="bilan-note">Règles explicites : écart d&apos;au moins 30 % à la moyenne métropolitaine par habitant (communes de plus de 3 000 hab.).</p>
          {vigilance.length === 0
            ? <p className="state-msg">{acc.loading ? 'Calcul en cours…' : 'Aucun signal fort cette année.'}</p>
            : (
              <ul>
                {vigilance.filter((v) => !commune || v.commune === commune).map((v, i) => (
                  <li key={`${v.commune}-${v.theme}-${i}`} className={`vig vig-${v.priorite}`}>
                    <button type="button" className="vig-commune" onClick={() => toggleCommune(v.commune)}>{v.commune}</button>
                    <span className={`vig-badge vig-${v.theme}`}>{THEMES[v.theme]}</span>
                    <p>{v.constat}</p>
                    <p className="vig-piste">→ {v.piste}</p>
                  </li>
                ))}
              </ul>
            )}
        </aside>
      </section>

      <div className="dashboard-bottom">
        <Suspense fallback={<p className="state-msg">Chargement des graphiques…</p>}>
          <BilanCharts
            rows={rows}
            annee={anneeActive}
            evolutionModes={evolutionModes}
            evolutionVitesse={evolutionVitesse}
            hasOffre={!!offre}
            loading={acc.loading && !acc.accidents.length}
            date={majAcc}
            dateOffre={majOffre}
            onSelectCommune={toggleCommune}
          />
        </Suspense>
      </div>
    </div>
  )
}

const THEMES = { velo: 'Vélo', pieton: 'Piétons', tc: 'Transports en commun', securite: 'Sécurité', vitesse: 'Vitesse' }
