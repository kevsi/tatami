// Porte : un type TypeScript déclaré pour la charge utile d'une commande Tauri
// doit nommer **exactement** les champs que la structure Rust sérialise.
//
// Mesuré le 2026-10-09 : `type Progression` était déclaré en camelCase
// (`chapterUrl`, `pageIndex`…) alors que `HistoryEntry` ne porte qu'un
// `#[derive(Serialize)]` **sans** `rename_all`, donc le cœur envoie
// `chapter_url`, `page_index`. Résultat : `progression.chapterUrl` valait
// `undefined`, `repriseUtile()` renvoyait `false`, et ni le marqueur de chapitre
// courant ni le bouton « reprendre » n'apparaissaient — sans qu'`invoke<Progression>`
// ni `tsc` ne signale quoi que ce soit. Un `invoke<Type>` est une **affirmation** :
// rien ne la vérifie, donc il faut une porte.
//
// ## Deuxième contrat, vérifié depuis le 2026-12-19 : les NOMS D'ARGUMENTS
//
// Mesuré ce jour-là : le filtre de langue de la recherche globale envoyait
// `sources: [...]` alors que la commande Rust attend `sources_demandees`. Tauri
// ignore **silencieusement** une clé qui ne correspond à aucun paramètre : la
// recherche interrogeait toutes les sources (272 mesurées, 120 s) pendant que
// l'utilisateur voyait des résultats d'autres sources que celles filtrées.
// Aucun compilateur ne relie les deux fichiers, donc la porte le fait : chaque
// clé d'un `invoke('commande', { … })` doit être le camelCase d'un paramètre de
// la commande (les paramètres injectés par Tauri — `State`, `AppHandle`… — ne
// voyagent pas depuis l'interface). Le sens inverse (un paramètre Rust non
// fourni) n'est **pas** signalé : la plupart sont des `Option` omis à dessein.
//
// Chaque paire (type TS ↔ struct Rust) est déclarée ici, avec son fichier. C'est
// une liste explicite plutôt qu'une heuristique : une règle automatique sur
// « tous les `invoke<T>` » ne saurait pas distinguer un type de charge utile
// d'un type local, et produirait des faux positifs qu'on finirait par ignorer.
//
// Ordre de grandeur attendu à l'échec : nom du type, champ TS, champ Rust le
// plus proche — pour que le message dise quoi corriger.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const APP = join(ICI, '..', 'app');
const SRC_TAURI = join(ICI, '..', 'src-tauri', 'src');
// scripts/ → desktop/ → apps/ → racine du dépôt.
const CONTRAT = join(ICI, '..', '..', '..', 'contract', 'protocol.json');
const protocole = JSON.parse(readFileSync(CONTRAT, 'utf8'));

/**
 * Paires déclarées : type TypeScript, structure Rust, fichier Rust.
 *
 * Étendue le 2026-10-15 : elle ne couvrait qu'**une** paire sur 26 charges utiles
 * déclarées à la main dans `page.tsx`. Un `invoke<Type>` reste une affirmation,
 * donc une porte qui n'en regarde qu'un sur treize laisse passer tous les autres.
 *
 * Chaque entrée a été relevée **à la main** sur les deux fichiers, jamais devinée :
 * c'est ce que le test de cette porte (`ipc:check` couplé à `cargo test`) sert à
 * vérifier. Les types qui n'ont pas de structure Rust correspondante — parce que
 * le cœur renvoie du JSON brut, ou parce que le type est une projection de
 * l'interface — sont traités plus bas, ou explicitement exclus.
 */
const PAIRES = [
  ['Progression', 'HistoryEntry', 'store.rs'],
  ['Favorite', 'Favorite', 'store.rs'],
  ['Category', 'Category', 'store.rs'],
  ['Bookmark', 'Bookmark', 'store.rs'],
  ['CustomSource', 'CustomSource', 'store.rs'],
  ['LibraryItem', 'LibraryItem', 'library.rs'],
  ['ImportRapport', 'ImportRapport', 'library.rs'],
  ['PlanReglages', 'ReglagesVue', 'scheduler.rs'],
  ['Progress', 'Progress', 'download.rs'],
  ['ResumeRecherche', 'Resume', 'recherche.rs'],
  ['EtatMaj', 'EtatMaj', 'maj.rs'],
  ['VersionDisponible', 'VersionDisponible', 'maj.rs'],
  ['ProgressionMaj', 'Progression', 'maj.rs'],
  ['RapportSauvegarde', 'RapportSauvegarde', 'backup.rs'],
];

/**
 * Le front entier, `app/*.ts(x)`, **pas seulement `page.tsx`**.
 *
 * Élargi le 2026-11-04 : le type `Page` a suivi la bande dans
 * `app/bande-lecteur.tsx`, et la porte — qui ne lisait que `page.tsx` a
 * annoncé « type introuvable » alors que le type existait, deux fichiers plus
 * loin. On lit `page.tsx` **en premier** pour que les messages citent le
 * fichier d'origine quand un type y est déclaré (l'ordre de la liste de
 * fichiers décide qui gagne), et on concatène les autres derrière. Les
 * commentaires citant un nom entre guillemets ne gênent pas : ils n'ont pas la
 * forme `type X = { … }`.
 */
function lireFront() {
  const principaux = ['page.tsx'];
  const autres = readdirSync(APP).filter(
    (f) => /\.tsx?$/.test(f) && f !== 'page.tsx',
  );
  return [...principaux, ...autres]
    .map((f) => readFileSync(join(APP, f), 'utf8'))
    .join('\n');
}

/** Champs d'un `type X = { … }` du front, dans l'ordre. */
function champsTypeTs(source, nom) {
  // Le nom est échappé : `HistoryEntry` ne contient pas de métacaractère, mais
  // une liste éditée à la main peut un jour contenir un `+` ou un `$`.
  const debut = source.search(
    new RegExp(`\\btype\\s+${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*\\{`),
  );
  if (debut < 0) return null;
  const ouvrante = source.indexOf('{', debut);
  let niveau = 0;
  for (let i = ouvrante; i < source.length; i += 1) {
    const c = source[i];
    if (c === '{') niveau += 1;
    else if (c === '}') {
      niveau -= 1;
      if (niveau === 0) {
        return source
          .slice(ouvrante + 1, i)
          .split('\n')
          .map((l) => /^\s*([A-Za-z_$][\w$]*)\s*[?]?\s*:/.exec(l))
          .filter(Boolean)
          .map((m) => m[1]);
      }
    }
  }
  return null;
}

/** Champs d'un `pub struct X { … }` Rust, **tels que serde les nommera**.
 *
 * Le `rename_all` compte. Mesuré le 2026-10-15 : `library::LibraryItem` porte
 * `#[serde(rename_all = "camelCase")]`, donc le cœur émet `coverUrl` — et la
 * version précédente de cette porte, qui lisait les noms bruts, a accused le
 * type TypeScript de cinq fautes **qui n'existaient pas**. C'est le pire défaut
 * possible pour une porte : une fausse accusation que l'on corrige en dégradant
 * le code. Le contrôle des deux sens l'a révélée.
 */
function champsStructRust(source, nom) {
  const echappe = nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const debut = source.search(new RegExp(`pub\\s+struct\\s+${echappe}\\s*\\{`));
  if (debut < 0) return null;
  const ouvrante = source.indexOf('{', debut);
  const fin = source.indexOf('\n}', ouvrante);
  if (fin < 0) return null;

  // L'attribut est cherché **avant** l'accolade du corps : c'est là qu'il se
  // trouve, entre le nom de la structure et sa première ligne de champ.
  const avantCorps = source.slice(Math.max(0, debut - 200), debut);
  const camel = /#\[serde\(rename_all\s*=\s*"camelCase"\)\]/.test(avantCorps);

  return source
    .slice(ouvrante + 1, fin)
    .split('\n')
    .map((l) => /^\s*pub\s+([A-Za-z_][\w]*)\s*:/.exec(l))
    .filter(Boolean)
    .map((m) => (camel ? versCamel(m[1]) : m[1]));
}

/** `cover_url` → `coverUrl` : l'inverse de `versSerpent`. */
function versCamel(s) {
  return s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

/** `chapterUrl` → `chapter_url` : le pont que l'erreur avait franchi. */
function versSerpent(s) {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

/** Types TS dont le producteur est le **schéma du contrat**, pas une
 *  structure Rust : le cœur renvoie du JSON brut (`serde_json::Value`), donc
 *  aucune discipline de structure ne s'applique. C'est ce qui a laissé passer
 *  `uploadDate` puis `premium` — un `invoke<Type>` reste une assertion, et le
 *  seul endroit décrivant ce que le moteur émet est `contract/protocol.json`.
 */
/**
 * Types dont le producteur est le **schéma du contrat**, pas une structure Rust :
 * le cœur renvoie du JSON brut (`serde_json::Value`), donc aucune discipline de
 * structure ne s'applique.
 *
 * Ce sont des **paires** et non une liste de noms, parce que la correspondance
 * n'est pas mécanique : le type `Source` de l'interface correspond à `$defs/
 * sourceInfo` du contrat, pas à `$defs/source`. Une dérivation par
 * `toLowerCase()` — ce que la version précédente faisait — aurait cherché
 * `$defs/source` et crié sur un schéma parfaitement correct.
 *
 * ## Champs ajoutés par le CŒUR, pas par le moteur
 *
 * `Page.token` est ajouté par `commands::injecter_dims_et_token` après la
 * réponse du moteur : il n'appartient donc pas à `$defs/page`, qui décrit ce que
 * le moteur émet. Le signaler comme absent du schéma serait une faute de la
 * porte, pas du type. Ces champs sont donc énumérés ici, avec leur producteur.
 *
 * `Tag` n'est **pas** une charge utile de résultat : c'est le type d'un
 * *élément* de `filterOptions.result.tags`. Le vérifier contre `$defs/
 * filterOptions` le comparerait à un objet entirely différent — d'où son
 * absence volontaire.
 */
const TYPES_SCHEMA = [
  ['Chapter', 'chapter'],
  ['Manga', 'manga'],
  ['Page', 'page'],
  ['Source', 'sourceInfo'],
];

/** Champs ajoutés par le cœur Rust après la réponse du moteur. */
const CHAMPS_AJOUTES_PAR_LE_COEUR = {
  Page: { token: 'commands::injecter_dims_et_token' },
  // Le jeton `tatami://cover/…` est minté par le cœur à partir de l'URL
  // distante : le moteur ne l'émet **jamais**, et c'est volontaire — la webview
  // n'a ni user-agent ni cookies, donc un appel direct à l'hôte d'images
  // échouerait en silence.
  Manga: { coverToken: 'commands::jeton (couverture locale)' },
};

/** Champs déclarés dans `contract/protocol.json` pour une `$defs`. */
function champsSchema(protocole, def) {
  const noeud = protocole.$defs?.[def];
  if (!noeud?.properties) return null;
  return Object.keys(noeud.properties);
}

// ---------------------------------------------------------------------------
// Noms d'arguments des `invoke` : chaque clé doit exister côté Rust.
// ---------------------------------------------------------------------------

/** Le front, fichier par fichier (pour que les messages citent le bon). */
function fichiersFront() {
  const ordre = ['page.tsx'];
  const autres = readdirSync(APP)
    .filter((f) => /\.tsx?$/.test(f) && f !== 'page.tsx')
    .sort();
  return [...ordre, ...autres].map((f) => ({
    nom: f,
    source: readFileSync(join(APP, f), 'utf8'),
  }));
}

/** Remplace les commentaires par des espaces **sans déplacer aucune ligne**.
 *
 *  Même règle que `check-styles` : une porte qui accuse la mauvaise ligne est
 *  une porte qu'on finit par ignorer. Les chaînes sont respectées, donc le
 *  `//` de `'tatami://…'` n'ouvre pas un commentaire.
 */
function sansCommentaires(src) {
  const sortie = src.split('');
  let etat = 'code';
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    const suivant = src[i + 1];
    if (etat === 'code') {
      if (c === '/' && suivant === '/') {
        etat = 'ligne';
        sortie[i] = ' ';
      } else if (c === '/' && suivant === '*') {
        etat = 'bloc';
        sortie[i] = ' ';
      } else if (c === "'" || c === '"' || c === '`') {
        etat = c;
      }
    } else if (etat === 'ligne') {
      if (c === '\n') etat = 'code';
      else sortie[i] = ' ';
    } else if (etat === 'bloc') {
      if (c === '*' && suivant === '/') {
        sortie[i] = ' ';
        sortie[i + 1] = ' ';
        i += 1;
        etat = 'code';
      } else if (c !== '\n') {
        sortie[i] = ' ';
      }
    } else if (c === '\\') {
      i += 1;
    } else if (c === etat) {
      etat = 'code';
    }
  }
  return sortie.join('');
}

/** Texte entre l'ouvrant `depart` et son fermant équilibré (`()`, `[]`, `{}`). */
function lireEquilibre(src, depart) {
  const fermants = { '(': ')', '[': ']', '{': '}' };
  const pile = [];
  let etat = 'code';
  for (let i = depart; i < src.length; i += 1) {
    const c = src[i];
    if (etat === 'code') {
      if (c === "'" || c === '"' || c === '`') {
        etat = c;
      } else if (fermants[c]) {
        pile.push(fermants[c]);
      } else if (c === ')' || c === ']' || c === '}') {
        if (pile[pile.length - 1] === c) pile.pop();
        if (pile.length === 0) return src.slice(depart + 1, i);
      }
    } else if (c === '\\') {
      i += 1;
    } else if (c === etat) {
      etat = 'code';
    }
  }
  return null;
}

/** Découpe sur les virgules de premier niveau, chaînes respectées. */
function entrees(corps) {
  const sortie = [];
  let debut = 0;
  let niveau = 0;
  let etat = 'code';
  for (let i = 0; i < corps.length; i += 1) {
    const c = corps[i];
    if (etat === 'code') {
      if (c === "'" || c === '"' || c === '`') etat = c;
      else if (c === '(' || c === '[' || c === '{') niveau += 1;
      else if (c === ')' || c === ']' || c === '}') niveau -= 1;
      else if (c === ',' && niveau === 0) {
        sortie.push(corps.slice(debut, i));
        debut = i + 1;
      }
    } else if (c === '\\') {
      i += 1;
    } else if (c === etat) {
      etat = 'code';
    }
  }
  sortie.push(corps.slice(debut));
  return sortie;
}

/** Appels `invoke('nom', { clé: … })` d'un fichier, avec leur ligne. */
function appelsInvoke(nomFichier, source) {
  const propre = sansCommentaires(source);
  const appels = [];
  const re = /\binvoke\s*(?:<[^<>()]*>)?\s*\(\s*(['"])([\w:|-]+)\1\s*,\s*\{/g;
  for (const m of propre.matchAll(re)) {
    const ouvrante = m.index + m[0].length - 1;
    const corps = lireEquilibre(propre, ouvrante);
    if (corps === null) continue;
    const cles = entrees(corps)
      .map((e) => e.trim())
      .filter((e) => e && !e.startsWith('...'))
      .map((e) => {
        // `clé: valeur` ou notation abrégée `clé`.
        const c = /^([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(e);
        return c ? c[1] : null;
      })
      .filter(Boolean);
    appels.push({
      fichier: nomFichier,
      commande: m[2],
      ligne: propre.slice(0, m.index).split('\n').length,
      cles,
    });
  }
  return appels;
}

/** Types de paramètres que Tauri injecte lui-même : ils ne viennent jamais
 *  de l'interface, donc l'interface n'a pas à les nommer. */
const PARAMS_INJECTES = ['State<', 'AppHandle', 'Window', 'WebviewWindow', 'Webview', 'App<'];

/** Paramètres reçus depuis l'interface, en camelCase, par commande Rust. */
function commandesRust() {
  const commandes = new Map();
  for (const f of readdirSync(SRC_TAURI).filter((x) => x.endsWith('.rs'))) {
    const src = readFileSync(join(SRC_TAURI, f), 'utf8');
    // `[^\]]*` couvre `#[tauri::command(rename_all = …)]` ; les attributs
    // intercalés (`#[allow(clippy::too_many_arguments)]`) sont sautés aussi.
    const re = /#\[tauri::command[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*pub\s+(?:async\s+)?fn\s+([a-z0-9_]+)\s*\(/g;
    for (const m of src.matchAll(re)) {
      const ouvrante = m.index + m[0].length - 1;
      // Équilibrage des seules parenthèses : l'apostrophe d'une durée de vie
      // (`State<'_, …>`) n'ouvre pas de chaîne en Rust, contrairement au JS.
      let niveau = 0;
      let fin = -1;
      for (let i = ouvrante; i < src.length; i += 1) {
        if (src[i] === '(') niveau += 1;
        else if (src[i] === ')') {
          niveau -= 1;
          if (niveau === 0) {
            fin = i;
            break;
          }
        }
      }
      if (fin < 0) continue;
      const params = new Set();
      for (const brut of decouperParams(src.slice(ouvrante + 1, fin))) {
        const p = brut.trim();
        const deuxPoints = p.indexOf(':');
        if (deuxPoints < 0) continue;
        const nom = p.slice(0, deuxPoints).trim().split(/\s+/).pop();
        const type = p.slice(deuxPoints + 1).trim();
        if (PARAMS_INJECTES.some((x) => type.startsWith(x))) continue;
        params.add(versCamel(nom));
      }
      commandes.set(m[1], params);
    }
  }
  return commandes;
}

/** Paramètres d'une signature Rust, découpés sur les virgules de premier
 *  niveau (une virgule dans `HashMap<K, V>` ou `Option<(A, B)>` n'en est pas). */
function decouperParams(corps) {
  const sortie = [];
  let debut = 0;
  let niveau = 0;
  for (let i = 0; i < corps.length; i += 1) {
    const c = corps[i];
    if (c === '(' || c === '[' || c === '{' || c === '<') niveau += 1;
    else if (c === ')' || c === ']' || c === '}' || c === '>') niveau -= 1;
    else if (c === ',' && niveau === 0) {
      sortie.push(corps.slice(debut, i));
      debut = i + 1;
    }
  }
  sortie.push(corps.slice(debut));
  return sortie;
}

const sourceTs = lireFront();
const echecs = [];

for (const [typeTs, structRust, fichier] of PAIRES) {
  const ts = champsTypeTs(sourceTs, typeTs);
  const rust = champsStructRust(readFileSync(join(SRC_TAURI, fichier), 'utf8'), structRust);

  if (!ts) {
    echecs.push(`  ${typeTs} : type introuvable dans app/ (avec page.tsx en premier)`);
    continue;
  }
  if (!rust) {
    echecs.push(`  ${typeTs} ↔ ${structRust} : structure introuvable dans ${fichier}`);
    continue;
  }
  // Un champ Rust peut être sérialisé sous un autre nom (`#[serde(rename)]`),
  // mais aucune structure du cœur n'en porte : on compare donc les noms bruts.
  for (const champ of ts) {
    if (!rust.includes(champ)) {
      const serpent = versSerpent(champ);
      const voisin = rust.includes(serpent)
        ? `le cœur sérialise « ${serpent} »`
        : `aucun champ de ${structRust} ne s'appelle « ${champ} »`;
      echecs.push(
        `  ${typeTs}.${champ} : ${voisin}` +
          (serpent !== champ && rust.includes(serpent)
            ? ` (le nom est en camelCase, le cœur envoie du snake_case)`
            : ''),
      );
    }
  }

  // **L'autre sens.** Étendu le 2026-10-15 : la boucle ne testait que
  // `TS ⊆ Rust`, donc un champ **supprimé ou renommé côté cœur** n'était jamais
  // signalé — le type TypeScript continuait de le nommer, il valait `undefined`
  // à l'écran, et c'est exactement le piège que la porte prétend fermer,
  // arrivé par l'autre côté. Un champ du cœur absent du type est donc signalé
  // aussi.
  const absentsDuType = rust.filter((champ) => !ts.includes(champ));
  if (absentsDuType.length > 0) {
    echecs.push(
      `  ${typeTs} ne nomme pas ${absentsDuType.length} champ(s) que ${structRust} ` +
        `serialise : ${absentsDuType.join(', ')} — ils vaudront undefined cote interface`,
    );
  }
}

for (const [typeTs, def] of TYPES_SCHEMA) {
  const ts = champsTypeTs(sourceTs, typeTs);
  if (!ts) {
    echecs.push(`  ${typeTs} : type introuvable dans app/ (avec page.tsx en premier)`);
    continue;
  }
  const schema = champsSchema(protocole, def);
  if (!schema) {
    echecs.push(`  ${typeTs} : $defs.${def} introuvable dans contract/protocol.json`);
    continue;
  }
  const ajoutes = CHAMPS_AJOUTES_PAR_LE_COEUR[typeTs] ?? {};
  for (const champ of ts) {
    if (schema.includes(champ)) continue;
    if (champ in ajoutes) continue;
    echecs.push(
      `  ${typeTs}.${champ} : le schéma $defs.${def} ne déclare pas « ${champ} »`,
    );
  }
  for (const champ of Object.keys(ajoutes)) {
    if (!ts.includes(champ)) {
      echecs.push(
        `  ${typeTs}.${champ} : le cœur l'ajoute (${ajoutes[champ]}) mais le type ne le nomme pas`,
      );
    }
  }
}

// ---- Noms d'arguments des `invoke` ----
// Sens unique (clé JS sans paramètre Rust) : c'est la faute qui passe en
// silence, Tauri ignorant la clé. Un paramètre Rust non fourni n'est pas
// signalé, la plupart étant des `Option` omis à dessein.
const commandes = commandesRust();
let appelsVerifies = 0;
for (const { nom, source } of fichiersFront()) {
  for (const appel of appelsInvoke(nom, source)) {
    const params = commandes.get(appel.commande);
    // Commande d'un plugin (`plugin:…|…`) ou définie hors de `src/` : rien à
    // comparer, et l'ignorer vaut mieux qu'une fausse accusation.
    if (!params) continue;
    appelsVerifies += 1;
    for (const cle of appel.cles) {
      if (params.has(cle)) continue;
      echecs.push(
        `  ${appel.fichier}:${appel.ligne} : invoke('${appel.commande}') envoie « ${cle} », ` +
          `qu'aucun paramètre de la commande ne reçoit ` +
          `(paramètres : ${[...params].sort().join(', ') || 'aucun'})`,
      );
    }
  }
}

if (echecs.length > 0) {
  console.error('ECHEC types IPC : le TypeScript ne nomme pas les champs que le cœur envoie.');
  echecs.forEach((l) => console.error(l));
  process.exit(1);
}

PAIRES.forEach(([a, b, c]) => console.log(`  ${a} ↔ ${b} (${c}) : concordance verifiee`));
console.log(`  arguments des invoke : ${appelsVerifies} appel(s) verifie(s)`);