import { useMemo, useCallback, lazy, Suspense } from 'react'
import { entriesForCategory } from '../categories/categories'
import { DashboardProvider, useDashboard } from './DashboardContext'
import { useDatasets } from './useDatasets'
import { useContours } from './useContours'
import { featureLengthKm } from './geo'
import { selectDatasets, filterFeatures } from './filtering'
import { latestDatasetDate, oldestDate, newestDate } from './freshness'
import FreshnessBar from './FreshnessBar'
import { refreshFor } from '../datasets/refresh'
import AppHeader from '../layout/AppHeader'
import FilterRail from './FilterRail'
import KpiRow from './KpiRow'
import {
  parkingRows as toParkingRows, vcubRows as toVcubRows, occupationParCommune,
  syntheseParkings, syntheseVcub, evenementsEnCours, statsParCommune, repartition, evenementRows,
} from '../metrics/indicators'
import { pearson, regressionLineaire, histogramme } from '../metrics/formulas'
import DashboardMap from './DashboardMap'
import LayerLegend from './LayerLegend'
import Timeline from './Timeline'
import './dashboard.css'

// Recharts (~40 % du bundle) chargé à part : la carte et les filtres
// s'affichent sans attendre la librairie de graphiques.
const ChartGrid = lazy(() => import('./ChartGrid'))

// Période conservée : 2020 → 2026 (demande utilisateur du 15/12/2026).
const TIMELINE_MIN = 2020
const TIMELINE_MAX = 2026
const NO_FEATURES = []
const ETAT_VCUB = { ok: 'Disponible', vide: 'Vide', pleine: 'Pleine', 'hors-service': 'Hors service' }
const TENSION_LABELS = { fluide: 'Fluide', tendu: 'Tendu', sature: 'Saturé', inconnu: 'Inconnu' }
const fmtInt = (v) => (v == null ? '—' : Math.round(v).toLocaleString('fr-FR'))
const fmtPct = (v) => (v == null ? '—' : `${v.toFixed(0)} %`)
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('fr-FR') : '—')
// Nombre au format LaTeX français : espace fine des milliers, virgule décimale.
const texNum = (v, d = 0) => (v == null || !Number.isFinite(v) ? '?'
  : v.toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, '\\,').replace('.', '{,}'))

// Jeux nécessaires à chaque indicateur : un KPI, une formule, un graphique ou
// une colonne n'apparaît que si la rubrique ouverte charge au moins un de ses
// jeux (on n'affiche pas « Parkings saturés » dans la rubrique Vélo).
const KPI_NEEDS = {
  'Occupation des parkings': ['parkings-hors-voirie'],
  'Places libres en ouvrage': ['parkings-hors-voirie'],
  'Parkings saturés': ['parkings-hors-voirie'],
  'Vélos VCub disponibles': ['vcub-stations'],
  'Disponibilité VCub': ['vcub-stations'],
  'Stations vides ou pleines': ['vcub-stations'],
  'Événements de circulation en cours': ['evenements-circulation'],
}
const FORMULA_NEEDS = {
  'Taux d\'occupation pondéré': ['parkings-hors-voirie'],
  'Niveau de tension': ['parkings-hors-voirie'],
  'Corrélation capacité ↔ occupation': ['parkings-hors-voirie'],
  'Disponibilité VCub': ['vcub-stations'],
  'Déséquilibre du réseau VCub': ['vcub-stations'],
  'Corrélation aménagements cyclables ↔ trafic vélo': ['amenagements-cyclables'],
  'Longueur d\'un tronçon (haversine)': ['couloirs-bus', 'amenagements-cyclables'],
}
const CHART_NEEDS = {
  'vcub-par-commune': ['vcub-stations'],
  'velo-traffic-par-zone': ['capteurs-velo'],
  'irve-par-commune': ['irve-bornes', 'irve-stations'],
  'bus-km-par-commune': ['couloirs-bus'],
  'amenagements-km-par-commune': ['amenagements-cyclables'],
  'amenagements-par-annee': ['amenagements-cyclables'],
  'table-vcub': ['vcub-stations'],
  'occupation-par-commune': ['parkings-hors-voirie'],
  'parking-occupancy': ['parkings-hors-voirie'],
  'capacite-par-commune': ['parkings-hors-voirie'],
  'top-parkings': ['parkings-hors-voirie'],
  'table-parkings': ['parkings-hors-voirie'],
  'vcub-etats': ['vcub-stations'],
  'vcub-histo': ['vcub-stations'],
  'table-evenements': ['evenements-circulation'],
  'parking-tensions': ['parkings-hors-voirie'],
  'parking-histo': ['parkings-hors-voirie'],
}
const COLUMN_NEEDS = {
  arrets: ['arrets-tbm'], arretsKm2: ['arrets-tbm'],
  kmCyclables: ['amenagements-cyclables'], kmCyclablesKm2: ['amenagements-cyclables'],
  stationsVcub: ['vcub-stations'], velos: ['vcub-stations'],
  irve: ['irve-bornes'], irveKm2: ['irve-bornes'],
  passagesVelo: ['capteurs-velo'],
  parkings: ['parkings-hors-voirie'], capacite: ['parkings-hors-voirie'], capaciteKm2: ['parkings-hors-voirie'], taux: ['parkings-hors-voirie'],
  pmr: ['places-pmr'], pmrKm2: ['places-pmr'],
  arceaux: ['arceaux-velo'], arceauxKm2: ['arceaux-velo'],
  deuxRoues: ['emplacements-2roues'], parcsVelo: ['parcs-velo'],
}

function DashboardInner({ category }) {
  const { state, dispatch } = useDashboard()
  // profil : jeu d'indicateurs historique repris par la rubrique.
  const domaine = category.profil
  const entries = useMemo(() => entriesForCategory(category), [category])
  const has = useMemo(() => {
    const ids = new Set(entries.map((e) => e.id))
    return (needs) => !needs || needs.some((id) => ids.has(id))
  }, [entries])
  const datasetStates = useDatasets(entries, state.filters.disabledIds)
  const { zoneNames, areas, resolver: zoneResolver } = useContours()

  // Étape 1 : filtres dataset (catégorie + mode + temporel).
  const activeEntries = useMemo(
    () => selectDatasets(entries, state.filters),
    [entries, state.filters],
  )

  // Étape 2 : filtre géographique + temporel → features par jeu (uniquement les jeux 'pret').
  const activeLayers = useMemo(() => {
    return activeEntries
      .map((entry) => {
        const ds = datasetStates[entry.id]
        if (!ds || ds.status !== 'pret') return null
        // observationField : seul un sous-ensemble de jeux ont une date « événement »
        // par feature (ex. accidents) ; pour l'inventaire on n'applique pas le filtre
        // temporel feature-à-feature pour ne pas vider la carte par effet de bord.
        const features = filterFeatures(ds.dataset.features, state.filters, zoneResolver, entry.observationField || null)
        return { id: entry.id, libelle: entry.libelle, entry, dataset: ds.dataset, features }
      })
      .filter(Boolean)
  }, [activeEntries, datasetStates, state.filters, zoneResolver])

  // Dernière mise à jour de chaque jeu chargé : date la plus récente du champ
  // dateField sur tous ses objets (calculée une fois par téléchargement).
  const majByEntry = useMemo(() => {
    const out = {}
    entries.forEach((entry) => {
      const ds = datasetStates[entry.id]
      out[entry.id] = ds?.dataset ? latestDatasetDate(entry, ds.dataset) : null
    })
    return out
  }, [entries, datasetStates])

  // Lignes de légende : tous les jeux du domaine actif, avec leur état courant
  // et la date du jeu (issue du champ dateField si le jeu est chargé).
  const legendItems = useMemo(() => entries.map((entry) => {
    const ds = datasetStates[entry.id]
    const status = ds?.status ?? 'chargement'
    const layer = activeLayers.find((l) => l.id === entry.id)
    const count = layer ? layer.features.length : (ds?.dataset?.features?.length ?? 0)
    const date = majByEntry[entry.id] ?? null
    const degraded = ds?.degraded === true
    return { id: entry.id, libelle: entry.libelle, entry, status, count, date, degraded }
  }), [entries, datasetStates, activeLayers, majByEntry])

  // Options des filtres + compteurs par jeu (issus des couches actives).
  const filterOptions = useMemo(() => {
    const modes = [...new Set(entries.flatMap((e) => e.mode))].sort()
    const annees = [...new Set(entries.map((e) => e.millesime).filter((m) => m != null))].sort()
    const zones = zoneNames // alimenté par les contours administratifs (FV_COMMU_S)
    const entryCounts = {}
    activeLayers.forEach((l) => {
      entryCounts[l.id] = (entryCounts[l.id] || 0) + l.features.length
    })
    return { entries, entryCounts, modes, annees, zones }
  }, [entries, activeLayers, zoneNames])

  // KPIs : indicateurs synthétiques pour ce domaine.
  const stats = useMemo(() => {
    const loaded = Object.values(datasetStates).filter((d) => d.status === 'pret').length
    const errored = Object.values(datasetStates).filter((d) => d.status === 'erreur').length
    const inactive = Object.values(datasetStates).filter((d) => d.status === 'inactif').length
    const features = activeLayers.reduce((n, l) => n + l.features.length, 0)
    return { loaded, errored, features, total: entries.length - inactive, inactive, visible: activeLayers.length }
  }, [datasetStates, activeLayers, entries.length])

  // Répartition par mode (pour le diagramme circulaire).
  const modeDistribution = useMemo(() => {
    const acc = {}
    activeLayers.forEach((l) => {
      // si un jeu déclare plusieurs modes, on répartit également ses features.
      const ms = l.entry.mode || []
      if (!ms.length) return
      const share = l.features.length / ms.length
      ms.forEach((m) => { acc[m] = (acc[m] || 0) + share })
    })
    return Object.entries(acc).map(([mode, count]) => ({ mode, count: Math.round(count) })).filter((d) => d.count > 0)
  }, [activeLayers])

  // Top 10 jeux par volume.
  const topDatasets = useMemo(() => {
    return activeLayers
      .map((l) => ({ libelle: l.libelle, count: l.features.length }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
  }, [activeLayers])

  // Densité d'aménagements cyclables par commune (en km).
  const cyclingKmByCommune = useMemo(() => {
    const layer = activeLayers.find((l) => l.id === 'amenagements-cyclables')
    if (!layer || !zoneNames.length) return []
    const acc = {}
    layer.features.forEach((f) => {
      const km = featureLengthKm(f)
      if (km === 0) return
      // Si la feature a déjà une commune en propriété, on l'utilise ; sinon resolver.
      const commune = f.properties?.commune || zoneResolver(f)
      if (!commune) return
      acc[commune] = (acc[commune] || 0) + km
    })
    return Object.entries(acc)
      .map(([commune, km]) => ({ commune, km: +km.toFixed(2) }))
      .sort((a, b) => b.km - a.km)
      .slice(0, 15)
  }, [activeLayers, zoneResolver, zoneNames.length])

  // Top parkings individuels par capacité.
  const topParkings = useMemo(() => {
    const layer = activeLayers.find((l) => l.id === 'parkings-hors-voirie')
    if (!layer || !layer.features.length) return []
    return layer.features
      .map((f) => ({
        nom: f.properties?.nom || f.properties?.ident || '—',
        capacity: Number(f.properties?.np_total) || 0,
      }))
      .filter((d) => d.capacity > 0)
      .sort((a, b) => b.capacity - a.capacity)
      .slice(0, 15)
  }, [activeLayers])

  // Capacité de stationnement par commune (top 15) — somme de np_total / np_pmr / np_2rmot / np_veltot.
  const parkingCapacityByCommune = useMemo(() => {
    const layer = activeLayers.find((l) => l.id === 'parkings-hors-voirie')
    if (!layer || !layer.features.length || !zoneNames.length) return []
    const acc = {}
    layer.features.forEach((f) => {
      const commune = zoneResolver(f)
      if (!commune) return
      const p = f.properties || {}
      const total = Number(p.np_total) || 0
      const pmr = Number(p.np_pmr) || 0
      const motot = Number(p.np_2rmot) || 0
      const velo = Number(p.np_veltot) || 0
      const standard = Math.max(0, total - pmr - motot - velo)
      if (!acc[commune]) acc[commune] = { commune, standard: 0, pmr: 0, motot: 0, velo: 0, total: 0 }
      acc[commune].standard += standard
      acc[commune].pmr += pmr
      acc[commune].motot += motot
      acc[commune].velo += velo
      acc[commune].total += total
    })
    return Object.values(acc)
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 15)
  }, [activeLayers, zoneResolver, zoneNames.length])

  // Bornes IRVE par commune (sommer bornes + stations).
  const irveByCommune = useMemo(() => {
    const layers = activeLayers.filter((l) => l.id === 'irve-bornes' || l.id === 'irve-stations')
    if (!layers.length || !zoneNames.length) return []
    const acc = {}
    layers.forEach((l) => l.features.forEach((f) => {
      const c = zoneResolver(f)
      if (c) acc[c] = (acc[c] || 0) + 1
    }))
    return Object.entries(acc)
      .map(([commune, count]) => ({ commune, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15)
  }, [activeLayers, zoneResolver, zoneNames.length])

  // Km de couloirs de bus par commune.
  const busKmByCommune = useMemo(() => {
    const layer = activeLayers.find((l) => l.id === 'couloirs-bus')
    if (!layer || !zoneNames.length) return []
    const acc = {}
    layer.features.forEach((f) => {
      const km = featureLengthKm(f)
      if (km === 0) return
      const c = zoneResolver(f)
      if (!c) return
      acc[c] = (acc[c] || 0) + km
    })
    return Object.entries(acc)
      .map(([commune, km]) => ({ commune, km: +km.toFixed(2) }))
      .sort((a, b) => b.km - a.km)
      .slice(0, 15)
  }, [activeLayers, zoneResolver, zoneNames.length])

  // Évolution des aménagements cyclables par année d'installation.
  const cyclingByYear = useMemo(() => {
    const layer = activeLayers.find((l) => l.id === 'amenagements-cyclables')
    if (!layer) return []
    const acc = {}
    layer.features.forEach((f) => {
      const an = +f.properties?.annee
      if (!an || an < 1990 || an > 2030) return
      acc[an] = (acc[an] || 0) + 1
    })
    return Object.entries(acc)
      .map(([an, count]) => ({ an: +an, count }))
      .sort((a, b) => a.an - b.an)
  }, [activeLayers])

  // Features par commune (top 12) — point-dans-polygone sur les contours.
  const featuresByZone = useMemo(() => {
    if (!zoneNames.length) return []
    const acc = {}
    activeLayers.forEach((layer) => {
      layer.features.forEach((f) => {
        const z = zoneResolver(f)
        if (z) acc[z] = (acc[z] || 0) + 1
      })
    })
    return Object.entries(acc)
      .map(([zone, count]) => ({ zone, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
  }, [activeLayers, zoneResolver, zoneNames.length])

  // Lignes parkings et stations VCub (base des KPI, graphiques et tableaux).
  const layerFeatures = (id) => activeLayers.find((l) => l.id === id)?.features ?? NO_FEATURES
  const parkingFeatures = layerFeatures('parkings-hors-voirie')
  const vcubFeatures = layerFeatures('vcub-stations')
  const evenementFeatures = layerFeatures('evenements-circulation')
  const parkings = useMemo(() => toParkingRows(parkingFeatures, zoneResolver), [parkingFeatures, zoneResolver])
  const stationsVcub = useMemo(() => toVcubRows(vcubFeatures, zoneResolver), [vcubFeatures, zoneResolver])
  const occupationCommunes = useMemo(() => occupationParCommune(parkings).slice(0, 15), [parkings])
  const synthParkings = useMemo(() => syntheseParkings(parkings), [parkings])
  const synthVcub = useMemo(() => syntheseVcub(stationsVcub), [stationsVcub])
  const nbEvenements = useMemo(() => evenementsEnCours(evenementFeatures), [evenementFeatures])

  // Top 20 des parkings les plus occupés (taux connu).
  const parkingOccupancy = useMemo(() => parkings
    .filter((r) => r.taux != null)
    .map((r) => ({ nom: r.nom, libres: r.libres, total: r.capacite, occupancy: r.taux }))
    .sort((a, b) => b.occupancy - a.occupancy)
    .slice(0, 20), [parkings])

  // Trafic vélo en temps réel par zone (comptage_5m depuis PC_CAPTV_P)
  const bikeTrafficByZone = useMemo(() => {
    const layer = activeLayers.find((l) => l.id === 'capteurs-velo')
    if (!layer || !zoneNames.length) return []
    const acc = {}
    layer.features.forEach((f) => {
      const zone = f.properties?.zone || zoneResolver(f)
      if (!zone) return
      const count = Number(f.properties?.comptage_5m) || 0
      acc[zone] = (acc[zone] || 0) + count
    })
    return Object.entries(acc)
      .map(([zone, count]) => ({ zone, count }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 15)
  }, [activeLayers, zoneResolver, zoneNames.length])

  // KPI orientés usager : ce qu'on cherche en déplacement, avec la formule
  // affichée sous chaque valeur. L'état des sources reste en dernier.
  const kpis = useMemo(() => {
    const items = []
    if (domaine === 'stationnement') {
      items.push(
        {
          label: 'Occupation des parkings',
          value: fmtPct(synthParkings.taux),
          tone: synthParkings.n ? synthParkings.tension : undefined,
          formula: `Σ(C − L) / ΣC sur ${synthParkings.n} parkings`,
        },
        { label: 'Places libres en ouvrage', value: fmtInt(synthParkings.libres), formula: `sur ${fmtInt(synthParkings.capacite)} places` },
        {
          label: 'Parkings saturés',
          value: synthParkings.n ? `${synthParkings.satures} / ${synthParkings.n}` : '—',
          tone: synthParkings.satures > 0 ? 'sature' : undefined,
          formula: 'taux ≥ 90 %',
        },
      )
    } else {
      items.push(
        { label: 'Vélos VCub disponibles', value: fmtInt(synthVcub.velos), formula: `${fmtInt(synthVcub.placesLibres)} places libres pour les rendre` },
        { label: 'Disponibilité VCub', value: fmtPct(synthVcub.dispo), formula: 'ΣV / Σ(V + P)' },
        {
          label: 'Stations vides ou pleines',
          value: synthVcub.n ? `${synthVcub.critiques} / ${synthVcub.n}` : '—',
          tone: synthVcub.desequilibre == null ? undefined : synthVcub.desequilibre >= 30 ? 'sature' : synthVcub.desequilibre >= 15 ? 'tendu' : 'fluide',
          formula: synthVcub.desequilibre == null ? 'V = 0 ou P = 0' : `${synthVcub.desequilibre.toFixed(0)} % du réseau (V = 0 ou P = 0)`,
        },
        { label: 'Événements de circulation en cours', value: fmtInt(nbEvenements), formula: 'début ≤ maintenant ≤ fin' },
      )
    }
    items.push({
      label: 'Sources chargées',
      value: `${stats.loaded} / ${stats.total}`,
      tone: stats.errored > 0 ? 'tendu' : undefined,
      formula: stats.errored > 0
        ? `${stats.errored} en erreur`
        : `${stats.features.toLocaleString('fr-FR')} objets sur la carte${stats.inactive ? ` · ${stats.inactive} jeux lourds à cocher` : ''}`,
    })
    return items.filter((k) => has(KPI_NEEDS[k.label]))
  }, [domaine, synthParkings, synthVcub, nbEvenements, stats, has])

  // VCub par commune : vélos disponibles vs places libres.
  const vcubByCommune = useMemo(() => {
    const acc = {}
    stationsVcub.forEach((r) => {
      if (r.commune === '—') return
      if (!acc[r.commune]) acc[r.commune] = { commune: r.commune, disponibles: 0, libres: 0, total: 0 }
      acc[r.commune].disponibles += r.velos
      acc[r.commune].libres += r.placesLibres
      acc[r.commune].total += r.capacite
    })
    return Object.values(acc)
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 15)
  }, [stationsVcub])

  const oldest = useMemo(
    () => oldestDate(activeLayers.map((l) => majByEntry[l.id])),
    [activeLayers, majByEntry],
  )
  // Jeu le plus récemment mis à jour à la source + dernier téléchargement.
  const freshness = useMemo(() => {
    const loaded = entries.filter((e) => datasetStates[e.id]?.status === 'pret')
    const newest = newestDate(loaded.map((e) => majByEntry[e.id]))
    const newestEntry = newest ? loaded.find((e) => majByEntry[e.id]?.getTime() === newest.getTime()) : null
    const fetched = loaded.map((e) => datasetStates[e.id]?.fetchedAt).filter(Boolean)
    return {
      newest,
      newestLabel: newestEntry?.libelle ?? null,
      fetchedAt: fetched.length ? new Date(Math.max(...fetched)) : null,
      realtime: loaded.some((e) => refreshFor(e.source?.datahubId).refetchMs),
      loading: entries.some((e) => datasetStates[e.id]?.status === 'chargement'),
    }
  }, [entries, datasetStates, majByEntry])

  // Date de mise à jour d'un jeu précis (par id) — pour afficher la fraîcheur
  // dans le diagramme qui dépend de ce jeu en particulier.
  const dateOf = useMemo(() => (id) => majByEntry[id] ?? null, [majByEntry])

  // ---------- Croisements par commune, distributions, corrélations ----------
  const featuresOf = (id) => activeLayers.find((l) => l.id === id)?.features ?? NO_FEATURES
  const communeRows = useMemo(() => {
    if (!Object.keys(areas).length) return []
    if (domaine === 'mobilite') {
      return statsParCommune({
        arrets: featuresOf('arrets-tbm'),
        cycl: featuresOf('amenagements-cyclables'),
        vcub: featuresOf('vcub-stations'),
        irve: featuresOf('irve-bornes'),
        capt: featuresOf('capteurs-velo'),
      }, zoneResolver, areas, [
        { key: 'arrets', layer: 'arrets' },
        { key: 'kmCyclables', layer: 'cycl', value: featureLengthKm, decimals: 1 },
        { key: 'stationsVcub', layer: 'vcub' },
        { key: 'velos', layer: 'vcub', value: (f) => Math.max(0, Number(f.properties?.nbvelos) || 0) },
        { key: 'irve', layer: 'irve' },
        { key: 'passagesVelo', layer: 'capt', value: (f) => Number(f.properties?.comptage_5m) || 0 },
      ])
    }
    const rows = statsParCommune({
      parkings: featuresOf('parkings-hors-voirie'),
      pmr: featuresOf('places-pmr'),
      arceaux: featuresOf('arceaux-velo'),
      deuxRoues: featuresOf('emplacements-2roues'),
      parcsVelo: featuresOf('parcs-velo'),
    }, zoneResolver, areas, [
      { key: 'parkings', layer: 'parkings' },
      { key: 'capacite', layer: 'parkings', value: (f) => Number(f.properties?.total) || 0 },
      { key: 'pmr', layer: 'pmr' },
      { key: 'arceaux', layer: 'arceaux' },
      { key: 'deuxRoues', layer: 'deuxRoues' },
      { key: 'parcsVelo', layer: 'parcsVelo' },
    ])
    const occ = Object.fromEntries(occupationParCommune(parkings).map((r) => [r.commune, r.occupancy]))
    return rows.map((r) => ({ ...r, taux: occ[r.commune] ?? null }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- featuresOf lit activeLayers
  }, [domaine, activeLayers, areas, zoneResolver, parkings])

  const correlation = useMemo(() => {
    const pts = domaine === 'mobilite'
      ? communeRows.filter((r) => r.kmCyclables > 0 && r.passagesVelo > 0)
        .map((r) => ({ label: r.commune, x: r.kmCyclables, y: r.passagesVelo }))
      : parkings.filter((r) => r.taux != null).map((r) => ({ label: r.nom, x: r.capacite, y: r.taux }))
    const r = pearson(pts.map((p) => p.x), pts.map((p) => p.y))
    const reg = regressionLineaire(pts.map((p) => p.x), pts.map((p) => p.y))
    return { pts, r, reg }
  }, [domaine, communeRows, parkings])

  const vcubEtats = useMemo(() => repartition(stationsVcub, 'etat', ['ok', 'vide', 'pleine', 'hors-service']), [stationsVcub])
  const vcubHisto = useMemo(() => histogramme(stationsVcub.map((r) => r.dispo), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], (lo, hi) => `${lo}–${hi}`), [stationsVcub])
  const parkingTensions = useMemo(() => repartition(parkings, 'tension', ['fluide', 'tendu', 'sature', 'inconnu']), [parkings])
  const parkingHisto = useMemo(() => histogramme(parkings.map((r) => r.taux), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], (lo, hi) => `${lo}–${hi}`), [parkings])
  const evenements = useMemo(() => evenementRows(featuresOf('evenements-circulation'), zoneResolver),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- featuresOf lit activeLayers
    [activeLayers, zoneResolver])

  // Récapitulatif des formules avec les valeurs du moment.
  const formulaItems = useMemo(() => {
    const corr = correlation.r == null ? null
      : String.raw`r = ${texNum(correlation.r, 2)} \quad R^2 = ${texNum(correlation.reg?.r2 ?? 0, 2)} \quad y = ${texNum(correlation.reg?.a ?? 0, 2)}\,x ${(correlation.reg?.b ?? 0) < 0 ? '-' : '+'} ${texNum(Math.abs(correlation.reg?.b ?? 0), 1)} \quad (n = ${correlation.pts.length})`
    const pearsonTex = String.raw`r = \dfrac{\sum_i (x_i - \bar x)(y_i - \bar y)}{\sqrt{\sum_i (x_i - \bar x)^2 \, \sum_i (y_i - \bar y)^2}}`
    const densiteTex = String.raw`\rho_c = \dfrac{n_c}{S_c}, \qquad S_c = \tfrac{1}{2} \left| \sum_{k} (x_k y_{k+1} - x_{k+1} y_k) \right|`
    if (domaine === 'stationnement') {
      const s = synthParkings
      return [
        {
          titre: 'Taux d\'occupation pondéré',
          tex: String.raw`\bar{\tau} = \dfrac{\sum_i (C_i - L_i)}{\sum_i C_i} \times 100`,
          calc: s.n ? String.raw`\bar{\tau} = \dfrac{${texNum(s.capacite)} - ${texNum(s.libres)}}{${texNum(s.capacite)}} \times 100 = ${texNum(s.taux, 1)}\ \%` : null,
          note: 'Pondéré par la capacité : un parking de 1 000 places pèse 10 fois plus qu\'un parking de 100.',
        },
        {
          titre: 'Niveau de tension',
          tex: String.raw`\text{tension}(\tau) = \begin{cases} \text{fluide} & \tau < 70 \\ \text{tendu} & 70 \le \tau < 90 \\ \text{saturé} & \tau \ge 90 \end{cases}`,
          calc: s.n ? String.raw`${s.satures} \text{ parking(s) saturé(s) sur } ${s.n}` : null,
        },
        {
          titre: 'Corrélation capacité ↔ occupation',
          tex: pearsonTex,
          calc: corr,
          note: '|r| < 0,3 : lien faible · 0,3–0,7 : modéré · > 0,7 : fort. Une corrélation ne prouve pas une causalité.',
        },
        { titre: 'Densité par commune', tex: densiteTex, note: 'S_c : surface de la commune (km²) calculée sur son contour (formule du lacet en projection locale).' },
      ]
    }
    const v = synthVcub
    return [
      {
        titre: 'Disponibilité VCub',
        tex: String.raw`D = \dfrac{\sum_s V_s}{\sum_s (V_s + P_s)} \times 100`,
        calc: v.n ? String.raw`D = \dfrac{${texNum(v.velos)}}{${texNum(v.velos)} + ${texNum(v.placesLibres)}} \times 100 = ${texNum(v.dispo, 1)}\ \%` : null,
      },
      {
        titre: 'Déséquilibre du réseau VCub',
        tex: String.raw`I = \dfrac{\#\{\, s : V_s = 0 \ \lor\ P_s = 0 \,\}}{N} \times 100`,
        calc: v.n ? String.raw`I = \dfrac{${v.critiques}}{${v.n}} \times 100 = ${texNum(v.desequilibre, 1)}\ \%` : null,
        note: 'Part des stations où l\'on ne peut ni prendre (vide) ni rendre (pleine) un vélo.',
      },
      {
        titre: 'Corrélation aménagements cyclables ↔ trafic vélo',
        tex: pearsonTex,
        calc: corr,
        note: 'x : km d\'aménagements cyclables de la commune, y : passages vélo sur 5 min. |r| > 0,7 : lien fort.',
      },
      { titre: 'Densité par commune', tex: densiteTex, note: 'S_c : surface de la commune (km²) calculée sur son contour.' },
      {
        titre: 'Longueur d\'un tronçon (haversine)',
        tex: String.raw`\ell = \sum_k 2R \arcsin \sqrt{\sin^2 \tfrac{\Delta\varphi_k}{2} + \cos\varphi_k \cos\varphi_{k+1} \sin^2 \tfrac{\Delta\lambda_k}{2}}`,
        note: 'R = 6 371 km. Utilisée pour les km de couloirs de bus et d\'aménagements cyclables.',
      },
    ]
  }, [domaine, synthParkings, synthVcub, correlation])
  const visibleFormulas = useMemo(
    () => formulaItems.filter((f) => has(FORMULA_NEEDS[f.titre])),
    [formulaItems, has],
  )

  const extraCharts = useMemo(() => {
    const st = (data) => (data.length === 0 ? 'vide' : 'pret')
    const corrCard = (title, xLabel, yLabel, sources) => ({
      key: 'correlation',
      title,
      status: correlation.pts.length < 3 ? 'vide' : 'pret',
      type: 'scatter',
      data: correlation.pts,
      byCommune: domaine === 'mobilite',
      tex: String.raw`y = a\,x + b, \quad a = \dfrac{\sum (x_i - \bar x)(y_i - \bar y)}{\sum (x_i - \bar x)^2}`,
      calc: correlation.r == null ? null : String.raw`r = ${texNum(correlation.r, 2)}, \quad R^2 = ${texNum(correlation.reg?.r2 ?? 0, 2)}, \quad n = ${correlation.pts.length}`,
      vars: [['r', 'coefficient de corrélation de Pearson (−1 à 1)'], ['R^2', 'part de la variance de y expliquée par x']],
      sources,
      props: { xLabel, yLabel },
    })
    const heat = { align: 'right', heat: true }
    if (domaine === 'mobilite') {
      return [
        corrCard('📈 Aménagements cyclables vs trafic vélo par commune', 'km cyclables', 'passages / 5 min', 'Aménagements cyclables (FV_TRVEL_L), capteurs vélo (PC_CAPTV_P)'),
        {
          key: 'vcub-etats', title: '🚲 État des stations VCub', status: st(vcubEtats), type: 'donut', data: vcubEtats,
          tex: String.raw`p_e = \dfrac{\#\{\, s : \text{état}(s) = e \,\}}{N} \times 100`,
          vars: [['e', 'état : disponible, vide (V = 0), pleine (P = 0), hors service (V + P = 0)']],
          sources: 'Stations VCub (CI_VCUB_P)',
          props: { colors: { ok: '#2C8C5C', vide: '#DC2626', pleine: '#F59E0B', 'hors-service': '#9CA3AF' }, labels: ETAT_VCUB, unit: ' stations' },
        },
        {
          key: 'vcub-histo', title: '🚲 Distribution de la disponibilité des stations', status: st(stationsVcub), type: 'histogram', data: vcubHisto,
          tex: String.raw`h_k = \#\{\, s : D_s \in [\,10k,\ 10(k+1)\,[ \,\}`,
          vars: [['D_s', 'disponibilité de la station s (%)']],
          sources: 'Stations VCub (CI_VCUB_P)',
          props: { unitLabel: 'stations', colorOf: (b) => (b.lo < 10 ? '#DC2626' : b.lo >= 90 ? '#F59E0B' : '#2C8C5C') },
        },
        {
          key: 'table-communes', title: '📋 Indicateurs par commune (densités)', status: st(communeRows), type: 'table', wide: true, data: communeRows,
          tex: String.raw`\rho_c = \dfrac{n_c}{S_c} \;\; [\text{par km}^2]`,
          vars: [['n_c', 'quantité dans la commune c (arrêts, km, stations…)'], ['S_c', 'surface de la commune (km²)']],
          formula: 'Colonnes colorées : plus la case est foncée, plus la densité est élevée (min–max de la colonne). Cliquer une commune filtre tout le tableau de bord.',
          sources: 'Arrêts (SV_ARRET_P), aménagements cyclables (FV_TRVEL_L), VCub (CI_VCUB_P), IRVE (ST_IRVE_PDC_P), capteurs vélo (PC_CAPTV_P), contours (FV_COMMU_S)',
          props: {
            filename: 'indicateurs-communes-mobilite.csv',
            defaultSort: { key: 'arretsKm2', dir: 'desc' },
            columns: [
              { key: 'commune', label: 'Commune', zone: true },
              { key: 'surface', label: 'Surface (km²)', align: 'right' },
              { key: 'arrets', label: 'Arrêts TC', align: 'right' },
              { key: 'arretsKm2', label: 'Arrêts / km²', ...heat },
              { key: 'kmCyclables', label: 'Km cyclables', align: 'right' },
              { key: 'kmCyclablesKm2', label: 'Km cycl. / km²', ...heat },
              { key: 'stationsVcub', label: 'Stations VCub', align: 'right' },
              { key: 'velos', label: 'Vélos dispo', align: 'right' },
              { key: 'irve', label: 'Bornes IRVE', align: 'right' },
              { key: 'irveKm2', label: 'IRVE / km²', ...heat },
              { key: 'passagesVelo', label: 'Passages vélo (5 min)', ...heat },
            ],
          },
        },
        {
          key: 'table-evenements', title: '📋 Événements impactant la circulation', status: st(evenements), type: 'table', wide: true, data: evenements,
          tex: String.raw`\text{en cours} \iff t_{\text{début}} \le t \le t_{\text{fin}}, \qquad \Delta t = t_{\text{fin}} - t_{\text{début}}`,
          sources: 'Événements impactant la circulation (CI_EVENMT_P)',
          props: {
            filename: 'evenements-circulation.csv',
            defaultSort: { key: 'debut', dir: 'desc' },
            columns: [
              { key: 'libelle', label: 'Événement' },
              { key: 'commune', label: 'Commune', zone: true },
              { key: 'type', label: 'Mesure' },
              { key: 'motif', label: 'Motif' },
              { key: 'debut', label: 'Début', format: fmtDate },
              { key: 'fin', label: 'Fin', format: fmtDate },
              { key: 'dureeJours', label: 'Durée (j)', align: 'right' },
              { key: 'statut', label: 'Statut' },
            ],
          },
        },
      ]
    }
    return [
      corrCard('📈 Capacité vs occupation des parkings', 'capacité (places)', 'occupation (%)', 'Parkings hors voirie (ST_PARK_P)'),
      {
        key: 'parking-tensions', title: '🅿️ Répartition des parkings par niveau de tension', status: st(parkingTensions), type: 'donut', data: parkingTensions,
        tex: String.raw`p_k = \dfrac{\#\{\, i : \text{tension}(\tau_i) = k \,\}}{N} \times 100`,
        vars: [['k', 'fluide (< 70 %), tendu (70–90 %), saturé (≥ 90 %)']],
        sources: 'Parkings hors voirie (ST_PARK_P)',
        props: { colors: { fluide: '#16A34A', tendu: '#F59E0B', sature: '#DC2626', inconnu: '#9CA3AF' }, labels: TENSION_LABELS, unit: ' parkings' },
      },
      {
        key: 'parking-histo', title: '🅿️ Distribution des taux d\'occupation', status: st(parkings), type: 'histogram', data: parkingHisto,
        tex: String.raw`h_k = \#\{\, i : \tau_i \in [\,10k,\ 10(k+1)\,[ \,\}`,
        vars: [['\\tau_i', 'taux d\'occupation du parking i (%)']],
        sources: 'Parkings hors voirie (ST_PARK_P)',
        props: { unitLabel: 'parkings', colorOf: (b) => (b.lo >= 90 ? '#DC2626' : b.lo >= 70 ? '#F59E0B' : '#16A34A') },
      },
      {
        key: 'table-communes', title: '📋 Stationnement par commune (densités)', status: st(communeRows), type: 'table', wide: true, data: communeRows,
        tex: String.raw`\rho_c = \dfrac{n_c}{S_c}, \qquad \bar{\tau}_c = \dfrac{\sum_{i \in c}(C_i - L_i)}{\sum_{i \in c} C_i} \times 100`,
        vars: [['n_c', 'quantité dans la commune c'], ['S_c', 'surface de la commune (km²)']],
        formula: 'Colonnes colorées : plus la case est foncée, plus la valeur est élevée. Cliquer une commune filtre tout le tableau de bord.',
        sources: 'Parkings (ST_PARK_P), places PMR (GRS_GIGC_P), arceaux (ST_ARCEAU_P), 2-roues (ST_EMPLACEMENT_2ROUES_P), parcs vélo (ST_STATION_VELO_P), contours (FV_COMMU_S)',
        props: {
          filename: 'stationnement-communes.csv',
          defaultSort: { key: 'capacite', dir: 'desc' },
          columns: [
            { key: 'commune', label: 'Commune', zone: true },
            { key: 'surface', label: 'Surface (km²)', align: 'right' },
            { key: 'parkings', label: 'Parkings', align: 'right' },
            { key: 'capacite', label: 'Places en ouvrage', align: 'right' },
            { key: 'capaciteKm2', label: 'Places / km²', ...heat },
            { key: 'taux', label: 'Occupation', ...heat, format: (v) => fmtPct(v) },
            { key: 'pmr', label: 'Places PMR', align: 'right' },
            { key: 'pmrKm2', label: 'PMR / km²', ...heat },
            { key: 'arceaux', label: 'Arceaux vélo', align: 'right' },
            { key: 'arceauxKm2', label: 'Arceaux / km²', ...heat },
            { key: 'deuxRoues', label: 'Empl. 2RM', align: 'right' },
            { key: 'parcsVelo', label: 'Parcs vélo', align: 'right' },
          ],
        },
      },
    ]
  }, [domaine, correlation, vcubEtats, vcubHisto, stationsVcub, communeRows, evenements, parkingTensions, parkingHisto, parkings])

  const charts = useMemo(() => {
    const out = []
    const st = (data) => (data.length === 0 ? 'vide' : 'pret')
    if (domaine === 'mobilite') {
      out.push({
        key: 'vcub-par-commune',
        tex: String.raw`D_c = \dfrac{\sum_{s \in c} V_s}{\sum_{s \in c} (V_s + P_s)}`,
        vars: [["V_s", "vélos disponibles à la station s (nbvelos)"], ["P_s", "places libres à la station s (nbplaces)"], ["c", "commune"]],
        title: '🚲 VCub — vélos disponibles par commune',
        status: st(vcubByCommune),
        date: dateOf('vcub-stations'),
        type: 'vcub-occupancy',
        data: vcubByCommune,
        byCommune: true,
        formula: 'Par commune : V = Σ nbvelos (vélos disponibles), P = Σ nbplaces (places libres). Disponibilité D = V / (V + P). Relevé temps réel, rafraîchi toutes les 60 s.',
        sources: 'Stations VCub (CI_VCUB_P)',
      })
      out.push({
        key: 'velo-traffic-par-zone',
        tex: String.raw`Q_z = \sum_{k \in z} q_k^{(5\,\text{min})}`,
        vars: [["q_k", "passages comptés par le capteur k sur les 5 dernières minutes"], ["z", "zone de comptage"]],
        title: '🚲 Trafic vélo en temps réel par zone (capteurs 5 min)',
        status: st(bikeTrafficByZone),
        date: dateOf('capteurs-velo'),
        type: 'velo-traffic-par-zone',
        data: bikeTrafficByZone,
        formula: 'n = Σ comptage_5m des capteurs de la zone. Photo instantanée sur 5 minutes : à lire comme une tendance, pas comme un débit journalier.',
        sources: 'Capteurs de trafic vélo (PC_CAPTV_P)',
      })
      out.push({
        key: 'irve-par-commune',
        tex: String.raw`n_c = \#\{\text{bornes} \in c\} + \#\{\text{stations} \in c\}`,
        vars: [["c", "commune (point dans le contour communal)"]],
        title: '⚡ Bornes de recharge par commune',
        status: st(irveByCommune),
        date: dateOf('irve-bornes') || dateOf('irve-stations'),
        type: 'horizontal-bar',
        data: irveByCommune,
        byCommune: true,
        props: { labelKey: 'commune', valueKey: 'count', color: '#7C5DC3', valueLabel: 'Bornes' },
        formula: 'n = points de charge + stations rattachés à la commune (point dans le contour communal).',
        sources: 'Bornes IRVE (ST_IRVE_PDC_P), stations IRVE (ST_IRVE_STA_P), contours des communes (FV_COMMU_S)',
      })
      out.push({
        key: 'bus-km-par-commune',
        tex: String.raw`L_c = \sum_{t \in c} \sum_{k} 2R \arcsin \sqrt{\sin^2 \tfrac{\Delta\varphi_k}{2} + \cos\varphi_k \cos\varphi_{k+1} \sin^2 \tfrac{\Delta\lambda_k}{2}}`,
        vars: [["R", "rayon terrestre, 6 371 km"], ["\\varphi, \\lambda", "latitude, longitude des sommets successifs du tronçon t"]],
        title: '🚌 Km de couloirs de bus par commune',
        status: st(busKmByCommune),
        date: dateOf('couloirs-bus'),
        type: 'horizontal-bar',
        data: busKmByCommune,
        byCommune: true,
        props: {
          labelKey: 'commune', valueKey: 'km', color: '#1E3A5F', valueLabel: 'km',
          formatter: (v) => `${v.toFixed(1)} km`,
        },
        formula: 'L = Σ longueurs des tronçons (distance haversine entre sommets, en km), rattachés à la commune par leur centroïde.',
        sources: 'Couloirs de bus (SV_COULOIR_L)',
      })
      out.push({
        key: 'amenagements-km-par-commune',
        tex: String.raw`L_c = \sum_{t \in c} \ell(t) \quad \text{(distance haversine, km)}`,
        vars: [["\\ell(t)", "longueur du tronçon cyclable t"]],
        title: '🚲 Km d\'aménagements cyclables par commune',
        status: st(cyclingKmByCommune),
        date: dateOf('amenagements-cyclables'),
        type: 'horizontal-bar',
        data: cyclingKmByCommune,
        byCommune: true,
        props: {
          labelKey: 'commune', valueKey: 'km', color: '#2C8C5C', valueLabel: 'km',
          formatter: (v) => `${v.toFixed(1)} km`,
        },
        formula: 'L = Σ longueurs des tronçons cyclables (haversine, km) par commune.',
        sources: 'Aménagements cyclables (FV_TRVEL_L)',
      })
      out.push({
        key: 'amenagements-par-annee',
        tex: String.raw`n(a) = \#\{\, t : \text{annee}(t) = a \,\}`,
        vars: [["a", "année de mise en service"]],
        title: '🚲 Évolution des aménagements cyclables par année',
        status: st(cyclingByYear),
        date: dateOf('amenagements-cyclables'),
        type: 'cycling-by-year',
        data: cyclingByYear,
        formula: 'n(a) = nombre de tronçons dont le champ annee vaut a (1990–2030).',
        sources: 'Aménagements cyclables (FV_TRVEL_L)',
      })
      out.push({
        key: 'table-vcub',
        tex: String.raw`D_s = \dfrac{V_s}{V_s + P_s} \times 100`,
        vars: [["V_s", "vélos disponibles"], ["P_s", "places libres"]],
        title: '📋 Stations VCub',
        status: st(stationsVcub),
        date: dateOf('vcub-stations'),
        type: 'table',
        wide: true,
        data: stationsVcub,
        formula: 'D = V / (V + P). État : vide si V = 0, pleine si P = 0. Cliquer une commune filtre tout le tableau de bord.',
        sources: 'Stations VCub (CI_VCUB_P)',
        props: {
          filename: 'stations-vcub.csv',
          defaultSort: { key: 'dispo', dir: 'asc' },
          columns: [
            { key: 'nom', label: 'Station' },
            { key: 'commune', label: 'Commune', zone: true },
            { key: 'velos', label: 'Vélos', align: 'right' },
            { key: 'placesLibres', label: 'Places libres', align: 'right' },
            { key: 'dispo', label: 'Disponibilité', align: 'right', format: (v) => fmtPct(v) },
            { key: 'etat', label: 'État', format: (v) => ETAT_VCUB[v] ?? v },
          ],
        },
      })
    }
    if (domaine === 'stationnement') {
      out.push({
        key: 'occupation-par-commune',
        tex: String.raw`\bar{\tau}_c = \dfrac{\sum_{i \in c} (C_i - L_i)}{\sum_{i \in c} C_i} \times 100`,
        vars: [["C_i", "capacité du parking i (places)"], ["L_i", "places libres du parking i (temps réel)"]],
        title: '🅿️ Occupation des parkings par commune',
        status: st(occupationCommunes),
        date: dateOf('parkings-hors-voirie'),
        type: 'parking-occupancy',
        data: occupationCommunes,
        byCommune: true,
        props: { labelKey: 'commune' },
        formula: 'τ̄ = Σ(C − L) / ΣC, pondéré par la capacité (C = places, L = places libres). Vert < 70 % ≤ orange < 90 % ≤ rouge.',
        sources: 'Parkings hors voirie (ST_PARK_P), temps réel',
      })
      out.push({
        key: 'parking-occupancy',
        tex: String.raw`\tau_i = \dfrac{C_i - L_i}{C_i} \times 100`,
        vars: [["C_i", "capacité du parking i"], ["L_i", "places libres du parking i"]],
        title: '🅿️ Parkings les plus occupés en ce moment',
        status: st(parkingOccupancy),
        date: dateOf('parkings-hors-voirie'),
        type: 'parking-occupancy',
        data: parkingOccupancy,
        formula: 'τ = (C − L) / C par parking. Lignes pointillées : seuils 70 % (tendu) et 90 % (saturé).',
        sources: 'Parkings hors voirie (ST_PARK_P), temps réel',
      })
      out.push({
        key: 'capacite-par-commune',
        tex: String.raw`C^{\text{voit.}}_c = \sum_{i \in c} \left( N_i - N^{\text{PMR}}_i - N^{\text{2RM}}_i - N^{\text{vélo}}_i \right)`,
        vars: [["N_i", "places totales (np_total)"], ["N^{\\text{PMR}}_i, N^{\\text{2RM}}_i, N^{\\text{vélo}}_i", "places PMR, 2-roues motorisés, vélo"]],
        title: '🅿️ Capacité de stationnement par commune (top 15)',
        status: st(parkingCapacityByCommune),
        date: dateOf('parkings-hors-voirie'),
        type: 'capacite-par-commune',
        data: parkingCapacityByCommune,
        byCommune: true,
        formula: 'Places voitures = np_total − np_pmr − np_2rmot − np_veltot ; les autres séries sont les champs correspondants, sommés par commune.',
        sources: 'Parkings hors voirie (ST_PARK_P)',
      })
      out.push({
        key: 'top-parkings',
        tex: String.raw`C_i = N_i \;(\text{np\_total})`,
        title: '🅿️ Plus grands parkings',
        status: st(topParkings),
        date: dateOf('parkings-hors-voirie'),
        type: 'horizontal-bar',
        data: topParkings,
        props: {
          labelKey: 'nom', valueKey: 'capacity', color: '#B5651D', valueLabel: 'places',
        },
        formula: 'Capacité = np_total (places déclarées).',
        sources: 'Parkings hors voirie (ST_PARK_P)',
      })
      out.push({
        key: 'table-parkings',
        tex: String.raw`\tau_i = \dfrac{C_i - L_i}{C_i} \times 100`,
        vars: [["C_i", "capacité"], ["L_i", "places libres"]],
        title: '📋 Parkings en temps réel',
        status: st(parkings),
        date: dateOf('parkings-hors-voirie'),
        type: 'table',
        wide: true,
        data: parkings,
        formula: 'τ = (C − L) / C. Cliquer une commune filtre tout le tableau de bord.',
        sources: 'Parkings hors voirie (ST_PARK_P)',
        props: {
          filename: 'parkings-temps-reel.csv',
          defaultSort: { key: 'taux', dir: 'desc' },
          columns: [
            { key: 'nom', label: 'Parking' },
            { key: 'commune', label: 'Commune', zone: true },
            { key: 'libres', label: 'Places libres', align: 'right' },
            { key: 'capacite', label: 'Capacité', align: 'right' },
            { key: 'taux', label: 'Occupation', align: 'right', format: (v) => fmtPct(v) },
            { key: 'tension', label: 'Tension', format: (v) => <span className={`tension tension-${v}`}>{TENSION_LABELS[v] ?? v}</span> },
          ],
        },
      })
    }
    out.push({
      key: 'features-par-commune',
        tex: String.raw`n_c = \sum_{j} \#\{\, f \in J_j : \text{centroïde}(f) \in c \,\}`,
        vars: [["J_j", "jeu de données j affiché"]],
      title: 'Objets recensés par commune, tous jeux confondus (top 12)',
      status: st(featuresByZone),
      date: oldest,
      type: 'features-par-zone',
      data: featuresByZone,
      byCommune: true,
      formula: 'n = nombre d\'objets (points, lignes, zones) rattachés à la commune par leur centroïde. Unités mélangées : indicateur d\'inventaire, pas de service.',
      sources: 'Tous les jeux affichés + contours des communes (FV_COMMU_S)',
    })
    out.push({
      key: 'mode-distribution',
        tex: String.raw`n_m = \sum_{j \,:\, m \in M_j} \dfrac{|J_j|}{|M_j|}`,
        vars: [["M_j", "modes déclarés par le jeu j"], ["|J_j|", "nombre d'objets du jeu j"]],
      title: 'Objets recensés par mode de transport',
      status: st(modeDistribution),
      date: oldest,
      type: 'mode-distribution',
      data: modeDistribution,
      formula: 'Chaque jeu répartit ses objets à parts égales entre les modes qu\'il déclare (registre). Indicateur d\'inventaire.',
      sources: 'Tous les jeux affichés',
    })
    out.push({
      key: 'top-datasets',
        tex: String.raw`n_j = |J_j|`,
      title: 'Jeux de données par volume (top 10)',
      status: st(topDatasets),
      date: oldest,
      type: 'features-par-jeu',
      data: topDatasets,
      formula: 'n = nombre d\'objets du jeu après filtres.',
      sources: 'Tous les jeux affichés',
    })
    return out
  }, [domaine, irveByCommune, busKmByCommune, cyclingByYear, cyclingKmByCommune, parkingCapacityByCommune, topParkings, featuresByZone, modeDistribution, topDatasets, oldest, dateOf, parkingOccupancy, bikeTrafficByZone, vcubByCommune, stationsVcub, occupationCommunes, parkings])

  // Ordre d'affichage : formules → graphiques du domaine → croisements →
  // tableaux → indicateurs d'inventaire en dernier.
  const allCharts = useMemo(() => {
    const formulas = {
      key: 'formules', title: '📐 Formules et calculs sur les données du moment', status: 'pret', wide: true,
      type: 'formulas', data: visibleFormulas, date: oldest,
    }
    const tables = charts.filter((c) => c.type === 'table')
    const inventaire = ['features-par-commune', 'mode-distribution', 'top-datasets']
    const main = charts.filter((c) => c.type !== 'table' && !inventaire.includes(c.key))
    // Date de fraîcheur des nouveaux graphiques : jeu principal de chacun.
    const DATE_SOURCE = {
      'vcub-etats': 'vcub-stations', 'vcub-histo': 'vcub-stations', 'table-evenements': 'evenements-circulation',
      correlation: domaine === 'mobilite' ? 'capteurs-velo' : 'parkings-hors-voirie',
      'parking-tensions': 'parkings-hors-voirie', 'parking-histo': 'parkings-hors-voirie',
    }
    const dated = extraCharts.map((c) => ({ ...c, date: DATE_SOURCE[c.key] ? dateOf(DATE_SOURCE[c.key]) : oldest }))
    const extraTables = dated.filter((c) => c.type === 'table')
    const extraOthers = dated.filter((c) => c.type !== 'table')
    // Corrélation : n'a de sens que si les deux jeux comparés sont chargés.
    const corrNeeds = domaine === 'mobilite' ? ['amenagements-cyclables'] : ['parkings-hors-voirie']
    const pertinent = (c) => (c.key === 'correlation' ? has(corrNeeds) : has(CHART_NEEDS[c.key]))
    // Tableaux par commune : uniquement les colonnes des jeux de la rubrique.
    const trimColumns = (c) => {
      if (c.key !== 'table-communes') return c
      const columns = c.props.columns.filter((col) => has(COLUMN_NEEDS[col.key]))
      return { ...c, props: { ...c.props, columns } }
    }
    const tablePertinente = (c) => c.key !== 'table-communes' || c.props.columns.length > 2
    const ordered = [...(visibleFormulas.length ? [formulas] : []), ...main, ...extraOthers, ...extraTables, ...tables, ...charts.filter((c) => inventaire.includes(c.key))]
    return ordered.filter(pertinent).map(trimColumns).filter(tablePertinente)
  }, [charts, extraCharts, visibleFormulas, oldest, dateOf, domaine, has])

  // Cross-filtering : un clic sur une commune filtre la carte, les KPI et les
  // graphiques ; un second clic sur la même commune retire le filtre.
  const selectZone = useCallback((commune) => {
    if (!commune) return
    dispatch({ type: 'SET_ZONE', value: state.filters.zone === commune ? null : commune })
  }, [dispatch, state.filters.zone])

  const empty = entries.length === 0

  return (
    <div className="dashboard">
      <AppHeader active={category.id} majDate={freshness.newest} />
      <div className="category-intro">
        <h1><span aria-hidden="true">{category.icon}</span> {category.label}</h1>
        <p>{category.description}</p>
        <FreshnessBar {...freshness} oldest={oldest} />
      </div>
      <Timeline minYear={TIMELINE_MIN} maxYear={TIMELINE_MAX} />
      <div className="dashboard-top">
        <FilterRail options={filterOptions} />
        <div className="dashboard-map">
          {empty
            ? <p className="state-msg">Aucune source configurée pour cette rubrique.</p>
            : (
              <>
                <DashboardMap layers={activeLayers} />
                <LayerLegend items={legendItems} />
              </>
            )}
        </div>
      </div>
      <div className="dashboard-bottom">
        {empty
          ? <p className="state-msg">Aucun indicateur disponible.</p>
          : (
            <>
              {state.filters.zone && (
                <div className="zone-banner" role="status">
                  Filtré sur <strong>{state.filters.zone}</strong>
                  <button type="button" onClick={() => dispatch({ type: 'SET_ZONE', value: null })}>Tout afficher</button>
                </div>
              )}
              <KpiRow kpis={kpis} />
              <Suspense fallback={<p className="state-msg">Chargement des graphiques…</p>}>
                <ChartGrid charts={allCharts} onSelectZone={selectZone} />
              </Suspense>
            </>
          )}
      </div>
    </div>
  )
}

// category : rubrique de navigation (src/categories/categories.js).
// Seuls ses jeux sont téléchargés, à l'ouverture de la rubrique.
export default function DashboardPage({ category }) {
  // key force le remontage (et la réinitialisation des filtres) au changement de rubrique.
  return (
    <DashboardProvider key={category.id} scope={category}>
      <DashboardInner category={category} />
    </DashboardProvider>
  )
}
