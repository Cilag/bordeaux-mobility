// Rubriques de navigation du portail. Chaque rubrique ne télécharge que ses
// propres jeux de données, à l'ouverture (chargement à la demande) : la page
// d'accueil ne charge rien, et passer d'une rubrique à l'autre réutilise le
// cache TanStack Query des jeux déjà vus.
//
// - datasets : identifiants du registre (src/datasets/registry.js)
// - profil   : jeu d'indicateurs/graphiques historique ('mobilite' ou
//              'stationnement') dont la rubrique reprend la partie pertinente
// - type 'accidents' : page dédiée (données data.gouv.fr pré-agrégées)
import { REGISTRY } from '../datasets/registry.js'

export const CATEGORIES = [
  {
    id: 'bilan',
    label: 'Bilans & aménagement',
    short: 'Bilans',
    icon: '📊',
    color: '#0F766E',
    description: 'Comparer les 28 communes : offre de transport, réseau cyclable, stationnement et accidents ramenés à la population, avec des points de vigilance pour orienter les aménagements.',
    type: 'bilan',
    source: 'DataHub Bordeaux Métropole, ONISR, INSEE',
  },
  {
    id: 'transports',
    label: 'Transports en commun',
    short: 'TBM',
    icon: '🚌',
    color: '#1E3A5F',
    description: 'Arrêts du réseau TBM, couloirs de bus, déviations programmées et tracés des lignes.',
    profil: 'mobilite',
    datasets: ['arrets-tbm', 'couloirs-bus', 'deviations', 'vehicules-tbm', 'lignes-tbm-tracees'],
  },
  {
    id: 'velo',
    label: 'Vélo & VCub',
    short: 'Vélo',
    icon: '🚲',
    color: '#2C8C5C',
    description: 'Disponibilité des stations VCub en temps réel, compteurs vélo, pistes cyclables et stationnement vélo.',
    profil: 'mobilite',
    datasets: [
      'vcub-stations', 'capteurs-velo', 'amenagements-cyclables', 'services-velo',
      'itineraires-velo-pieton', 'reve-troncons', 'carrefours-velo', 'arceaux-velo', 'parcs-velo',
    ],
  },
  {
    id: 'stationnement',
    label: 'Stationnement',
    short: 'Parkings',
    icon: '🅿️',
    color: '#B5651D',
    description: 'Places libres dans les parkings en ouvrage, places PMR et emplacements deux-roues motorisés.',
    profil: 'stationnement',
    datasets: ['parkings-hors-voirie', 'places-pmr', 'emplacements-2roues'],
  },
  {
    id: 'trafic',
    label: 'Trafic & circulation',
    short: 'Trafic',
    icon: '🚦',
    color: '#C0772A',
    description: 'Événements et travaux en cours, compteurs routiers et piétons, carrefours à feux, zone à faibles émissions.',
    profil: 'mobilite',
    datasets: [
      'evenements-circulation', 'capteurs-routier', 'capteurs-pieton', 'compteurs-trafic',
      'radars-pedagogiques', 'carrefours-feux', 'zfe-zone', 'zfe-voies', 'carrefours-routiers', 'filaire-voirie',
    ],
  },
  {
    id: 'recharge',
    label: 'Recharge & partage',
    short: 'Recharge',
    icon: '⚡',
    color: '#7C5DC3',
    description: 'Bornes de recharge électrique, stations d\'autopartage et zones de stationnement des engins en libre-service.',
    profil: 'mobilite',
    datasets: ['irve-bornes', 'irve-stations', 'autopartage-acces', 'freefloating'],
  },
  {
    id: 'accidents',
    label: 'Sécurité routière',
    short: 'Accidents',
    icon: '⚠️',
    color: '#B91C1C',
    description: 'Accidents corporels de la route sur les 28 communes depuis 2020 : carte, évolution, communes, usagers touchés.',
    type: 'accidents',
    source: 'Ministère de l\'Intérieur (ONISR), data.gouv.fr',
  },
]

export const DEFAULT_CATEGORY = 'transports'

export function categoryById(id) {
  return CATEGORIES.find((c) => c.id === id) ?? null
}

// Jeux du registre d'une rubrique, dans l'ordre déclaré (les identifiants
// absents du registre sont ignorés : la rubrique reste robuste aux retraits).
export function entriesForCategory(category) {
  if (!category?.datasets) return []
  const byId = new Map(REGISTRY.map((e) => [e.id, e]))
  return category.datasets.map((id) => byId.get(id)).filter(Boolean)
}

// Anciennes URL /dashboard/<domaine> → rubrique équivalente.
export const LEGACY_DOMAINE_TO_CATEGORY = { mobilite: 'transports', stationnement: 'stationnement' }
