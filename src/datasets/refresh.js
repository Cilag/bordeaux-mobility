// Niveaux de fraîcheur par jeu DataHub. Source unique partagée par le front
// (staleTime / refetchInterval TanStack Query) et le proxy Vercel (Cache-Control).
//
// - temps-reel : valeurs qui bougent à la minute (places libres, vélos dispo,
//                comptages 5 min, positions véhicules, événements).
// - quotidien  : inventaires mis à jour au plus une fois par jour.
// - referentiel: tracés et contours qui changent rarement.
export const REFRESH_TIERS = {
  'temps-reel': { staleMs: 60_000, refetchMs: 60_000, sMaxAge: 60, swr: 30 },
  quotidien: { staleMs: 30 * 60_000, refetchMs: false, sMaxAge: 3600, swr: 86400 },
  referentiel: { staleMs: 24 * 3600_000, refetchMs: false, sMaxAge: 86400, swr: 7 * 86400 },
}

// Identifiants DataHub dont les valeurs sont temps réel.
export const REALTIME_IDS = new Set([
  'ST_PARK_P', // parkings : places libres
  'CI_VCUB_P', // VCub : vélos / places dispo
  'PC_CAPTV_P', // capteurs vélo : comptage 5 min
  'PC_CAPTP_P', // capteurs piéton
  'PC_CAPTE_P', // compteurs trafic
  'PC_CAPTE_PONCT_P',
  'SV_VEHIC_P', // positions véhicules TBM
  'CI_EVENMT_P', // événements de circulation
])

// Référentiels lourds et quasi statiques.
export const REFERENTIEL_IDS = new Set([
  'SV_CHEM_L', // tracés lignes TBM (~25 Mo)
  'FV_TRONC_L', // filaire de voirie
  'FV_COMMU_S', // contours des communes
  'CI_ZFE_ZONE_S',
  'CI_ZFE_VOIE_L',
  'PC_ITINERANCE_L',
])

export function tierOf(datahubId) {
  if (REALTIME_IDS.has(datahubId)) return 'temps-reel'
  if (REFERENTIEL_IDS.has(datahubId)) return 'referentiel'
  return 'quotidien'
}

export function refreshFor(datahubId) {
  return REFRESH_TIERS[tierOf(datahubId)]
}
