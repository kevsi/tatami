/**
 * Modes de lecture du webtoon : bande verticale ou page, sens, double page,
 * ajustement.
 *
 * Pur et séparé du composant : ce qui peut mentir ici est la lecture d'une
 * préférence stockée (une valeur inconnue ne doit pas casser le lecteur) et le
 * choix des pages affichées (la dernière page n'a pas de voisine). Le rendu,
 * lui, se mesure dans l'application.
 */

export type ModeAffichage = 'webtoon' | 'page';
export type SensLecture = 'ltr' | 'rtl';
export type AjustementPage = 'largeur' | 'hauteur';

export type ModeLecture = {
  mode: ModeAffichage;
  sens: SensLecture;
  double: boolean;
  ajustement: AjustementPage;
};

/** Défaut : la bande webtoon, telle que le lecteur fonctionnait avant les modes. */
export const MODE_LECTURE_DEFAUT: ModeLecture = {
  mode: 'webtoon',
  sens: 'ltr',
  double: false,
  ajustement: 'largeur',
};

/** Lit la préférence stockée. Une valeur absente, illisible ou partielle donne
 *  le défaut **champ par champ** : un `mode` connu survit à un `sens` inconnu.
 *
 *  Même règle que `prefs-tolérantes.ts` : une préférence d'affichage corrompue
 *  ne doit jamais empêcher le lecteur de démarrer. */
export function lireModeLecture(brut: string | null | undefined): ModeLecture {
  if (!brut) return MODE_LECTURE_DEFAUT;
  let valeur: unknown;
  try {
    valeur = JSON.parse(brut);
  } catch {
    return MODE_LECTURE_DEFAUT;
  }
  if (typeof valeur !== 'object' || valeur === null) return MODE_LECTURE_DEFAUT;
  const v = valeur as Record<string, unknown>;
  return {
    mode: v.mode === 'page' ? 'page' : 'webtoon',
    sens: v.sens === 'rtl' ? 'rtl' : 'ltr',
    double: v.double === true,
    ajustement: v.ajustement === 'hauteur' ? 'hauteur' : 'largeur',
  };
}

/** Forme à stocker (JSON). */
export function ecrireModeLecture(m: ModeLecture): string {
  return JSON.stringify(m);
}

/** Pages sautées par la navigation : deux en double page, une sinon. */
export function pasNavigation(m: ModeLecture): number {
  return m.mode === 'page' && m.double ? 2 : 1;
}

/** Indices des pages montrées, dans l'ordre d'affichage.
 *
 *  En double page, la dernière page reste seule : `i + 1` n'existe pas.
 *  L'index est borné à la liste, pour qu'une position reprise d'une session où
 *  le chapitre avait plus de pages n'affiche pas du vide. */
export function pagesAffichees(index: number, total: number, m: ModeLecture): number[] {
  if (total <= 0) return [];
  const i = Math.min(Math.max(Math.round(index), 0), total - 1);
  if (m.mode !== 'page' || !m.double) return [i];
  return i + 1 < total ? [i, i + 1] : [i];
}
