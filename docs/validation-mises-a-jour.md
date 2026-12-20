# Validation des mises à jour automatiques (ADR 0020)

Cette procédure valide le mécanisme complet sur une machine dédiée, jamais sur
la bibliothèque de l'utilisateur. Elle couvre les quatre points demandés :

1. Installation d'une version installée vers la suivante.
2. Redémarrage de l'application après installation.
3. Conservation de la bibliothèque (favoris, historique, téléchargements, réglages).
4. Refus d'une signature invalide.

## Prérequis

- Une machine Windows propre ou un compte Windows dédié.
- Deux installeurs NSIS signés produits par le workflow `release.yml` en mode
  `test` : version N (ex. `0.2.0-rc.1`) et version N+1 (ex. `0.2.0-rc.2`).
- La clé publique de test est dans `apps/desktop/src-tauri/tauri.test.conf.json`.
- Le canal de prérelease sert `latest.json` sans authentification :
  `https://github.com/kevsi/tatami/releases/download/canal-rc/latest.json`.

## Étapes

### 1. Installation de la version N

1. Télécharger l'installeur NSIS de la version N.
2. Lancer l'installeur et suivre l'installation par utilisateur (`currentUser`).
3. Lancer l'application.
4. Ajouter au moins un favori, un signet et un téléchargement (un chapitre en
   `.cbz`) pour pouvoir vérifier la conservation.
5. Vérifier que `etat_maj` affiche la version N et `disponible: null` au premier
   lancement (aucune vérification automatique n'a encore eu lieu).

### 2. Mise à jour vers N+1

1. Dans les Réglages, section « Mises à jour », cliquer « Rechercher des mises à
   jour ».
2. Vérifier que la version N+1 est annoncée avec ses notes de version.
3. Cliquer « Télécharger et installer » et confirmer la fermeture.
4. L'application se ferme, l'installeur s'exécute en mode passif, puis se
   relance automatiquement.
5. Vérifier que la version affichée est N+1.

### 3. Conservation de la bibliothèque

Après redémarrage, vérifier :

- Les favoris sont toujours présents.
- L'historique de lecture est conservé.
- Les téléchargements (`.cbz`) sont toujours lisibles.
- Les réglages (thème, langue, dossier de téléchargement) sont conservés.
- Le moteur (JVM) démarre et les sources sont toujours listées.

### 4. Refus d'une signature invalide

1. Construire un installeur altéré (modifier un octet de l'installeur NSIS).
2. Re-signer avec une clé différente ou ne pas re-signer.
3. Modifier `latest.json` pour pointer vers cet installeur altéré.
4. Tenter la mise à jour.
5. Vérifier que l'application affiche le code d'erreur `signature` et qu'**aucune**
   installation n'a eu lieu.

### 5. Refus d'une version inférieure

1. Modifier `latest.json` pour annoncer une version inférieure à la version
   courante.
2. Vérifier que l'application se déclare à jour (pas de mise à jour proposée).

### 6. Endpoint injoignable

1. Configurer l'endpoint vers une URL inexistante.
2. Vérifier que le code d'erreur `reseau` est affiché.

## Résultats attendus

- Installation : réussie, sans erreur SmartScreen (en production, après SignPath).
- Redémarrage : automatique, application fonctionnelle.
- Conservation : aucune perte de données.
- Signature invalide : refus, code `signature`, aucune installation.
- Version inférieure : pas de mise à jour proposée.
- Endpoint injoignable : code `reseau`.

## Cas complémentaires (plan M5)

### 7. Signature altérée dans `latest.json`

1. Modifier **un seul caractère** de la valeur `signature` du manifeste.
2. Tenter la mise à jour.
3. Attendu : refus, code `signature`, aucune installation, application utilisable.

### 8. Octet modifié dans l'installeur

1. Altérer un octet du payload (l'installeur) **après** signature, sans toucher
   au manifeste.
2. Tenter la mise à jour.
3. Attendu : refus à la vérification, aucune installation. C'est le cas qui
   distingue « signature du manifeste » de « intégrité du fichier téléchargé ».

### 9. Fréquence des vérifications automatiques

La vérification automatique part **5 s après le montage**, au plus **une par
24 h**, si l'interrupteur est actif (`lib/maj.ts`, `doitVerifierAuto`, testé).

1. Vider `tatami.updater.dernier`, démarrer : le compteur du serveur de test
   augmente de **1**.
2. Redémarrer aussitôt : le compteur ne bouge **pas**.
3. Cliquer « Rechercher des mises à jour » : **+1**.
4. Décocher l'interrupteur, remettre `dernier` à vide, redémarrer : **0**
   requête automatique.

### 10. File de téléchargement active

1. Lancer un lot de téléchargement, puis vérifier la mise à jour.
2. Attendu : le bouton d'installation est **désactivé** et une ligne explique
   que la file est active (`maj.file.active`).
3. Après la fin de la file : bouton actif.
4. Après installation : aucun `.part` ni transaction ouverte dans le dossier de
   téléchargement, et l'application redémarre sur la nouvelle version.

### Ce qui reste bloqué

Les scénarios 1 à 3 et l'installation réelle exigent un **compte Windows dédié
ou une VM**, deux installeurs NSIS signés (rc.1 et rc.2) et la clé de test de
l'updater : ce sont des prérequis humains, pas du code. Les scénarios de
détection et de refus au niveau `check()` se rejouent sans installation avec le
banc local (`.mesures/maj/` : serveur de manifestes signés sur 127.0.0.1:8799 et
scénarios `detection`, `inferieure`, `sigalteree`, `octetsalteres`,
`endpointeteint`, `signedmismatch`).

## Automatisation

Les tests unitaires Rust (`cargo test --lib maj`) couvrent la classification des
erreurs (`classer`) et l'état vide. Le test de publication
(`cargo test --test signature_installeur -- --ignored`) vérifie que la signature
minisign correspond à l'installeur. Le test E2E `e2e/pilote-maj.mjs` vérifie
l'affichage de la section et le clic sur « Rechercher des mises à jour ».

## Versions concernées par les mises à jour

- **Canal stable** : versions publiées (non prérelease) via GitHub Releases.
  Endpoint : `https://github.com/kevsi/tatami/releases/latest/download/latest.json`.
  Cible : `windows-x86_64`, installeur NSIS.
- **Canal de test (prérelease)** : versions `0.2.0-rc.x` et suivantes.
  Endpoint : `https://github.com/kevsi/tatami/releases/download/canal-rc/latest.json`.
- **Versions non concernées** : la 0.1.0 et toute version installée avant
  l'intégration de l'updater ne peuvent pas se mettre à jour automatiquement :
  la première version avec updater (0.2.0) s'installe manuellement une fois.
- **Moteur** : la mise à jour du moteur (JVM) reste manuelle via la CLI
  `tatami-moteur` avec un manifeste signé fourni par l'utilisateur. Elle n'est
  pas concernée par ce mécanisme.

## Banc local sans installation (mesuré le 2026-12-19)

Prérequis : le serveur de manifestes `.mesures/maj/serveur.cjs`
(`127.0.0.1:8799`), l'app construite avec `tauri.test.conf.json` **plus** une
surcharge locale

```
pnpm tauri dev -c src-tauri/tauri.test.conf.json -c ../../.mesures/maj/tauri.maj-local.conf.json
```

La clé publique du serveur local n'est pas celle de `tauri.test.conf.json` : ne
pas modifier celle du dépôt, elle sert peut-être aux vraies `rc`. Les scénarios
du serveur doivent annoncer une version **supérieure** au binaire testé (avec
`0.2.0-rc.6` pour un binaire `0.2.0`, tout se lit « à jour » avant même la
signature).

Résultats au niveau vérification (`check()`) :

| scénario | attendu | mesuré |
|---|---|---|
| `detection` | mise à jour proposée | « La version 0.2.1 est disponible. » + bouton |
| `inferieure` | rien | rien |
| `sigalteree`, `octetsalteres`, `signedmismatch` | refus | mise à jour **proposée** : la signature n'est contrôlée qu'au téléchargement |
| `endpointeteint` | erreur réseau | « La page des versions est injoignable… » |

Résultats en allant jusqu'à « Télécharger et installer » (payload factice de
40 octets, `window.confirm` forcé car le dialogue natif n'est pas cliquable en
CDP) :

- `sigalteree` → « La mise à jour n'a pas pu être vérifiée (signature absente ou invalide). Rien n'a été installé. »
- `octetsalteres` → même message.
- `signedmismatch` → « La vérification a échoué. Réessayez plus tard. » Le plugin, lui, dit « signed for version 0.3.0-fausse but the update endpoint announced version 0.2.1 » : la classification du cœur ne reconnaît pas encore cette variante (point ouvert). Aucune installation n'a eu lieu dans les trois cas.

Ce que ce banc **ne prouve pas** : l'installation réelle, le redémarrage, la
conservation des données, la fréquence et la file active. Ils demandent un
compte Windows dédié (ou une VM) et deux installeurs NSIS signés (`rc.1`,
`rc.2`).
