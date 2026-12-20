/**
 * Accueil « découverte » : sources configurables, sélection aléatoire et
 * géométrie variée des cartes.
 *
 * Toutes les fonctions sont pures et reçoivent leur générateur aléatoire en
 * paramètre : un test peut alors produire un tirage reproductible sans toucher
 * à `Math.random`. Le rendu reste dans `app/page.tsx`.
 */

/** Clé `localStorage` des sources retenues pour l'accueil. */
export const ACCUEIL_SOURCES_KEY = "tatami.accueil.sources";

/** Nombre de sources interrogées par passe de l'accueil. */
export const ACCUEIL_SOURCES_MAX = 6;

/** Nombre de grandes cartes « À la une » proposées en tête. */
export const ACCUEIL_UNE_MAX = 5;

/** Nombre maximal de cartes de la grille « Découverte ». */
export const ACCUEIL_CARTES_MAX = 24;

/** Lit la sélection de sources de l'accueil. `null` = toutes les sources. */
export function lireSourcesAccueil(raw: string | null): string[] | null {
  if (raw === null || raw === "") return null;
  let valeur: unknown;
  try {
    valeur = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(valeur)) return null;
  if (!valeur.every((x) => typeof x === "string")) return null;
  return valeur as string[];
}

/** Mélange de Fisher-Yates sans modifier l'entrée. */
export function melanger<T>(
  items: readonly T[],
  aleatoire: () => number = Math.random,
): T[] {
  const copie = [...items];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(aleatoire() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

/**
 * Sources préférées de l'utilisateur, déduites de sa bibliothèque : un favori
 * pèse plus qu'une simple lecture, et l'ordre est stable (score, puis nom) pour
 * que deux appels sur les mêmes données rendent la même liste.
 */
export function sourcesPreferees(
  favoris: readonly { source: string }[],
  historique: readonly { source: string }[],
): string[] {
  const score = new Map<string, number>();
  for (const f of favoris) score.set(f.source, (score.get(f.source) ?? 0) + 2);
  for (const h of historique) score.set(h.source, (score.get(h.source) ?? 0) + 1);
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([nom]) => nom);
}

/** Places réservées aux sources préférées dans un tirage de `max`. */
export const ACCUEIL_PREFEREES_MAX = 2;

/**
 * Sources effectivement interrogées par l'accueil.
 *
 * `configurees === null` signifie « aucune sélection enregistrée » : le tirage
 * porte sur toutes les sources disponibles. Une sélection explicite ne garde
 * que les noms encore connus du moteur, puis un tirage borné évite d'ouvrir
 * une requête vers des dizaines de sites au démarrage.
 *
 * `preferees` (facultatif) personnalise le tirage : jusqu'à
 * `ACCUEIL_PREFEREES_MAX` sources que l'utilisateur lit déjà passent en tête,
 * le reste reste aléatoire pour garder la découverte. Une préférée absente du
 * vivier (désactivée, non configurée) est ignorée.
 */
export function sourcesDeLAcueil(
  configurees: readonly string[] | null,
  disponibles: readonly { name: string }[],
  max: number = ACCUEIL_SOURCES_MAX,
  aleatoire: () => number = Math.random,
  preferees: readonly string[] = [],
): string[] {
  const connues = new Set(disponibles.map((s) => s.name));
  const eligibles =
    configurees === null
      ? disponibles.map((s) => s.name)
      : configurees.filter((nom) => connues.has(nom));
  const uniques = [...new Set(eligibles)];
  const borne = Math.max(0, max);
  const reservees = preferees
    .filter((nom) => uniques.includes(nom))
    .slice(0, Math.min(ACCUEIL_PREFEREES_MAX, Math.max(0, borne - 1)));
  const reste = melanger(
    uniques.filter((nom) => !reservees.includes(nom)),
    aleatoire,
  );
  return [...reservees, ...reste].slice(0, borne);
}

/**
 * Fusionne les listes de séries reçues des sources, retire les doublons par
 * clé puis mélange et borne. Les sources répondent dans un ordre stable ;
 * sans mélange, l'accueil montrerait toujours les mêmes séries.
 */
export function assemblerDecouverte<T>(
  listes: readonly (readonly T[])[],
  cle: (item: T) => string,
  max: number = ACCUEIL_CARTES_MAX,
  aleatoire: () => number = Math.random,
): T[] {
  const vus = new Set<string>();
  const uniques: T[] = [];
  for (const liste of listes) {
    for (const item of liste) {
      const k = cle(item);
      if (vus.has(k)) continue;
      vus.add(k);
      uniques.push(item);
    }
  }
  return melanger(uniques, aleatoire).slice(0, Math.max(0, max));
}

/**
 * Ajoute les `nouveaux` éléments à `existants` sans réordonner les premiers,
 * en écartant les doublons par clé et en bornant le total à `max`. Sert au
 * remplissage progressif de l'accueil : la grille grandit au fil des sources
 * qui répondent au lieu de se mélanger à chaque arrivée.
 */
export function ajouterSansDoublons<T>(
  existants: readonly T[],
  nouveaux: readonly T[],
  cle: (item: T) => string,
  max: number = ACCUEIL_CARTES_MAX,
): T[] {
  const borne = Math.max(0, max);
  const vus = new Set(existants.map(cle));
  const suite = [...existants].slice(0, borne);
  for (const item of nouveaux) {
    if (suite.length >= borne) break;
    const k = cle(item);
    if (vus.has(k)) continue;
    vus.add(k);
    suite.push(item);
  }
  return suite;
}

/** Les grandes cartes « À la une » sont les premières du tirage. */
export function selectionALaUne<T>(items: readonly T[], max: number = ACCUEIL_UNE_MAX): T[] {
  return items.slice(0, Math.max(0, max));
}

export type TailleCarte = "standard" | "haute" | "large";

/**
 * Motif répété des dimensions : deux formats « medium » proches (portrait
 * standard et portrait allongé), et un format large qui occupe deux colonnes
 * sans devenir une bannière pleine largeur.
 */
export const MOTIF_TAILLES: readonly TailleCarte[] = [
  "standard",
  "haute",
  "standard",
  "large",
  "standard",
  "standard",
  "haute",
  "standard",
  "large",
  "standard",
];

/** Attribue une taille à chaque carte selon le motif répété. */
export function repartirTaillesCartes(n: number): TailleCarte[] {
  const compte = Math.max(0, Math.trunc(n));
  return Array.from({ length: compte }, (_, i) => MOTIF_TAILLES[i % MOTIF_TAILLES.length]);
}
