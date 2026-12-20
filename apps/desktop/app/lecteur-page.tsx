'use client';

/**
 * Lecteur pagé : une ou deux pages centrées, ajustées à la fenêtre.
 *
 * Séparé de `bande-lecteur.tsx` : la bande est un conteneur de défilement
 * virtualisé avec un rail d'aperçus, la page est un cadre fixe sans défilement.
 * Les mélanger dans un composant chargé de deux géométries opposées rendrait
 * les deux illisibles.
 *
 * Comme la bande, ce composant ne possède aucun état : l'index, le sens et
 * l'ajustement viennent de `page.tsx`, et l'échec d'une image remonte au même
 * ensemble `pagesEnErreur` (donc la même page se voit indisponible dans les
 * deux modes).
 */

import type { Dispatch, SetStateAction } from 'react';
import type { I18n } from './i18n';
import type { Page } from './lecteur-types';

export type LecteurPageProps = {
  pages: Page[];
  /** Indices montrés, dans l'ordre d'affichage (1 ou 2 pages). */
  affichees: number[];
  ajustement: 'largeur' | 'hauteur';
  /** Sens de lecture : en RTL, la première page de la paire est à droite. */
  sens: 'ltr' | 'rtl';
  /** Jeton anti-cache des URL d'images déjà servies. */
  reprisePages: number;
  pageSrc: (token: string, reprise: number) => string;
  pagesEnErreur: ReadonlySet<number>;
  setPagesEnErreur: Dispatch<SetStateAction<Set<number>>>;
  t: I18n['t'];
};

export function LecteurPage({
  pages,
  affichees,
  ajustement,
  sens,
  reprisePages,
  pageSrc,
  pagesEnErreur,
  setPagesEnErreur,
  t,
}: LecteurPageProps) {
  return (
    <div
      className={`lecteur-page ajuste-${ajustement}`}
      data-mode="page"
      // `dir=rtl` inverse l'ordre des enfants flex : la page d'index i se
      // retrouve à droite, et se lit donc en premier.
      dir={sens === 'rtl' ? 'rtl' : undefined}
    >
      {affichees.map((i) => {
        const p = pages[i];
        if (!p) return null;
        if (pagesEnErreur.has(i)) {
          return (
            <div
              key={p.token}
              className="sheet-indisponible page-indisponible"
              data-index={i}
              role="img"
              aria-label={t('lecteur.page.indisponible.numero', {
                n: i + 1,
                raison: t('lecteur.page.indisponible'),
              })}
            >
              <span>{t('lecteur.page.indisponible')}</span>
            </div>
          );
        }
        return (
          // Une seule ou deux images montées : pas de fenêtre, pas de quota.
          // `loading` reste paresseux par défaut du navigateur ; ici on veut
          // la page tout de suite, d'où l'absence de l'attribut.
          <img
            key={p.token}
            className="page-image"
            src={pageSrc(p.token, reprisePages)}
            alt={t('lecteur.page.une', { n: i + 1 })}
            decoding="async"
            data-index={i}
            onError={() => {
              setPagesEnErreur((prec) => {
                if (prec.has(i)) return prec;
                const suivant = new Set(prec);
                suivant.add(i);
                return suivant;
              });
            }}
          />
        );
      })}
    </div>
  );
}
