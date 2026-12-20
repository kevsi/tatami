# Mises à jour de Tatami

Runbook de la mise à jour de l'application (updater Tauri, ADR 0020). Le
parcours de validation utilisateur est dans
[`validation-mises-a-jour.md`](validation-mises-a-jour.md).

## Deux mécanismes distincts

| Mécanisme | Protège | Outil |
|---|---|---|
| Mise à jour de **l'application** | l'installeur NSIS téléchargé | `tauri-plugin-updater` + signature **minisign** (`latest.json`) |
| Mise à jour du **moteur de sources** | le JAR du moteur | CLI `tatami-moteur` + manifeste signé fourni par l'utilisateur |

Ce document traite le premier. Le second ne passe pas par l'application.

## Clés

- Clé privée minisign : variable `TAURI_SIGNING_PRIVATE_KEY`, son mot de passe
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. En CI elles vivent dans
  l'environnement GitHub `release-test` (`release.yml`), jamais dans le dépôt.
- Clé publique correspondante : `plugins.updater.pubkey` de
  `src-tauri/tauri.conf.json` (production) et `tauri.test.conf.json` (test).
- **Sauvegarder la clé privée hors du dépôt** : une clé perdue rend les
  installations existantes impossibles à mettre à jour (il faudrait réinstaller
  à la main).

## Canaux

- **Stable** : release publiée, endpoint
  `https://github.com/kevsi/tatami/releases/latest/download/latest.json`.
- **Test / prérelease** : release à tag fixe `canal-rc` qui ne porte que
  `latest.json`, réécrit à chaque build. Endpoint
  `https://github.com/kevsi/tatami/releases/download/canal-rc/latest.json`.
  Une prérelease n'est jamais servie par `releases/latest`.

## Rejouer une release à la main

Prérequis : installeurs construits et signés (`.sig` à côté de chacun).

```powershell
# 1. Construire (clé de test en environnement)
$env:TAURI_SIGNING_PRIVATE_KEY = '...'
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '...'
pnpm -C apps/desktop tauri build --config src-tauri/tauri.test.conf.json --config <overlay-json>

# 2. Préparer latest.json + SHA256SUMS.txt (refuse une sortie incomplète,
#    vérifie que chaque installeur a une .sig minisign non vide)
powershell -ExecutionPolicy Bypass -File scripts/preparer-release.ps1 `
    -Version 0.2.0-rc.2 -Tag v0.2.0-rc.2 -Depot kevsi/tatami -Notes "Build de test"

# 3. Vérifier la cryptographie : la .sig publiée doit correspondre à l'installeur
$env:TATAMI_MANIFESTE = (Resolve-Path dist-release/latest.json).Path
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --test signature_installeur -- --ignored --nocapture
```

L'`overlay` est le fichier de configuration qui porte l'endpoint du canal (le
workflow le génère) : sans lui, le binaire embarqué pointe l'endpoint de
production.

## Publier

1. Téléverser sur la release du tag : NSIS `-setup.exe`, sa `.sig`, le MSI et sa
   `.sig` quand il existe (une prérelease non numérique ne peut pas produire de
   MSI), `latest.json`, `SHA256SUMS.txt`.
2. Pour le canal de test, réécrire `latest.json` de la release `canal-rc`.
3. Vérifier les artefacts publiés (taille, SHA-256, `.sig` non vide) avant
   d'annoncer.

## Retour arrière

L'updater refuse une version **inférieure** : on ne « rétrograde » pas en
republiant l'ancien manifeste. En cas de release fautive, publier une version
**supérieure** corrigée (0.2.0-rc.3, ou 0.2.1) et la pousser sur le canal.

## Signature Authenticode (Windows)

La signature Authenticode de l'exe et de l'installeur (signtool ou SignPath)
est **distincte** de la signature minisign ci-dessus : elle sert la confiance
Windows/SmartScreen, pas l'updater. La procédure de production est `À VÉRIFIER`
tant que le projet SignPath n'est pas configuré (voir [`../CODE_SIGNING.md`](../CODE_SIGNING.md)).
Un certificat de test auto-signé ne donne jamais `Valid` : il prouve la chaîne
d'outils, pas la confiance.
