/**
 * Infobulle de survol d'une carte webtoon : position et fusion des données.
 *
 * Fonctions **pures**, sans DOM ni réseau, pour être vérifiables par `node:test` :
 *  - `placerInfobulle` choisit le côté (droite, gauche, dessus, dessous) et borne
 *    le tout dans la fenêtre, car une infobulle `position: fixed` sortante serait
 *    coupée par le bord de la webview (`overflow: hidden` du `.manga` oblige déjà
 *    à la porter hors de la carte).
 *  - `besoinDetailsSurvol` dit si la fiche peut apporter quelque chose que la
 *    liste ne porte pas (un `latest` de source native n'a souvent ni résumé ni
 *    genres) : inutile d'appeler `details` pour une carte déjà complète.
 *  - `fusionnerMangaSurvol` complète sans jamais écraser une valeur connue par
 *    une valeur vide ou `UNKNOWN` (même règle que `note_content_rating`).
 */

export type RectSurvol = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type TailleSurvol = { largeur: number; hauteur: number };

export type PlacementSurvol = {
  gauche: number;
  haut: number;
  cote: 'droite' | 'gauche' | 'dessous' | 'dessus';
};

/** Marge laissée entre l'infobulle et les bords de la fenêtre. */
export const MARGE_SURVOL = 8;
/** Écart entre la carte et l'infobulle. */
export const ECART_SURVOL = 12;
/** Délai avant d'afficher : un balayage rapide de la grille ne clignote pas. */
export const DELAI_INFOBULLE_MS = 280;

function borner(valeur: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, valeur));
}

/**
 * Place l'infobulle autour de l'ancrage, dans la fenêtre.
 *
 * Ordre de préférence : à droite (la grille laisse le plus de place), puis à
 * gauche, puis en dessous, puis au-dessus. Si aucun côté n'a la place (petite
 * fenêtre), on retombe sur un placement borné dans la fenêtre — jamais dehors.
 */
export function placerInfobulle(
  ancre: RectSurvol,
  taille: TailleSurvol,
  vue: TailleSurvol,
  marge = MARGE_SURVOL,
  ecart = ECART_SURVOL,
): PlacementSurvol {
  const largeur = Math.min(taille.largeur, Math.max(0, vue.largeur - 2 * marge));
  const hauteur = Math.min(taille.hauteur, Math.max(0, vue.hauteur - 2 * marge));
  const maxGauche = Math.max(marge, vue.largeur - marge - largeur);
  const maxHaut = Math.max(marge, vue.hauteur - marge - hauteur);

  if (ancre.right + ecart + largeur <= vue.largeur - marge) {
    return {
      cote: 'droite',
      gauche: ancre.right + ecart,
      haut: borner(ancre.top, marge, maxHaut),
    };
  }

  if (ancre.left - ecart - largeur >= marge) {
    return {
      cote: 'gauche',
      gauche: ancre.left - ecart - largeur,
      haut: borner(ancre.top, marge, maxHaut),
    };
  }

  const centreeGauche = borner(ancre.left + ancre.width / 2 - largeur / 2, marge, maxGauche);

  if (ancre.bottom + ecart + hauteur <= vue.hauteur - marge) {
    return {
      cote: 'dessous',
      gauche: centreeGauche,
      haut: ancre.bottom + ecart,
    };
  }

  if (ancre.top - ecart - hauteur >= marge) {
    return {
      cote: 'dessus',
      gauche: centreeGauche,
      haut: ancre.top - ecart - hauteur,
    };
  }

  return {
    cote: 'dessous',
    gauche: centreeGauche,
    haut: borner(ancre.bottom + ecart, marge, maxHaut),
  };
}

export type MangaSurvol = {
  url: string;
  title: string;
  source: string;
  coverUrl?: string | null;
  coverToken?: string | null;
  authors?: string[];
  altTitle?: string | null;
  description?: string | null;
  state?: string | null;
  rating?: number;
  contentRating?: string | null;
  tags?: { key: string; title: string }[];
};

function texteNonVide(valeur?: string | null): boolean {
  if (typeof valeur !== 'string') return false;
  return valeur.trim().length > 0;
}

/** Un résumé qui ne contient que du balisage ne dit rien : on le compte vide. */
function resumeLisible(description?: string | null): boolean {
  if (!texteNonVide(description)) return false;
  return String(description)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim().length > 0;
}

/**
 * Faut-il demander `details` pour enrichir cette carte ?
 *
 * Vrai dès qu'il manque le résumé ou les genres : les listes `latest`/`search`
 * des sources natives portent rarement le résumé, et une source personnalisée
 * peut ne rendre ni l'un ni l'autre. Inutile si les deux sont déjà là.
 */
export function besoinDetailsSurvol(m: MangaSurvol): boolean {
  const aDescription = resumeLisible(m.description);
  const aGenres = Array.isArray(m.tags) && m.tags.some((t) => texteNonVide(t.title));
  return !aDescription || !aGenres;
}

/**
 * Complète les champs de la carte avec la fiche, sans écraser une valeur connue
 * par un vide ou un `UNKNOWN`.
 */
export function fusionnerMangaSurvol(
  base: MangaSurvol,
  details?: Partial<MangaSurvol> | null,
): MangaSurvol {
  if (!details) return base;

  const description = texteNonVide(details.description) ? details.description : base.description;
  const authors =
    Array.isArray(details.authors) && details.authors.length > 0 ? details.authors : base.authors;
  const tags =
    Array.isArray(details.tags) && details.tags.length > 0 ? details.tags : base.tags;
  const altTitle = texteNonVide(details.altTitle) ? details.altTitle : base.altTitle;

  const etatDetails = texteNonVide(details.state) ? String(details.state).trim() : '';
  const state =
    etatDetails && etatDetails !== 'UNKNOWN' ? details.state : base.state;

  const rating =
    typeof details.rating === 'number' && details.rating > 0 ? details.rating : base.rating;

  const noteDetails = texteNonVide(details.contentRating) ? String(details.contentRating).trim() : '';
  const contentRating =
    noteDetails && noteDetails !== 'UNKNOWN' ? details.contentRating : base.contentRating;

  const coverToken = texteNonVide(details.coverToken) ? details.coverToken : base.coverToken;
  const coverUrl = texteNonVide(details.coverUrl) ? details.coverUrl : base.coverUrl;
  const url = texteNonVide(details.url) ? details.url : base.url;
  const title = texteNonVide(details.title) ? details.title : base.title;
  const source = texteNonVide(details.source) ? details.source : base.source;

  return {
    ...base,
    url: String(url),
    title: String(title),
    source: String(source),
    coverUrl,
    coverToken,
    authors,
    altTitle,
    description,
    state,
    rating,
    contentRating,
    tags,
  };
}
