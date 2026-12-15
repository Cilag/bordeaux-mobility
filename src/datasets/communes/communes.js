// Référentiel des 28 communes de Bordeaux Métropole (EPCI 243300316).
// Population municipale et surface (ha) : API Découpage administratif
// https://geo.api.gouv.fr/communes?codeEpci=243300316&fields=nom,code,population,surface
// relevée le 15/12/2026 (populations légales INSEE en vigueur à cette date).
// Données quasi statiques : embarquées pour ne dépendre d'aucun appel réseau.
export const POPULATION_SOURCE = 'INSEE, populations légales (via geo.api.gouv.fr, relevé du 15/12/2026)'

export const COMMUNES = [
  { insee: '33003', nom: 'Ambarès-et-Lagrave', population: 17644, surfaceHa: 2471.92 },
  { insee: '33004', nom: 'Ambès', population: 3313, surfaceHa: 2475.91 },
  { insee: '33013', nom: 'Artigues-près-Bordeaux', population: 8687, surfaceHa: 725.5 },
  { insee: '33032', nom: 'Bassens', population: 8435, surfaceHa: 1027.72 },
  { insee: '33039', nom: 'Bègles', population: 31831, surfaceHa: 1087.47 },
  { insee: '33056', nom: 'Blanquefort', population: 17215, surfaceHa: 3409.24 },
  { insee: '33063', nom: 'Bordeaux', population: 267991, surfaceHa: 4977.4 },
  { insee: '33065', nom: 'Bouliac', population: 3804, surfaceHa: 781.04 },
  { insee: '33069', nom: 'Le Bouscat', population: 25081, surfaceHa: 527.92 },
  { insee: '33075', nom: 'Bruges', population: 20020, surfaceHa: 1421.03 },
  { insee: '33096', nom: 'Carbon-Blanc', population: 8331, surfaceHa: 392.36 },
  { insee: '33119', nom: 'Cenon', population: 26834, surfaceHa: 568.67 },
  { insee: '33162', nom: 'Eysines', population: 24825, surfaceHa: 1202.96 },
  { insee: '33167', nom: 'Floirac', population: 18300, surfaceHa: 854.67 },
  { insee: '33192', nom: 'Gradignan', population: 26952, surfaceHa: 1576.19 },
  { insee: '33200', nom: 'Le Haillan', population: 11392, surfaceHa: 931.71 },
  { insee: '33249', nom: 'Lormont', population: 25769, surfaceHa: 782.8 },
  { insee: '33273', nom: 'Martignas-sur-Jalle', population: 8056, surfaceHa: 2646.21 },
  { insee: '33281', nom: 'Mérignac', population: 78090, surfaceHa: 4796.68 },
  { insee: '33312', nom: 'Parempuyre', population: 10672, surfaceHa: 2189.58 },
  { insee: '33318', nom: 'Pessac', population: 67339, surfaceHa: 3867.38 },
  { insee: '33376', nom: 'Saint-Aubin-de-Médoc', population: 7769, surfaceHa: 3481.9 },
  { insee: '33434', nom: 'Saint-Louis-de-Montferrand', population: 2051, surfaceHa: 1137.11 },
  { insee: '33449', nom: 'Saint-Médard-en-Jalles', population: 32910, surfaceHa: 8497.64 },
  { insee: '33487', nom: 'Saint-Vincent-de-Paul', population: 1067, surfaceHa: 1389.06 },
  { insee: '33519', nom: 'Le Taillan-Médoc', population: 11073, surfaceHa: 1510.28 },
  { insee: '33522', nom: 'Talence', population: 46338, surfaceHa: 833.81 },
  { insee: '33550', nom: "Villenave-d'Ornon", population: 42545, surfaceHa: 2122.73 },
]

// Clé de rapprochement des noms de communes entre sources (DataHub en
// majuscules, BAAC, INSEE) : sans accents, casse, tirets ni apostrophes.
export function communeKey(nom) {
  return String(nom ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^st[ -]/, 'saint ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const BY_KEY = new Map(COMMUNES.map((c) => [communeKey(c.nom), c]))

// Commune du référentiel correspondant à un nom quelconque (ou null).
export function findCommune(nom) {
  return BY_KEY.get(communeKey(nom)) ?? null
}
