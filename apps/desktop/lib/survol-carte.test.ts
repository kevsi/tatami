import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  besoinDetailsSurvol,
  ECART_SURVOL,
  fusionnerMangaSurvol,
  MARGE_SURVOL,
  placerInfobulle,
  type MangaSurvol,
  type RectSurvol,
} from './survol-carte.ts';

const CARTE: RectSurvol = { left: 100, top: 100, right: 270, bottom: 350, width: 170, height: 250 };
const VUE = { largeur: 1280, hauteur: 800 };
const TAILLE = { largeur: 320, hauteur: 300 };

describe('placement de l infobulle de survol', () => {
  it('se place a droite quand il y a la place', () => {
    const p = placerInfobulle(CARTE, TAILLE, VUE);
    assert.equal(p.cote, 'droite');
    assert.equal(p.gauche, CARTE.right + ECART_SURVOL);
    assert.equal(p.haut, CARTE.top);
  });

  it('bascule a gauche pres du bord droit', () => {
    const carte = { left: 900, top: 100, right: 1070, bottom: 350, width: 170, height: 250 };
    const p = placerInfobulle(carte, TAILLE, VUE);
    assert.equal(p.cote, 'gauche');
    assert.equal(p.gauche, carte.left - ECART_SURVOL - TAILLE.largeur);
    assert.equal(p.haut, carte.top);
  });

  it('passe en dessous quand ni droite ni gauche ne tiennent', () => {
    const carte = { left: 200, top: 100, right: 370, bottom: 350, width: 170, height: 250 };
    const p = placerInfobulle(carte, TAILLE, { largeur: 700, hauteur: 800 });
    assert.equal(p.cote, 'dessous');
    assert.equal(p.haut, carte.bottom + ECART_SURVOL);
    assert.equal(p.gauche, 200 + 170 / 2 - 320 / 2);
  });

  it('passe au-dessus quand le dessous deborde', () => {
    const carte = { left: 150, top: 280, right: 450, bottom: 450, width: 300, height: 170 };
    const p = placerInfobulle(carte, { largeur: 280, hauteur: 160 }, { largeur: 600, hauteur: 500 });
    assert.equal(p.cote, 'dessus');
    assert.equal(p.haut, carte.top - ECART_SURVOL - 160);
    assert.equal(p.gauche, 150 + 300 / 2 - 280 / 2);
  });

  it('borne le haut dans la fenetre pour une carte basse', () => {
    const carte = { left: 100, top: 560, right: 270, bottom: 810, width: 170, height: 250 };
    const p = placerInfobulle(carte, TAILLE, VUE);
    assert.equal(p.cote, 'droite');
    assert.equal(p.haut, VUE.hauteur - MARGE_SURVOL - TAILLE.hauteur);
  });

  it('ne sort jamais de la fenetre, meme etroite', () => {
    const vue = { largeur: 300, hauteur: 420 };
    const carte = { left: 20, top: 80, right: 190, bottom: 330, width: 170, height: 250 };
    const p = placerInfobulle(carte, TAILLE, vue);
    const largeur = Math.min(TAILLE.largeur, vue.largeur - 2 * MARGE_SURVOL);
    const hauteur = Math.min(TAILLE.hauteur, vue.hauteur - 2 * MARGE_SURVOL);
    assert.ok(p.gauche >= MARGE_SURVOL);
    assert.ok(p.gauche + largeur <= vue.largeur - MARGE_SURVOL);
    assert.ok(p.haut >= MARGE_SURVOL);
    assert.ok(p.haut + hauteur <= vue.hauteur - MARGE_SURVOL);
  });

  it('reste dans les marges pour toutes les positions de grille', () => {
    for (let top = 0; top <= 700; top += 70) {
      for (let left = 0; left <= 1100; left += 100) {
        const carte = { left, top, right: left + 180, bottom: top + 260, width: 180, height: 260 };
        const p = placerInfobulle(carte, TAILLE, VUE);
        assert.ok(p.gauche >= MARGE_SURVOL, `gauche ${p.gauche} pour left=${left}`);
        assert.ok(p.gauche + TAILLE.largeur <= VUE.largeur - MARGE_SURVOL);
        assert.ok(p.haut >= MARGE_SURVOL, `haut ${p.haut} pour top=${top}`);
        assert.ok(p.haut + TAILLE.hauteur <= VUE.hauteur - MARGE_SURVOL);
      }
    }
  });
});

describe('besoin de details pour le survol', () => {
  const minimal: MangaSurvol = {
    url: 'https://exemple.invalid/1',
    title: 'Titre',
    source: 'MANGADEX',
  };

  it('demande details quand il manque resume et genres', () => {
    assert.equal(besoinDetailsSurvol(minimal), true);
  });

  it('ne demande rien quand resume et genres sont deja la', () => {
    assert.equal(
      besoinDetailsSurvol({
        ...minimal,
        description: '<p>Un vrai resume.</p>',
        tags: [{ key: '1', title: 'Action' }],
      }),
      false,
    );
  });

  it('un resume fait seulement de balises ne compte pas', () => {
    assert.equal(besoinDetailsSurvol({ ...minimal, description: '<p> &nbsp; </p>' }), true);
  });

  it('demande details quand les genres sont vides', () => {
    assert.equal(
      besoinDetailsSurvol({ ...minimal, description: 'Resume', tags: [] }),
      true,
    );
  });
});

describe('fusion carte et details au survol', () => {
  const base: MangaSurvol = {
    url: 'https://exemple.invalid/1',
    title: 'Titre',
    source: 'MANGADEX',
    coverToken: 'jeton-liste',
  };

  it('complete les champs manquants avec la fiche', () => {
    const f = fusionnerMangaSurvol(base, {
      description: 'Resume de la fiche',
      authors: ['Aoi'],
      state: 'ONGOING',
      rating: 4.2,
      tags: [{ key: '1', title: 'Aventure' }],
      coverToken: 'jeton-fiche',
    });
    assert.equal(f.description, 'Resume de la fiche');
    assert.deepEqual(f.authors, ['Aoi']);
    assert.equal(f.state, 'ONGOING');
    assert.equal(f.rating, 4.2);
    assert.equal(f.tags?.[0]?.title, 'Aventure');
    assert.equal(f.coverToken, 'jeton-fiche');
  });

  it('n ecrase pas une valeur connue par un vide ou UNKNOWN', () => {
    const connu: MangaSurvol = {
      ...base,
      description: 'Resume deja la',
      authors: ['Auteur liste'],
      state: 'FINISHED',
      rating: 4.5,
      contentRating: 'ADULT',
      tags: [{ key: '1', title: 'Romance' }],
      coverToken: 'jeton-liste',
    };
    const f = fusionnerMangaSurvol(connu, {
      description: '',
      authors: [],
      state: 'UNKNOWN',
      rating: 0,
      contentRating: 'UNKNOWN',
      tags: [],
      coverToken: null,
    });
    assert.equal(f.description, 'Resume deja la');
    assert.deepEqual(f.authors, ['Auteur liste']);
    assert.equal(f.state, 'FINISHED');
    assert.equal(f.rating, 4.5);
    assert.equal(f.contentRating, 'ADULT');
    assert.equal(f.tags?.[0]?.title, 'Romance');
    assert.equal(f.coverToken, 'jeton-liste');
  });

  it('remplace une valeur connue par une valeur connue plus riche', () => {
    const connu: MangaSurvol = { ...base, rating: 3.5, state: 'UNKNOWN' };
    const f = fusionnerMangaSurvol(connu, { rating: 4.8, state: 'ONGOING' });
    assert.equal(f.rating, 4.8);
    assert.equal(f.state, 'ONGOING');
  });

  it('sans details rend la carte inchangee', () => {
    assert.deepEqual(fusionnerMangaSurvol(base, null), base);
  });
});
