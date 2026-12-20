import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ecrireModeLecture,
  lireModeLecture,
  MODE_LECTURE_DEFAUT,
  pagesAffichees,
  pasNavigation,
} from "./mode-lecture.ts";

test("une préférence absente ou illisible donne le mode par défaut", () => {
  assert.deepEqual(lireModeLecture(null), MODE_LECTURE_DEFAUT);
  assert.deepEqual(lireModeLecture(undefined), MODE_LECTURE_DEFAUT);
  assert.deepEqual(lireModeLecture(""), MODE_LECTURE_DEFAUT);
  assert.deepEqual(lireModeLecture("{ pas du json"), MODE_LECTURE_DEFAUT);
  assert.deepEqual(lireModeLecture("42"), MODE_LECTURE_DEFAUT);
  assert.deepEqual(lireModeLecture("null"), MODE_LECTURE_DEFAUT);
});

test("un champ inconnu retombe sur son défaut sans perdre les autres", () => {
  const lu = lireModeLecture(
    JSON.stringify({ mode: "page", sens: "diagonal", double: "oui", ajustement: "hauteur" }),
  );
  assert.deepEqual(lu, { mode: "page", sens: "ltr", double: false, ajustement: "hauteur" });
});

test("ce qui est écrit se relit à l'identique", () => {
  const modes = [
    MODE_LECTURE_DEFAUT,
    { mode: "page", sens: "rtl", double: true, ajustement: "hauteur" },
    { mode: "page", sens: "ltr", double: false, ajustement: "largeur" },
  ];
  for (const m of modes) {
    assert.deepEqual(lireModeLecture(ecrireModeLecture(m)), m);
  }
});

test("la navigation saute deux pages seulement en double page", () => {
  assert.equal(pasNavigation({ ...MODE_LECTURE_DEFAUT, mode: "page", double: true }), 2);
  assert.equal(pasNavigation({ ...MODE_LECTURE_DEFAUT, mode: "page", double: false }), 1);
  // En bande, le « double » n'a pas de sens : une page à la fois.
  assert.equal(pasNavigation({ ...MODE_LECTURE_DEFAUT, mode: "webtoon", double: true }), 1);
});

test("les pages affichées suivent le mode, la dernière restant seule", () => {
  const simple = { ...MODE_LECTURE_DEFAUT, mode: "page" } as const;
  const double = { ...simple, double: true } as const;
  assert.deepEqual(pagesAffichees(0, 5, simple), [0]);
  assert.deepEqual(pagesAffichees(0, 5, double), [0, 1]);
  assert.deepEqual(pagesAffichees(3, 5, double), [3, 4]);
  // Dernière page : pas de voisine au-delà de la liste.
  assert.deepEqual(pagesAffichees(4, 5, double), [4]);
  // Index hors liste (reprise d'une session où le chapitre était plus long).
  assert.deepEqual(pagesAffichees(9, 5, double), [4]);
  assert.deepEqual(pagesAffichees(-3, 5, double), [0, 1]);
  // Chapitre vide.
  assert.deepEqual(pagesAffichees(0, 0, double), []);
});
