import { useMemo } from 'react'
import ChartCard from '../dashboard/components/ChartCard'
import DataTable from '../dashboard/components/DataTable'
import StackedBarChart from '../dashboard/StackedBarChart'
import HistogramChart from '../dashboard/HistogramChart'
import DonutChart from '../dashboard/DonutChart'
import HeatmapJourHeure from './HeatmapJourHeure'
import {
  parAnnee, parCommune, victimesParMode, parHeure, parMois, matriceJourHeure,
  parLuminosite, parGravite, accidentsMortels, GRAVITE_COLORS, GRAVITE_LABELS, LUM_LABELS,
} from '../metrics/accidents'

const SOURCE = 'Bases annuelles des accidents corporels (BAAC), ONISR / ministère de l\'Intérieur, data.gouv.fr'
const SERIES_GRAVITE = [
  { key: 'leger', label: 'Léger', color: GRAVITE_COLORS.leger },
  { key: 'grave', label: 'Grave', color: GRAVITE_COLORS.grave },
  { key: 'mortel', label: 'Mortel', color: GRAVITE_COLORS.mortel },
]

export default function AccidentsCharts({ visibles, horsAnnee, annees, anneeActive, loading, date = null, onSelectCommune }) {
  const evolution = useMemo(() => parAnnee(horsAnnee, annees), [horsAnnee, annees])
  const communes = useMemo(() => parCommune(visibles, 15).map((c) => ({
    ...c,
    // série « accidents » décomposée pour l'empilement par gravité
    mortel: visibles.filter((a) => a.commune === c.commune && a.gravite === 'mortel').length,
    grave: visibles.filter((a) => a.commune === c.commune && a.gravite === 'grave').length,
    leger: visibles.filter((a) => a.commune === c.commune && a.gravite === 'leger').length,
  })), [visibles])
  const modes = useMemo(() => victimesParMode(visibles), [visibles])
  const heures = useMemo(() => parHeure(visibles), [visibles])
  const mois = useMemo(() => parMois(visibles), [visibles])
  const matrice = useMemo(() => matriceJourHeure(visibles), [visibles])
  const lum = useMemo(() => parLuminosite(visibles), [visibles])
  const grav = useMemo(() => parGravite(visibles), [visibles])
  const mortels = useMemo(() => accidentsMortels(visibles), [visibles])

  const periode = anneeActive ?? `${annees[0] ?? ''}–${annees[annees.length - 1] ?? ''}`
  const st = (d) => (loading ? 'chargement' : d.length ? 'pret' : 'vide')

  return (
    <div className="chart-grid">
      <ChartCard date={date}
        title="📈 Évolution annuelle des accidents corporels"
        status={st(evolution.filter((e) => e.total))}
        tex={String.raw`N(a) = N_{\text{mortel}}(a) + N_{\text{grave}}(a) + N_{\text{léger}}(a)`}
        vars={[['N_{\\text{mortel}}', 'accidents avec au moins un tué'], ['N_{\\text{grave}}', 'sans tué, au moins un blessé hospitalisé']]}
        formula="Chaque accident est classé selon sa victime la plus grave. Les filtres commune, usager et gravité s'appliquent ; pas le filtre d'année."
        sources={SOURCE}
        wide
      >
        <StackedBarChart data={evolution} labelKey="annee" series={SERIES_GRAVITE} />
      </ChartCard>

      <ChartCard date={date}
        title={`🏙️ Accidents par commune (${periode})`}
        status={st(communes)}
        formula="Top 15. Cliquer une barre filtre la carte et tous les graphiques sur la commune."
        sources={SOURCE}
      >
        <StackedBarChart data={communes} labelKey="commune" series={SERIES_GRAVITE} horizontal onSelect={onSelectCommune} />
      </ChartCard>

      <ChartCard date={date}
        title={`🚶 Victimes par mode de déplacement (${periode})`}
        status={st(modes)}
        formula="Mode de la victime : piéton, ou catégorie du véhicule qu'elle occupait (vélo et VAE regroupés, EDP = trottinettes et engins de déplacement personnel)."
        sources={SOURCE}
      >
        <StackedBarChart
          data={modes}
          labelKey="label"
          horizontal
          series={[
            { key: 'leger', label: 'Blessé léger', color: GRAVITE_COLORS.leger },
            { key: 'hospitalise', label: 'Hospitalisé', color: GRAVITE_COLORS.grave },
            { key: 'tue', label: 'Tué', color: GRAVITE_COLORS.mortel },
          ]}
        />
      </ChartCard>

      <ChartCard date={date} title={`🩹 Gravité des accidents (${periode})`} status={st(grav)} sources={SOURCE}
        formula="Mortel : au moins un tué (décès dans les 30 jours). Grave : au moins un blessé hospitalisé plus de 24 h.">
        <DonutChart data={grav} colors={GRAVITE_COLORS} labels={GRAVITE_LABELS} unit=" accidents" />
      </ChartCard>

      <ChartCard date={date}
        title={`🕒 Quand ont lieu les accidents ? Jour × heure (${periode})`}
        status={st(visibles)}
        formula="Nombre d'accidents par créneau d'une heure et jour de la semaine. Plus la case est foncée, plus il y en a."
        sources={SOURCE}
        wide
      >
        <HeatmapJourHeure rows={matrice} />
      </ChartCard>

      <ChartCard date={date} title={`⏱️ Accidents par heure (${periode})`} status={st(visibles)} sources={SOURCE}>
        <HistogramChart data={heures} xLabel="" unitLabel="accidents" colorOf={(b) => (b.lo >= 7 && b.lo <= 9) || (b.lo >= 17 && b.lo <= 19) ? '#B91C1C' : '#EA580C'} />
      </ChartCard>

      <ChartCard date={date} title={`📅 Accidents par mois (${periode})`} status={st(visibles)} sources={SOURCE}>
        <HistogramChart data={mois} xLabel="" unitLabel="accidents" color="#1E3A5F" />
      </ChartCard>

      <ChartCard date={date} title={`🌙 Conditions de luminosité (${periode})`} status={st(lum)} sources={SOURCE}>
        <DonutChart data={lum} colors={{ jour: '#F2B705', aube: '#C0772A', nuit: '#1E3A5F', inconnu: '#9CA3AF' }} labels={LUM_LABELS} unit=" accidents" />
      </ChartCard>

      <ChartCard date={date}
        title={`📋 Accidents mortels (${periode})`}
        status={st(mortels)}
        formula="Liste triée du plus récent au plus ancien. Cliquer une commune filtre la page."
        sources={SOURCE}
        wide
      >
        <DataTable
          rows={mortels}
          filename={`accidents-mortels-${periode}.csv`}
          defaultSort={{ key: 'date', dir: 'desc' }}
          onSelectZone={onSelectCommune}
          columns={[
            { key: 'date', label: 'Date', format: (v) => new Date(`${v}T12:00:00`).toLocaleDateString('fr-FR') },
            { key: 'heure', label: 'Heure', align: 'right', format: (v) => (v == null ? '—' : `${v} h`) },
            { key: 'commune', label: 'Commune', zone: true },
            { key: 'tues', label: 'Tués', align: 'right' },
            { key: 'blesses', label: 'Blessés', align: 'right' },
            { key: 'modes', label: 'Usagers impliqués' },
            { key: 'lum', label: 'Luminosité' },
          ]}
        />
      </ChartCard>
    </div>
  )
}
