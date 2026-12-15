import ChartCard from '../dashboard/components/ChartCard'
import DataTable from '../dashboard/components/DataTable'
import StackedBarChart from '../dashboard/StackedBarChart'
import HorizontalBarChart from '../dashboard/HorizontalBarChart'
import ScatterCorrelationChart from '../dashboard/ScatterCorrelationChart'
import { MODE_LABELS } from '../metrics/accidents'
import VitesseChart from './VitesseChart'

const SRC_ACC = 'Accidents corporels (BAAC, ONISR, data.gouv.fr)'
const SRC_CPT = 'Comptages routiers ponctuels (PC_CAPTE_PONCT_P, DataHub Bordeaux Métropole)'
const nf = (d = 0) => (v) => (v == null ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d }))
const COLORS = { pieton: '#7C3AED', velo: '#2C8C5C', edp: '#0EA5B6', '2rm': '#EA580C', vl: '#1E3A5F', autre: '#9CA3AF' }

export default function BilanCharts({ rows, annee, evolutionModes, evolutionVitesse, hasOffre, loading, date, dateOffre, onSelectCommune }) {
  const st = (d) => (loading ? 'chargement' : d.length ? 'pret' : 'vide')
  const accidents10k = rows.filter((r) => r.population >= 3000 && r.accidents > 0)
    .map((r) => ({ commune: r.commune, value: r.accidentsAn10k })).sort((a, b) => b.value - a.value).slice(0, 15)
  const veloScatter = hasOffre
    ? rows.filter((r) => r.population >= 3000 && r.kmCyclables10k != null).map((r) => ({ label: r.commune, x: r.kmCyclables10k, y: r.victimesVeloAn10k ?? 0 }))
    : []
  const vitesses = rows.filter((r) => r.comptages >= 3 && r.v85Mediane != null)
    .map((r) => ({ commune: r.commune, value: r.v85Mediane })).sort((a, b) => b.value - a.value)
  const hasVitesse = evolutionVitesse.some((e) => e.v85Mediane != null)

  return (
    <div className="chart-grid">
      <ChartCard date={date} wide
        title="📈 Victimes de la route par mode de déplacement, année par année"
        status={st(evolutionModes.filter((e) => Object.values(e).some((v) => typeof v === 'number' && v > 0 && v < 3000)))}
        formula="Tendance à suivre pour orienter les aménagements : une hausse des victimes à vélo ou en trottinette appelle des itinéraires séparés, une hausse chez les piétons un apaisement des vitesses."
        sources={SRC_ACC}
      >
        <StackedBarChart data={evolutionModes} labelKey="annee"
          series={['pieton', 'velo', 'edp', '2rm', 'vl', 'autre'].map((k) => ({ key: k, label: MODE_LABELS[k], color: COLORS[k] }))} />
      </ChartCard>

      <ChartCard date={date}
        title={`🏙️ Accidents pour 10 000 habitants (${annee ?? ''})`}
        status={st(accidents10k)}
        tex={String.raw`\tau_c = \dfrac{N_c}{P_c} \times 10\,000`}
        vars={[['N_c', "accidents corporels de l'année dans la commune c"], ['P_c', 'population municipale (INSEE)']]}
        formula="Rapporter à la population permet de comparer Bordeaux et les petites communes. Communes de moins de 3 000 hab. exclues (ratios instables). Clic = sélection sur la carte."
        sources={`${SRC_ACC} ; population INSEE`}
      >
        <HorizontalBarChart data={accidents10k} labelKey="commune" valueKey="value" color="#B91C1C" valueLabel="accidents / 10 000 hab." formatter={nf(1)} onSelect={onSelectCommune} />
      </ChartCard>

      <ChartCard date={dateOffre}
        title={`🚲 Réseau cyclable vs victimes à vélo (${annee ?? ''})`}
        status={hasOffre ? st(veloScatter) : 'erreur'}
        formula="Chaque point est une commune. En haut à gauche : peu d'aménagements cyclables et beaucoup de victimes à vélo, priorité d'aménagement. Réseau cyclable : état actuel."
        sources={`${SRC_ACC} ; aménagements cyclables (FV_TRVEL_L)`}
      >
        <ScatterCorrelationChart data={veloScatter} xLabel="km cyclables / 10 000 hab." yLabel="victimes vélo / 10 000 hab." color="#2C8C5C" onSelect={onSelectCommune} />
      </ChartCard>

      <ChartCard wide date={dateOffre}
        title="🚗 Vitesses et trafic mesurés, année par année"
        status={hasOffre ? (hasVitesse ? 'pret' : 'vide') : 'erreur'}
        formula="V85 : vitesse sous laquelle roulent 85 % des véhicules légers, indicateur de référence pour la sécurité. Les campagnes de comptage ne portent pas sur les mêmes rues chaque année : à lire comme une tendance."
        sources={SRC_CPT}
      >
        <VitesseChart data={evolutionVitesse} />
      </ChartCard>

      <ChartCard date={dateOffre}
        title={`⏱️ Vitesse V85 médiane par commune (${annee ?? ''})`}
        status={hasOffre ? st(vitesses) : 'erreur'}
        formula="Médiane des V85 des comptages de l'année dans la commune (3 comptages minimum). Au-dessus de 50 km/h en ville : la gravité des chocs augmente fortement."
        sources={SRC_CPT}
      >
        <HorizontalBarChart data={vitesses} labelKey="commune" valueKey="value" color="#EA580C" valueLabel="km/h" formatter={nf(1)} onSelect={onSelectCommune} />
      </ChartCard>

      <ChartCard date={date} wide
        title={`📋 Bilan par commune (${annee ?? ''})`}
        status={st(rows)}
        formula="Offre de transport : état actuel des inventaires DataHub. Accidents et vitesses : année sélectionnée. Export CSV pour vos notes et présentations."
        sources={`${SRC_ACC} ; ${SRC_CPT} ; arrêts, aménagements cyclables, VCub, parkings, IRVE (DataHub) ; population INSEE`}
      >
        <DataTable
          rows={rows}
          filename={`bilan-routier-communes-${annee}.csv`}
          defaultSort={{ key: 'accidentsAn10k', dir: 'desc' }}
          onSelectZone={onSelectCommune}
          columns={[
            { key: 'commune', label: 'Commune', zone: true },
            { key: 'population', label: 'Population', align: 'right', format: nf() },
            { key: 'densite', label: 'Hab./km²', align: 'right', format: nf() },
            { key: 'accidents', label: 'Accidents', align: 'right' },
            { key: 'accidentsAn10k', label: 'Acc. / 10k hab.', heat: true, align: 'right', format: nf(1) },
            { key: 'tues', label: 'Tués', align: 'right' },
            { key: 'partVulnerables', label: '% victimes vulnérables', align: 'right', format: (v) => (v == null ? '—' : `${v} %`) },
            { key: 'v85Mediane', label: 'V85 médiane', heat: true, align: 'right', format: nf(1) },
            { key: 'kmCyclables10k', label: 'Km cycl. / 10k hab.', heat: true, align: 'right', format: nf(1) },
            { key: 'arretsKm2', label: 'Arrêts TC / km²', heat: true, align: 'right', format: nf(1) },
            { key: 'placesVcub10k', label: 'Places VCub / 10k', align: 'right', format: nf(1) },
            { key: 'placesParking10k', label: 'Parking / 10k', align: 'right', format: nf() },
            { key: 'pointsCharge10k', label: 'Bornes / 10k', align: 'right', format: nf(1) },
          ]}
        />
      </ChartCard>
    </div>
  )
}
