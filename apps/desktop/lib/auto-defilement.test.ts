import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lireVitesse,
  prochainDefilement,
  VITESSE_DEFAUT,
  VITESSE_MAX,
  VITESSE_MIN,
} from "./auto-defilement.ts";

test("la position avance proportionnellement au temps écoulé", () => {
  // 80 px/s pendant 500 ms = 40 px.
  assert.deepEqual(prochainDefilement(100, 1000, 80, 500), { y: 140, fini: false });
  // Deux fois plus de temps, deux fois plus loin (même vitesse).
  assert.deepEqual(prochainDefilement(100, 1000, 80, 1000), { y: 180, fini: false });
  // Deux fois plus vite, deux fois plus loin (même temps).
  assert.deepEqual(prochainDefilement(100, 1000, 160, 500), { y: 180, fini: false });
});

test("la position ne dépasse jamais la fin, et l'annonce", () => {
  // 80 px/s pendant 20 s = 1 600 px pour 200 px de course.
  assert.deepEqual(prochainDefilement(0, 200, 80, 20_000), { y: 200, fini: true });
  // Déjà au bout : fini, sans avancer.
  assert.deepEqual(prochainDefilement(200, 200, 80, 16), { y: 200, fini: true });
  // Position aberrante (au-delà de la course) : ramenée à la fin.
  assert.deepEqual(prochainDefilement(500, 200, 80, 16), { y: 200, fini: true });
});

test("une bande non mesurée ou non défilable s'arrête au lieu de tourner à vide", () => {
  assert.deepEqual(prochainDefilement(0, 0, 80, 16), { y: 0, fini: true });
  assert.deepEqual(prochainDefilement(0, -5, 80, 16), { y: 0, fini: true });
  assert.deepEqual(prochainDefilement(0, Number.NaN, 80, 16), { y: 0, fini: true });
});

test("un temps non fini ou négatif ne déplace rien", () => {
  for (const dt of [0, -16, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(
      prochainDefilement(120, 1000, 80, dt),
      { y: 120, fini: false },
      `dt=${dt} ne doit pas déplacer la bande`,
    );
  }
});

test("une vitesse mémorisée absente retombe sur le défaut", () => {
  assert.equal(lireVitesse(null), VITESSE_DEFAUT);
  assert.equal(lireVitesse(undefined), VITESSE_DEFAUT);
  assert.equal(lireVitesse(""), VITESSE_DEFAUT);
  assert.equal(lireVitesse("abc"), VITESSE_DEFAUT);
});

test("une vitesse mémorisée hors bornes est ramenée dans le domaine", () => {
  assert.equal(lireVitesse("10"), VITESSE_MIN);
  assert.equal(lireVitesse("0"), VITESSE_MIN);
  assert.equal(lireVitesse("-40"), VITESSE_MIN);
  assert.equal(lireVitesse("999"), VITESSE_MAX);
  assert.equal(lireVitesse(String(Number.POSITIVE_INFINITY)), VITESSE_DEFAUT);
  // Arrondie à la dizaine (pas du curseur).
  assert.equal(lireVitesse("83"), 80);
  assert.equal(lireVitesse("87"), 90);
  // Une valeur du domaine est rendue telle quelle.
  assert.equal(lireVitesse("160"), 160);
});
