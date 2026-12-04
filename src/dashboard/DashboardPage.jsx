import { useMemo, useCallback, lazy, Suspense } from 'react'
import { useParams, Navigate } from 'react-router-dom'
import { DOMAINES } from '../datasets/schema'
import { entriesForDomaine } from '../datasets/registry'
import { DashboardProvider, useDashboard } from './DashboardContext'
import { useDatasets } from './useDatasets'
import { useContours } from './useContours'
import { featureLengthKm } from './geo'
import { selectDatasets, filterFeatures } from './filtering'
import { datasetDate, oldestDate } from './freshness'
import TopBar from './TopBar'
import FilterRail from './FilterRail'
import KpiRow from './KpiRow'
import {
  parkingRows as toParkingRows, vcubRows as toVcubRows, occupationParCommune,
  syntheseParkings, syntheseVcub, evenementsEnCours,
} from '../metrics/indicators'
import DashboardMap from './DashboardMap'
import LayerLegend from './LayerLegend'
import Timeline from './Timeline'
import './dashboard.css'

// Recharts (~40 % du bundle) chargé à part : la carte et les filtres
// s'affichent sans attendre la librairie de graphiques.
const ChartGrid = lazy(() => import('./ChartGrid'))

const TIMELINE_MIN = 2012
const TIMELINE_MAX = 2026
const NO_FEATURES = []
const ETAT_VCUB = { ok: 'Disponible', vide: 'Vide', pleine: 'Pleine', 'hors-service': 'Hors service' }
const TENSION_LABELS = { fluide: 'Fluide', tendu: 'Tendu', sature: 'Saturé', inconnu: 'Inconnu' }
const fmtInt = (v) => (v == null ? '—' : Math.round(v).toLocaleString('fr-FR'))
const fmtPct = (v) => (v == null ? '—' : `${v.toFixed(0)} %`)

function DashboardInner({ domaine }) {
  const { state, dispatch } = useDashboard()
  const entries = useMemo(() => entriesForDomaine(domaine), [domaine])
  const datasetStates = useDatasets(entries, state.filters.disabledIds)
  const { zoneNames, resolver: zoneResolver } = useContours()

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

  // Lignes de légende : tous les jeux du domaine actif, avec leur état courant
  // et la date du jeu (issue du champ dateField si le jeu est chargé).
  const legendItems = useMemo(() => entries.map((entry) => {
    const ds = datasetStates[entry.id]
    const status = ds?.status ?? 'chargement'
    const layer = activeLayers.find((l) => l.id === entry.id)
    const count = layer ? layer.features.length : (ds?.dataset?.features?.length ?? 0)
    const date = ds?.dataset ? datasetDate(entry, ds.dataset) : null
    const degraded = ds?.degraded === true
    return { id: entry.id, libelle: entry.libelle, entry, status, count, date, degraded }
  }), [entries, datasetStates, activeLayers])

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
    return items
  }, [domaine, synthParkings, synthVcub, nbEvenements, stats])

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
    () => oldestDate(activeLayers.map((l) => datasetDate(l.entry, l.dataset))),
    [activeLayers],
  )

  // Date de mise à jour d'un jeu précis (par id) — pour afficher la fraîcheur
  // dans le diagramme qui dépend de ce jeu en particulier.
  const dateOf = useMemo(() => {
    const cache = {}
    entries.forEach((entry) => {
      const ds = datasetStates[entry.id]
      cache[entry.id] = ds?.dataset ? datasetDate(entry, ds.dataset) : null
    })
    return (id) => cache[id] ?? null
  }, [entries, datasetStates])

  const charts = useMemo(() => {
    const out = []
    const st = (data) => (data.length === 0 ? 'vide' : 'pret')
    if (domaine === 'mobilite') {
      out.push({
        key: 'vcub-par-commune',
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

  // Cross-filtering : un clic sur une commune filtre la carte, les KPI et les
  // graphiques ; un second clic sur la même commune retire le filtre.
  const selectZone = useCallback((commune) => {
    if (!commune) return
    dispatch({ type: 'SET_ZONE', value: state.filters.zone === commune ? null : commune })
  }, [dispatch, state.filters.zone])

  const empty = entries.length === 0

  return (
    <div className="dashboard">
      <TopBar domaine={domaine} oldestDate={oldest} />
      <Timeline minYear={TIMELINE_MIN} maxYear={TIMELINE_MAX} />
      <div className="dashboard-top">
        <FilterRail options={filterOptions} />
        <div className="dashboard-map">
          {empty
            ? <p className="state-msg">Aucune source configurée pour ce domaine.</p>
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
                <ChartGrid charts={charts} onSelectZone={selectZone} />
              </Suspense>
            </>
          )}
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { domaine } = useParams()
  if (!DOMAINES.includes(domaine)) return <Navigate to="/dashboard/mobilite" replace />
  // key force le remontage (et la réinitialisation du reducer) au changement de domaine.
  return (
    <DashboardProvider key={domaine} domaine={domaine}>
      <DashboardInner domaine={domaine} />
    </DashboardProvider>
  )
}
