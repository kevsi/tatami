/**
 * Auto-défilement du lecteur webtoon : calcul pur de la position suivante.
 *
 * Séparé du composant pour être testable sans navigateur ni animation : ce qui
 * peut mentir ici, c'est la position calculée (dépasser la fin, reculer, sauter
 * quand le temps entre deux images est nul), pas l'appel à
 * `requestAnimationFrame`.
 */

/** Bornes de la vitesse, en pixels CSS par seconde. */
export const VITESSE_MIN = 20;
export const VITESSE_MAX = 300;

/** Vitesse par défaut : 80 px/s, la vitesse de lecture confortable d'un webtoon. */
export const VITESSE_DEFAUT = 80;

/** Lit une vitesse mémorisée, en tolérant l'absence ou une valeur inconnue.
 *
 *  Toute valeur numérique est acceptée, ramenée à ses bornes et arrondie à la
 *  dizaine (le pas du curseur) : une préférence écrite par une version
 *  antérieure, ou à la main, ne doit pas sortir le lecteur de son domaine. */
export function lireVitesse(brut: string | null | undefined): number {
  const n = Number(brut);
  if (brut == null || brut === '' || !Number.isFinite(n)) return VITESSE_DEFAUT;
  return Math.min(VITESSE_MAX, Math.max(VITESSE_MIN, Math.round(n / 10) * 10));
}

/**
 * Position suivante de la bande pour un tour d'animation.
 *
 * `y` est la position courante (`scrollTop`), `max` la course réelle
 * (`scrollHeight - clientHeight`), `dtMs` le temps écoulé depuis le tour
 * précédent. Le résultat ne sort jamais de `[0, max]` : un dépassement est
 * arrondi à `max` et annoncé `fini`, jamais rendu au-delà (le navigateur
 * rognerait, mais le prochain tour repartirait de la valeur fausse).
 *
 * Un `dtMs` non fini ou négatif (horloge qui recule, premier tour) ne déplace
 * rien : mieux vaut une image d'attente qu'un saut de plusieurs pages.
 */
export function prochainDefilement(
  y: number,
  max: number,
  pxParSeconde: number,
  dtMs: number,
): { y: number; fini: boolean } {
  // Rien à faire défiler (bande plus courte que la fenêtre, ou pas encore
  // mesurée) : s'arrêter plutôt que tourner à vide.
  if (!Number.isFinite(max) || max <= 0) return { y: 0, fini: true };
  const depart = Math.min(Math.max(Number.isFinite(y) ? y : 0, 0), max);
  if (depart >= max) return { y: max, fini: true };
  if (!Number.isFinite(dtMs) || dtMs <= 0 || !Number.isFinite(pxParSeconde) || pxParSeconde <= 0) {
    return { y: depart, fini: false };
  }
  const suivant = depart + (pxParSeconde * dtMs) / 1000;
  if (suivant >= max) return { y: max, fini: true };
  return { y: suivant, fini: false };
}
