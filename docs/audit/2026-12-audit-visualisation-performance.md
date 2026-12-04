# Audit — visualisation des données et performance (décembre 2026)

Périmètre : code de `main` au commit `f821bd8` (React 19 + Vite 8, Leaflet, Recharts,
TanStack Query, proxy Vercel `api/datahub`). 31 jeux DataHub déclarés dans
`src/datasets/registry.js`.

Mesures faites ici : build, taille du bundle, tests, lint. Requêtes DataHub mesurées
le 2026-12-04 sur le poste du développeur (`npm run audit:apis` + fetch direct) :
32/32 endpoints en HTTP 200, JSON valide, ~81 Mo au total pour le domaine Mobilité.

| Jeu | Taille | Téléchargement (direct) | Dans le navigateur (dev) |
|---|---|---|---|
| SV_CHEM_L — tracés TBM | 25,6 Mo | 6,4 s | 8,8 s |
| FV_TRONC_L — filaire voirie | 20,1 Mo | 19,8 s | 29,8 s |
| FV_TRVEL_L — aménagements cyclables | 12,9 Mo | 13,2 s | 17,9 s |
| FV_CARRE_P — carrefours routiers | 7,0 Mo | 11,6 s | 17,8 s |
| PC_CAPTE_PONCT_P, RH_PARCY_S | ~3,7 Mo chacun | 1,5–3,5 s | 5–6 s |
| les 26 autres | < 2,1 Mo | < 2,5 s | 1–8 s (file d'attente derrière les gros) |

Erreurs observées dans le navigateur : la première vague de requêtes était en
`net::ERR_ABORTED` (annulation au double montage StrictMode en dev, introduite par la
propagation de l'AbortSignal) et chaque jeu était marqué « ⚠ dégradé ». Corrigé.

---

## 1. Résumé

| Constat | Impact | Effort | Statut |
|---|---|---|---|
| Tous les jeux du domaine (26 en mobilité) sont téléchargés **en entier** au chargement, géométries et propriétés comprises | Très fort (plusieurs dizaines de Mo) | Moyen | Plan §4.2 |
| Proxy Vercel : réponse bufferisée, plafond **4,5 Mo** → les gros jeux échouent probablement en prod | Fort (jeux vides en prod) | Faible | **Corrigé (PR)** : streaming |
| Carte en SVG : un nœud DOM par objet, sans clustering | Fort (carte lente, mobile) | Faible | **Corrigé (PR)** : `preferCanvas` |
| Popup HTML générée pour chaque objet au chargement | Moyen | Faible | **Corrigé (PR)** : popup au clic |
| Point-dans-polygone recalculé par chaque graphique pour chaque objet | Moyen (CPU à chaque filtre) | Faible | **Corrigé (PR)** : cache par feature |
| `staleTime` 30 min et cache CDN 5 min pour **tout**, y compris le temps réel | Fort (données « temps réel » vieilles de 30 min) | Faible | **Corrigé (PR)** : 3 niveaux |
| Bundle unique 844 Ko (252 Ko gzip) | Moyen | Faible | **Corrigé (PR)** : Recharts chargé à part |
| Graphique VCub : `nbplaces` (places libres) traité comme une capacité | Chiffres faux | Faible | **Corrigé (PR)** |
| Calculs métiers dispersés dans `DashboardPage.jsx` (526 lignes), non testés | Moyen (justesse, maintenance) | Moyen | Plan §3 (formules posées en PR) |
| Plusieurs indicateurs mélangent des unités (points + lignes + polygones = « features ») | Lisibilité | Faible | Plan §3.3 |

## 2. Architecture actuelle

```
Navigateur ──► /api/datahub/geojson/features/<ID>  (Vercel, ajoute la clé)
                     └──► data.bordeaux-metropole.fr  (GeoJSON complet)
DashboardPage.jsx
  ├─ useDatasets (useQueries ×26)   → features brutes en mémoire
  ├─ useContours (FV_COMMU_S)        → résolveur commune (point-dans-polygone)
  ├─ 15 useMemo d'agrégation         → données des graphiques
  ├─ DashboardMap (Leaflet GeoJSON)  → tous les objets dessinés
  └─ ChartGrid (Recharts)            → 9 à 10 graphiques en barres
```

Points solides : séparation registre / chargement / UI, TanStack Query (retry, dédup),
clé API côté serveur, en-têtes de sécurité, 84 tests verts.

Point faible structurel : **le navigateur fait tout** (téléchargement brut, géo-calcul,
agrégation, rendu). C'est là qu'est le gain, pas dans le langage.

## 3. Visualisation : formules de croisement

Les formules sont implémentées et testées dans `src/metrics/formulas.js`
(fonctions pures, `null` quand le calcul n'a pas de sens, jamais `NaN`).

### 3.1 Formules

| Indicateur | Formule | Sources croisées | Remarque |
|---|---|---|---|
| Taux d'occupation d'un parking | τ = (C − L) / C × 100 | `ST_PARK_P` (`total`, `libres`) | L borné à [0, C] |
| Occupation agrégée (commune, réseau) | τ̄ = Σ(Cᵢ − Lᵢ) / ΣCᵢ × 100 | `ST_PARK_P` × communes | **Pondérée** : la moyenne simple des τᵢ sur-pondère les petits parkings |
| Niveau de tension | fluide < 70 % ≤ tendu < 90 % ≤ saturé | dérivé de τ | Code couleur unique pour tous les graphiques |
| Disponibilité VCub | D = V / (V + P) × 100 | `CI_VCUB_P` (`nbvelos`, `nbplaces`) | `nbplaces` = places libres, pas la capacité : le graphique actuel les soustrait à tort (`nbplaces − nbvelos`) |
| Déséquilibre VCub | part des stations avec V = 0 ou P = 0 | `CI_VCUB_P` | Indicateur clé de rééquilibrage |
| Densité | x / surface (km²) ou x / km de voirie | tout jeu × `FV_COMMU_S` / `FV_TRONC_L` | Remplace les comptages bruts par commune, biaisés par la taille |
| Ratio offre / demande | offre / demande | ex. places `ST_PARK_P` / trafic `PC_CAPTE_P` (`mjo_val`) | Le proxy actuel « nombre de carrefours à feux » ne mesure pas la demande |
| Variation | Δ = (x₁ − x₀) / x₀ × 100 | séries historisées | Nécessite de stocker des relevés (§4.4) |
| Corrélation | r de Pearson | ex. km d'aménagements cyclables vs passages vélo, par commune | À afficher avec n et un nuage de points, jamais seul |
| Score normalisé | (x − min) / (max − min) × 100 | plusieurs indicateurs | Pour comparer des unités différentes (radar, heatmap) |

### 3.2 Anomalies relevées dans les graphiques actuels

1. **VCub par commune** : `occupes = nbplaces − nbvelos`. Dans le DataHub, `nbplaces`
   est le nombre de **places libres** (le libellé de popup le dit déjà). Le bon découpage
   est `vélos = nbvelos`, `places libres = nbplaces`, capacité = somme des deux.
   **Corrigé dans la PR.**
2. **Offre vs demande** (retiré, remplacé par l'occupation pondérée τ̄ par commune) : la « demande » est le nombre de carrefours à feux. C'est un
   indicateur de densité routière, pas de demande de stationnement. Proposition :
   trafic moyen jour ouvrable (`mjo_val` des compteurs) ou occupation réelle τ̄.
3. **Trafic vélo par zone** : somme de `comptage_5m` sur un instant T. Une photo de
   5 minutes varie énormément ; afficher plutôt passages/heure (`comptage_1h`) ou une
   moyenne glissante historisée.
4. **« Features par commune » / « Couverture par mode »** : additionnent des points,
   des lignes et des polygones. Le chiffre n'a pas d'unité métier. À remplacer par des
   indicateurs typés (nombre d'arrêts, km d'aménagements, places…).
5. **Comptages par commune** sans normalisation : Bordeaux arrive toujours en tête par
   effet de taille. Ajouter la densité (§3.1).

### 3.3 Proposition de lecture simplifiée

- **Rangée KPI orientée usager** au lieu de KPI techniques (« Jeux affichés »,
  « Features cartographiées ») : occupation parkings τ̄ en direct, vélos VCub
  disponibles, stations VCub vides/pleines, événements de circulation en cours.
  Chaque KPI avec sa formule en infobulle et l'heure de mise à jour.
- **Graphiques dynamiques** (cross-filtering) : un clic sur une commune dans un
  graphique filtre la carte et les autres graphiques (le reducer `zone` existe déjà).
- **Tableau dynamique** triable/filtrable (parkings : nom, commune, τ, libres,
  capacité, tension ; stations VCub : D, vides/pleines) avec export CSV.
- **Carte choroplèthe** par commune (densité ou τ̄) en plus des points.
- **Jauges** de tension (parkings, VCub) plutôt que barres empilées.
- **Panneau « Formules »** : chaque carte de graphique affiche sa formule et ses
  sources (le registre sait déjà quel jeu alimente quel graphique).

## 4. Performance

### 4.1 Mesures

| | Avant | Après PR |
|---|---|---|
| JS initial | 844 Ko (252 Ko gzip), 1 fichier | 452 Ko (139 Ko gzip) + Recharts 381 Ko (110 Ko gzip) chargé à part |
| Rendu carte | SVG, 1 nœud DOM par objet | Canvas |
| Popups | N chaînes HTML au chargement | Générée au clic |
| Résolution commune | k graphiques × N objets × point-dans-polygone | 1 fois par objet (cache) |
| Fraîcheur temps réel | jusqu'à 30 min (client) + 5 min (CDN) | 60 s + rafraîchissement auto |
| Gros jeux via le proxy | > 4,5 Mo bufferisé : refusé par Vercel | Streamé |

### 4.2 Le vrai goulot : le volume de données

Le navigateur télécharge et parse des GeoJSON complets (tracés TBM ≈ 25 Mo, filaire
de voirie, arceaux…) pour, au final, afficher des agrégats par commune. Leviers, par
ordre de rapport gain/effort :

1. **Agrégation côté serveur** : une route `/api/stats/<domaine>` qui calcule les
   indicateurs §3.1 et renvoie quelques Ko de JSON, mise en cache CDN (60 s temps réel,
   24 h référentiel). Les graphiques n'attendent plus la carte.
2. **Ne demander que les champs utiles** au DataHub (paramètres d'attributs / filtres
   de l'API WFS-GeoJSON, à vérifier sur la doc DataHub) et simplifier les géométries.
3. **Tuiles vectorielles** (PMTiles générées par une tâche planifiée, ou rendu WebGL
   avec MapLibre GL) pour les référentiels lourds : la carte ne charge que ce qui est
   visible au zoom courant.
4. **Clustering** des points (supercluster) pour arrêts, arceaux, IRVE.
5. **Chargement à la demande** : une couche n'est téléchargée que lorsqu'elle est
   activée dans la légende (aujourd'hui tout part au démarrage).

### 4.3 « Passer en Rust ou autre ? » — évaluation

| Option | Gain attendu ici | Verdict |
|---|---|---|
| Réécrire le front en Rust/WASM (Leptos, Yew) | Quasi nul : le temps est passé en réseau, parsing JSON et rendu DOM, que le WASM ne supprime pas | Non |
| Module WASM pour le géo-calcul (point-dans-polygone) | Faible : 28 communes, désormais calculé une fois par objet ; JS suffit | Non (sauf si le volume ×10) |
| Backend Rust ou Go pour agréger | Réel, mais le gain vient de **l'agrégation côté serveur**, pas du langage ; Node sur Vercel le fait déjà sans nouvelle stack | Pas maintenant |
| Pré-calcul + tuiles vectorielles (tâche planifiée, outil type tippecanoe/PMTiles) | Fort sur la carte | **Oui, étape 2** |
| Rendu WebGL (MapLibre GL / deck.gl) | Fort si on garde des dizaines de milliers d'objets | **Oui, étape 2–3** |
| SSR / framework (Next.js) | Faible : tableau de bord interactif sans enjeu SEO | Non |

Recommandation : rester en JavaScript, déplacer le calcul vers le serveur et la
préparation des données hors ligne. Un service Rust n'aurait de sens que si l'on
ingérait un flux continu à fort débit (ex. GTFS-RT de tout le réseau historisé à la
seconde), ce qui n'est pas le cas.

### 4.4 Historisation (pour les tendances et variations)

Le DataHub donne des instantanés. Pour des courbes d'évolution (occupation sur la
journée, trafic vélo sur la semaine), il faut stocker des relevés : tâche planifiée
Vercel (cron) toutes les 5–15 min qui écrit τ̄, D, comptages par commune dans une base
légère (Vercel Postgres/Neon, ou KV). Coût faible, et c'est ce qui débloque les
graphiques temporels et les corrélations sérieuses.

## 5. Feuille de route proposée

| Étape | Contenu | Risque |
|---|---|---|
| 1b (fait) | Référentiels lourds sans graphique (filaire voirie, tracés TBM, carrefours routiers : ~54 Mo) non téléchargés tant qu'ils ne sont pas cochés ; annulations non comptées comme erreurs | Faible |
| 1 (PR ouverte) | Streaming proxy, fraîcheur par niveau, Canvas, popups paresseuses, cache commune, split Recharts, module de formules testé, correction VCub | Faible |
| 2 (fait, même PR) | KPI usager avec formule, volet « Formule et sources » sur chaque graphique, tableaux dynamiques (parkings, VCub) triables avec recherche et export CSV, cross-filtering par clic sur une commune, « offre / demande » remplacé par l'occupation pondérée par commune | Faible à moyen |
| 2b (fait) | Formules rendues en LaTeX (KaTeX) visibles sur chaque graphique + panneau « Formules et calculs » avec les valeurs du moment ; nuage de points + régression (Pearson, R²) ; anneaux de répartition (états VCub, tension parkings) ; histogrammes ; tableaux « indicateurs par commune » avec densités (surface calculée par la formule du lacet) en heatmap ; tableau des événements de circulation | Faible |
| 2c (fait) | Mesure prod du 2026-12-04 : tout jeu < 0,4 s (cache CDN HIT) sauf aménagements cyclables (13,5 Mo, MISS à chaque visite → ~8 s, trop lourd pour le cache CDN). GeoJSON allégé dans le proxy (`src/datasets/slimGeojson.js` : 6 décimales, Douglas-Peucker 1e-5°, champs techniques) : FV_TRVEL_L 13,5 → 7,6 Mo, RH_PARCY_S 3,9 → 0,7 Mo, contours 0,9 → 0,16 Mo | Faible |
| 3 | Route `/api/stats/<domaine>` (agrégats serveur), chargement des couches à la demande, clustering | Moyen |
| 4 | Historisation cron + graphiques temporels et corrélations | Moyen |
| 5 | Tuiles vectorielles / MapLibre GL pour les référentiels lourds | Moyen à élevé |
