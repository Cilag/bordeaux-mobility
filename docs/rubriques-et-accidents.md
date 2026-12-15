# Navigation par rubriques et jeu « Accidents »

## Rubriques (chargement à la demande)

Le portail s'ouvre sur une page d'accueil qui **ne télécharge aucune donnée**.
Chaque rubrique (`/categorie/<id>`) ne charge que ses propres jeux, au moment
où on l'ouvre. Les jeux déjà vus restent en cache (TanStack Query) quand on
change de rubrique.

| Rubrique | URL | Jeux chargés à l'ouverture |
|---|---|---|
| Transports en commun | `/categorie/transports` | arrêts, couloirs de bus, déviations, véhicules TBM (+ tracés des lignes, à cocher) |
| Vélo & VCub | `/categorie/velo` | stations VCub, capteurs vélo, aménagements cyclables, REVE, services vélo, arceaux, parcs vélo… |
| Stationnement | `/categorie/stationnement` | parkings en ouvrage (temps réel), places PMR, emplacements 2RM |
| Trafic & circulation | `/categorie/trafic` | événements, compteurs routiers/piétons, radars pédagogiques, feux, ZFE (+ voirie et carrefours, à cocher) |
| Recharge & partage | `/categorie/recharge` | bornes et stations IRVE, autopartage, freefloating |
| Sécurité routière | `/categorie/accidents` | accidents corporels 2020 → dernière année publiée |

Définition : `src/categories/categories.js` (un test vérifie que chaque jeu du
registre appartient à exactement une rubrique). Les KPI, formules, graphiques
et colonnes de tableau n'apparaissent que si la rubrique charge le jeu dont ils
dépendent (`KPI_NEEDS`, `CHART_NEEDS`, `COLUMN_NEEDS` dans `DashboardPage.jsx`).
Les anciennes URL `/dashboard/mobilite` et `/dashboard/stationnement`
redirigent vers `transports` et `stationnement`.

## Dates de mise à jour affichées

- **Rubriques DataHub** : bandeau sous le titre avec la *dernière mise à jour
  des données* (date la plus récente du champ `mdate` sur tous les objets des
  jeux chargés, et le jeu concerné), l'heure du dernier téléchargement par le
  site (« Actualisé à »), le rythme de rafraîchissement (60 s en temps réel)
  et le jeu le plus ancien. Même date dans l'en-tête, la légende de la carte
  (par jeu) et sur chaque graphique (jeu dont il dépend).
- **Accidents** : date `last_modified` des fichiers sur data.gouv.fr (jeu
  entier et année sélectionnée), pas l'heure de calcul du serveur.
- **Accueil** : rythme de mise à jour de chaque rubrique (temps réel,
  quotidien, annuel), sans rien télécharger.

## Accidents corporels de la circulation (BAAC)

- **Source** : « Bases de données annuelles des accidents corporels de la
  circulation routière », ministère de l'Intérieur / ONISR, data.gouv.fr
  (jeu `53698f4ca3a729239d2036df`, Licence Ouverte). Publication annuelle
  (l'année N paraît à l'automne N+1).
- **Période** : 2020 → dernière année publiée (2025 au 15/12/2026). L'année
  2026 sera prise automatiquement quand ses fichiers seront en ligne.
- **Fichiers utilisés** : caractéristiques, véhicules, usagers (pas lieux).
  ~30 Mo par année au total, ~800 accidents par an sur la métropole.
- **Filtre** : codes INSEE des 28 communes (`COMMUNES_BM`).

### Endpoint

| Requête | Réponse | Cache CDN |
|---|---|---|
| `GET /api/accidents` | `{ annees: [2020, …], derniereMiseAJour, misesAJour: { annee: date } }` | 1 jour, SWR 7 jours |
| `GET /api/accidents?annee=2025` | `{ annee, accidents: [...], source, miseAJour, generatedAt }` (~210 Ko, ~35 Ko gzip) | 7 jours, SWR 30 jours |

La fonction (`api/accidents.js`, région `cdg1`, `maxDuration` 60 s) lit la
fiche data.gouv.fr pour trouver les URL du millésime (les noms de fichiers
changent d'une année à l'autre), télécharge les 3 CSV, filtre et normalise
via `src/datasets/accidents/baac.js`. Aucune clé n'est nécessaire.

Ligne `accident` : `id, date, heure, commune, insee, lat, lng, lum
(jour|aube|nuit|inconnu), agg, gravite (mortel|grave|leger), tues,
hospitalises, legers, modes[], victimes[[mode, tue|hospitalise|leger]]`.

Modes : `pieton` (usager catu = 3), `velo` (catv 1, 80), `edp` (50, 60), `2rm`
(2, 30–36, 41–43), `vl` (7, 10), `pl` (13–17, 20, 21), `tc` (37–40), `autre`.

### Particularités de format (vérifiées sur les fichiers 2020 → 2025)

- séparateur `;`, valeurs entre guillemets ; en-tête `Accident_Id` en 2022 au
  lieu de `Num_Acc` ;
- latitude/longitude à virgule décimale, parfois précédées d'une espace ;
- vérification du 15/12/2026 sur les vrais fichiers : 2025 → 836 accidents,
  18 tués, 182 blessés hospitalisés, 863 blessés légers ; 2022 → 793 accidents,
  28 tués ; 100 % des accidents géolocalisés.

### Repli si data.gouv.fr est indisponible

Le client tente `/api/accidents`, puis un instantané statique
`public/data/accidents/<annee>.json`. Pour le générer (depuis un poste qui
accède à data.gouv.fr) :

```bash
npm run build:accidents          # toutes les années
npm run build:accidents -- 2025  # une année
```

Une année en erreur n'empêche pas l'affichage des autres (bandeau d'alerte).

## Bilan routier annuel (`/categorie/bilan`)

Rubrique d'aide à la décision : pour une année choisie (2020 → dernière année publiée),
elle croise accidentologie, vitesses mesurées et offre de transport, commune par commune,
en ratios par habitant et par km².

### Sources

| Donnée | Source | Rafraîchissement |
|---|---|---|
| Accidents corporels | `/api/accidents?annee=` (BAAC, data.gouv.fr) | annuel |
| Population, surface | Table statique `src/datasets/communes/communes.js` (INSEE via geo.api.gouv.fr, EPCI 243300316) | annuel (à relever à chaque millésime INSEE) |
| Contours des communes | DataHub `FV_COMMU_S` | référentiel |
| Offre actuelle | DataHub `SV_ARRET_P`, `SV_COULOIR_L`, `FV_TRVEL_L`, `CI_VCUB_P`, `ST_PARK_P`, `ST_IRVE_PDC_P`, `ST_ARCEAU_P`, `ST_AUTOPARTAGE_P` | quotidien |
| Vitesses et trafic | DataHub `PC_CAPTE_PONCT_P` (comptages ponctuels : `annee`, `insee`, `v85_vl`, `tmjo_tv`, `tmjo_pl`) | annuel |

### Endpoint `GET /api/bilan`

Agrège côté serveur (la clé `DATAHUB_API_KEY` reste côté serveur) et renvoie
`{ communes, jeuxManquants, comptages: { [annee]: { metropole, communes } }, misesAJour, generatedAt }`.
Cache CDN 24 h (`stale-while-revalidate` 7 j) ; 5 min seulement si un jeu manque.
Renvoie 503 si la clé n'est pas configurée (cas des déploiements Preview).

Limites des comptages ponctuels : les sites mesurés changent chaque année, les valeurs
annuelles sont donc une **tendance**, pas une série sur des points fixes. En 2021, le code
INSEE manque sur la plupart des enregistrements (rattachement par contour communal).
Les enregistrements d'année 1900 sont ignorés.

### Points de vigilance (règles explicites, `src/metrics/bilan.js`)

Communes de plus de 3 000 habitants, comparées à la moyenne métropolitaine (seuil 1,3) :

- **Vélo** : victimes à vélo / hab. ≥ 1,3 × moyenne et km cyclables / hab. < moyenne.
- **Piétons** : victimes piétonnes / hab. ≥ 1,3 × moyenne.
- **Transports en commun** : densité ≥ moyenne et arrêts / km² < moyenne / 1,3.
- **Sécurité** : accidents / hab. ≥ 1,5 × moyenne.
- **Vitesse** : V85 médiane > 50 km/h sur au moins 5 comptages de l'année.

Priorité « haute » à partir de 2 × la moyenne. Ce sont des pistes d'analyse, pas des diagnostics.
