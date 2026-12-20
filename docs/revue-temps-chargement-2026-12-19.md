# Revue des temps de chargement — 2026-12-19

Machine de mesure : portable Windows 10, i5-6200U, 12 Go de RAM (4 processeurs
logiques). Application lancée en `pnpm tauri dev` (webview CDP 9223, Next sur
3001), moteur JVM vivant. Les `invoke` et les réponses `page/<jeton>` /
`cover/<jeton>` traversent les mêmes chemins Rust et moteur que l'artefact
livré ; **seul le rendu React est majoré** par `jsxDEV` (cf. la mesure
2026-10-19 : bascule de chapitre ~1,8 s en dev contre 10–76 ms sur `out/`).
Une mesure de l'accueil rechargé est donnée pour ordre de grandeur.

Scripts (hors dépôt) : `.mesures/revue-perf.cjs`, `.mesures/revue-perf-cache.cjs`,
`.mesures/revue-perf-ui.cjs`, `.mesures/revue-perf-contention.cjs`.
Résultats bruts : `.mesures/revue-perf*-2026-12-19.json`.

## 1. Résumé

| # | Constat mesuré | Impact |
|---|---|---|
| 1 | Cache disque : **5–40 ms**. Réseau : **0,27–3,5 s**. | Facteur **15 à 250** — le cache fait son travail. |
| 2 | **Couvertures sérialisées** sur une même source : 8 couvertures en **3,09 s** (SUSHISCAN), **1,21 s** (LELSCANVF). | 24 couvertures d'un catalogue ≈ **9 s** pour SUSHISCAN. |
| 3 | **`pages refresh: true` bloque les images** du chapitre ouvert en même temps : 1,63 s → **2,94 s** (LELSCANVF), 0,55 s → **1,87 s** (SUSHISCAN). | +0,5 à +1,5 s sur la première page d'un chapitre ouvert depuis le cache. |
| 4 | Revalidation d'arrière-plan **sans seuil de fraîcheur** : tout `cacheAt`, même vieux de 1 s, relance le réseau. | Trafic inutile, verrous de source pris, 2 rafraîchissements simultanés sur une fiche. |
| 5 | Images froides **1,0–1,5 s** pièce ; 3 froides en parallèle ≈ **0,55–1,9 s** ; chaudes **10–21 ms**. | La concurrence fonctionne (6 images / 6 workers / fenêtre 6). |
| 6 | Accueil : `list_sources` 71 ms, `list_recent` 10 ms, `list_favorites` 7 ms, `list_library` 8 ms ; grille remplie en ~2 s en dev. | Base locale négligeable ; la découverte attend **toutes** ses sources (plafond 20 s). |

## 2. Mesures

### 2.1 Données locales (IPC + SQLite)

| Commande | Temps | Résultat |
|---|---|---|
| `list_sources` | **71 ms** | 1 397 sources |
| `list_recent` | **10 ms** | 20 entrées |
| `list_favorites` | **7 ms** | 10 entrées |
| `list_library` | **8 ms** | 0 entrée |

### 2.2 Métadonnées : cache disque (`MetaCache`) contre réseau

Premier appel = cache absent (réseau). Appel « refresh » = réseau forcé.
Appel suivant sans `refresh` = coup de cache réel.

| Source | `latest` réseau | `details` réseau | `chapters` réseau | `pages` réseau |
|---|---|---|---|---|
| SCANVF | 1 119–1 898 ms | 799–936 ms | 897–948 ms | 819–718 ms |
| SUSHISCAN | 293–1 576 ms | 286–292 ms | 277–271 ms | 294–347 ms |
| LELSCANVF | 2 091–3 494 ms | 683–768 ms | 733–1 139 ms | 1 077 ms |

Coups de cache disque mesurés ensuite :

| Commande | Temps | Détail |
|---|---|---|
| `latest` | **7–13 ms** | 24 cartes, jetons de couverture réinjectés |
| `details` | **5–7 ms** | |
| `chapters` | **6–40 ms** | 1 207 chapitres SCANVF en 40 ms |
| `pages` | **7–19 ms** | dimensions des pages déjà chargées incluses |

Taille du cache constatée : `cache/meta` 687 fichiers / 4,6 Mo ; images
`page-*.bin` 1 611 fichiers / 298,8 Mo (plafonds : 2 048 pages, 384
couvertures, âge max 7 jours pour les métadonnées).

### 2.3 Images

| Source | Page froide seule | 3 pages froides en parallèle | Page chaude (mémoire / disque) |
|---|---|---|---|
| SCANVF | **1 107 ms** (1532×1100) | 554–755 ms | 19–21 / 15–18 ms |
| SUSHISCAN | **1 484 ms** (1920×3014) | 1 054–1 262 ms | 14–16 / 10–16 ms |
| LELSCANVF | **1 318 ms** (800×1138) | 1 879–1 914 ms | 11–15 / 12–14 ms |

La mesure « 4 en parallèle » contenait la page déjà chaude (≈ 2 ms) ; les trois
autres sont les chiffres ci-dessus. Les images parallélisent donc bien (sauf
LELSCANVF, où trois pages froides prennent plus longtemps qu'une seule —
bande passante ou limitation du site).

Couvertures, 8 demandées en parallèle pour la même source :

| Source | Froides (ms, ordre d'arrivée) | Chaudes |
|---|---|---|
| SCANVF | 853 × 8 (toutes ensemble) | 9–10 ms |
| SUSHISCAN | 214, 404, 688, 1 408, 1 849, 2 389, 2 682, 3 089 | 9–29 ms |
| LELSCANVF | 149, 283, 433, 568, 711, 860, 1 056, 1 206 | 10–20 ms |

L'escalier régulier SUSHISCAN / LELSCANVF est la signature d'un traitement
**séquentiel** : une couverture après l'autre pour une même source.

### 2.4 Contention `pages refresh: true` / image

Sur un chapitre ouvert depuis le cache disque (donc `rafraichirPages` part),
image froide seule contre image froide lancée en même temps que le
rafraîchissement :

| Source | Image seule | Image + `pages refresh: true` | Durée du refresh |
|---|---|---|---|
| SCANVF | 1 017 ms | **1 094 ms** | 477 ms |
| SUSHISCAN | 547 ms | **1 866 ms** | 558 ms |
| LELSCANVF | 1 632 ms | **2 938 ms** | 1 482 ms |

LELSCANVF : 1,63 s + 1,48 s ≈ 2,94 s ; l'image a attendu le refresh. SUSHISCAN :
même schéma (0,56 s puis ~1,3 s). SCANVF : pas de contention visible (le
rapper de source a probablement été libéré avant le début du téléchargement).
Une mesure par cas (`n = 1`), à confirmer sur d'autres sources.

### 2.5 Accueil rechargé (dev)

Après `reload` : 0 carte à 1,0 s, **15 cartes / 15 vignettes décodées à 2,0 s**,
puis stable à 4 s et 7 s. En dev, React et `jsxDEV` pèsent dans ces 2 s ; le
chemin de données est une passe de 6 `latest` en parallèle (6 = `ACCUEIL_SOURCES_MAX`,
plafond `DELAI_DECOUVERTE_S = 20 s`), qui attend **toutes** les réponses
(`Promise.allSettled`).

## 3. Goulots et corrections proposées

### P1 — Les couvertures d'une même source sont sérialisées (gain le plus net)

**Preuve** : escalier ci-dessus ; code : `Server.kt`, branche `"fetchCover"`
(≈ L1592) — `fetch_octets` est appelé **dans** `pool.avec(parseSource(...))`,
donc sous le verrou par source. `fetchImage` (≈ L1636) a déjà été sorti du
verrou (ADR 0019 : `pool.horsVerrou` + garde de signature qui rejoue sous
verrou si les octets ne sont pas une image).

**Correction** : appliquer le même motif à `fetchCover` — calculer le référent
et télécharger dans `pool.horsVerrou`, garder le repli `pool.avec` si
`estImageProbable` est faux.

**Gain attendu** : 8 couvertures ≈ 0,4–0,8 s au lieu de 1,2–3,1 s ; un
catalogue de 24 cartes SUSHISCAN ≈ 1,5–2,5 s au lieu de ~9 s.

### P2 — Revalidation immédiate de toute entrée en cache

**Preuve** : `page.tsx` déclenche `rafraichirCatalogue` (L3904),
`rafraichirDetailsFiche` (L4377), `rafraichirChapitres` (L4419) et
`rafraichirPages` (L5745/L5751) dès que `r.cacheAt` est présent, **sans
comparer son âge**. Or `MetaCache` garde 7 jours et `cacheAt` est la date
d'écriture. Conséquences mesurées ou déduites :
- ouvrir un chapitre depuis le cache déclenche `pages refresh: true` pendant le
  chargement des images → contention mesurée en §2.4 (jusqu'à +1,5 s) ;
- ouvrir une fiche depuis le cache déclenche `details` **et** `chapters`
  réseau en parallèle, sérialisés par le verrou de source (0,3–0,9 s × 2) ;
- revenir sur un catalogue ou une fiche consultée il y a quelques secondes
  refait un appel réseau.

**Correction** : un seuil de fraîcheur par genre (par exemple 10–30 min pour
`latest`, `chapters` et `pages`, quelques heures pour `details`), comparé à
`Date.now() - cacheAt`, avant de lancer un rafraîchissement d'arrière-plan. Le
repli réseau reste entier, seul le déclenchement automatique est borné. Test
unitaire sur une fonction pure `aRevalider(cacheAt, seuil)`, et garde-fou dans
`hooks:check` / tests si possible.

**Gain attendu** : chapitre ouvert depuis le cache ≈ 1,0–1,6 s jusqu'à la
première image au lieu de jusqu'à 2,9 s ; fiche rouverte : 0 appel réseau au
lieu de 2.

### P3 — Un seul rafraîchissement à la fois par source (si P2 laisse des cas)

Si la revalidation d'une fiche est conservée, enchaîner `details` puis
`chapters` (ou n'en lancer qu'un) au lieu de deux appels parallèles que le
moteur sérialise de toute façon, et ne jamais lancer un rafraîchissement de
source pendant qu'un chapitre de cette source télécharge ses images. Les deux
points disparaissent en pratique avec le seuil de P2 pour les ouvertures
rapprochées.

### P4 — Découverte : attendre la source la plus lente

`demanderCartes` rassemble six `latest` avec `Promise.allSettled` et ne rend
rien avant la dernière réponse ; le délai par source est plafonné à 20 s
(`DELAI_DECOUVERTE_S`). Une source morte ou lente retient donc toute la
grille jusqu'à 20 s. Piste : rendre les cartes au fil des réponses (avec un
court délai d'agrégation pour garder l'ordre), ou plafonner la découverte à
8–10 s. Nominal mesuré en dev : 15 cartes en ~2 s.

### Ce qui est déjà bien réglé

- **Concurrence alignée** : fenêtre lecteur 6 (`FENETRE_TELECHARGEMENT`),
  sémaphore images 6 (`LIMITES_IMAGES`), workers moteur 6
  (`availableProcessors + 2`, ici 4 + 2), politesse 300 ms par source.
- **Préchargement** : 6 pages devant la page courante (2 hors fenêtre) ; aucune
  requête pour le chapitre entier.
- **Cache chaud** : lecture disque en 10–21 ms par image, `pages` en 7–19 ms.
- **Base locale** : 7–71 ms sur toutes les commandes de lecture.

## 4. Points à confirmer

- Couvertures SCANVF : les 8 arrivent exactement à 853 ms — suspect (traitement
  par lot côté site ou coïncidence de mesure), à refaire avec plus d'échantillons.
- Contention P2 : une seule passe par source ; reproduire sur d'autres sources
  avant de conclure que toutes les sources natives sont concernées.
- Rendu de l'accueil mesuré en dev uniquement ; sur l'artefact `out/` il faut
  s'attendre à moins que 2 s pour l'affichage, le coût des 6 `latest` restant.
- `lire_dims` relit tout le fichier image au premier accès après un
  redémarrage (non mesuré) ; un cache de dimensions sur disque éviterait cette
  lecture si le délai devenait visible.

## 5. Corrections appliquées (même jour)

Les quatre propositions ont été corrigées et vérifiées sur l'application réelle
(export `out/` servi sur 3001, webview CDP 9223, moteur reconstruit dans
`engine/dist/`). Aucun commit créé.

### P1 — couvertures hors du verrou de source

- `engine/src/main/kotlin/org/tatami/engine/Server.kt` : facteur commun
  `internal suspend fun recupererImage` (téléchargement dans `pool.horsVerrou`,
  garde de signature qui rejoue sous `pool.avec` si les octets ne sont pas une
  image), utilisé par `fetchCover` **et** `fetchImage`.
- Tests : `ParserPoolHorsVerrouTest` (4 tests) — « ne tient pas le verrou
  pendant une image » et « rejoue sous le verrou des octets qui ne sont pas une
  image ». Preuve rouge : en remettant `pool.avec` dans `recupererImage`, le
  test « ne tient pas le verrou » échoue (`expected: not <null>`) ; restauré :
  `gradle test --rerun-tasks` → **228 tests, 0 échec, 43 fichiers XML**,
  `ParserPoolHorsVerrouTest` 4/4 en 2,095 s.
- Mesure (`.mesures/revue-perf-corrections-2026-12-19.json`) : SUSHISCAN 8/8
  couvertures en **2 819 ms** pour une somme des latences individuelles de
  18 762 ms (recouvrement ≈ ×6,7) ; LELSCANVF 8/8 en **1 598 ms** pour une
  somme de 9 889 ms (≈ ×6,2). Le journal (`app2-out.log`) montre les départs
  des 8 requêtes groupés en **8 ms** (SUSHISCAN) et **42 ms** (LELSCANVF).
  `cacheSupprime=0` dans le script (les noms `page-*.bin` n'ont pas pu être
  déduits des jetons) ; les durées individuelles de 0,8–2,8 s excluent le cache
  chaud (9–29 ms relevés dans la revue) et le journal porte les départs
  simultanés (`id=fetchCover-<epoch ms>-<n>`).

### P2 — seuil de fraîcheur avant revalidation

- `apps/desktop/lib/revalidation.ts` : `FRAICHEUR_REVALIDATION_MS` (catalogue
  15 min, chapitres 15 min, pages 30 min, fiche 4 h) et
  `aRevalider(cacheAt, genre, maintenant)` ; date absente, nulle, non finie,
  antérieure à 1970 ou future → pas de revalidation.
- `apps/desktop/app/page.tsx` : les quatre déclenchements de revalidation
  (catalogue, fiche, chapitres, pages) passent par `aRevalider`.
- Tests : 7 dans `lib/revalidation.test.ts`. Preuve rouge : `aRevalider`
  neutralisée en `maintenant - cacheAt >= 0` → tests rouges, restaurée → verts.
- Mesure P2 (`.mesures/verif-p2-p3-2026-12-19.json`) : cache `pages` frais
  (`at = 1797694276773`, 22 pages, `MANGASORIGINES` / Study Group ch. 1) ;
  ouverture par « Reprendre » puis attente de **5 087 ms** après la première
  image → `at` inchangé (`revalidee: false`).

### P3 — revalidation sérialisée et différée

- `lib/revalidation.ts` : `enfilerParSource` (file par source, un échec ne
  bloque pas la suite) ; `page.tsx` enveloppe `rafraichirChapitres`,
  `rafraichirDetailsFiche`, `rafraichirPages`, `rafraichirCatalogue`,
  `chapitreParUrlFrais` et `chapitresAvecReprise`.
- `rafraichirPages` n'est plus appelé dans `openReaderAt` : il est posé dans
  `pagesARevalider` et `lancerPagesEnAttente` le déclenche au premier décodage
  (`noterDims` → `onLoad`) ou à la première erreur de page
  (`noterPagesEnErreur`).
- Mesure P3 : `at` reculé de 2 h dans le meta
  (`atPose = 1797687086074`). Clic « Reprendre » → lecteur à 1 248 ms, première
  image décodée à 1 276 ms, meta réécrit à 2 980 ms avec
  `at = 1797694292008`, soit **1 704 ms après le décodage** et
  `ordre: "apres_decodage"`.

### P4 — découverte progressive et plafonnée

- `apps/desktop/lib/accueil-decouverte.ts` : `ajouterSansDoublons` (ordre des
  existants conservé, doublons par clé, borne du total) + 2 tests.
- `page.tsx` : `DELAI_DECOUVERTE_S` 20 s → **10 s** (et non 8 : `list_timeout`
  côté Rust relève tout `timeout_secs` < 10 s à 10 s — la constante a été
  alignée sur ce plancher après la mesure) ; `demanderCartes` accepte
  `surArrivee` et `chargerDecouverte` accumule au fil des réponses. La grille
  suit l'accumulation quand la sélection change ou que la grille est vide ;
  sinon l'ancienne grille reste jusqu'à l'assemblage final.
- Mesure (`.mesures/verif-p4-2026-12-19.json`, cache `lt_*` vidé au préalable) :
  0 carte à 138 ms, **19 cartes à 789 ms** (MANGASORIGINES seule), alors que
  les autres sources répondent vers 15:33:30,5–32,2 (3 à 4,5 s après le début
  de la passe) et que TOONKOTSU échoue vers 15:33:38,9 (challenge non résolu).
  La grille finale (19 cartes, sources mélangées) remplace la grille partielle
  sans en changer le nombre — d'où le relevé du DOM quelques secondes plus
  tard.

### Portes après corrections

- `apps/desktop` (depuis `apps/desktop`, via `cmd /c "pnpm ..."`) :
  `typecheck`, `lint` (**0 erreur, 5 avertissements**), `i18n:check`
  (496 clés FR/EN), `hooks:check`, `chemins:check`, `libelles:check`,
  `francais:check`, `styles:check` (221 classes, 80 variables), `pages:check`,
  `perso:check`, `lecteur:check`, `arrondi:check`, `ipc:check`,
  `moteur:check`, `test` (**254 passés, 0 échec**) et `build` : **code 0** pour
  les 16.
- Moteur : `gradle test --rerun-tasks` → **BUILD SUCCESSFUL**, 228 tests,
  0 échec, 43 fichiers XML.
- Limites : P2/P3 mesurés sur une seule source (MANGASORIGINES) ; la passe P4
  attend encore la source la plus lente pour l'assemblage final (TOONKOTSU et
  son challenge au-delà de 10 s), mais la grille est déjà peinte à 789 ms. La
  constante P4 a été posée à 8 puis portée à 10 après la mesure ; `list_timeout`
  relevant déjà 8 à 10, le comportement est identique. Aucun commit créé.
