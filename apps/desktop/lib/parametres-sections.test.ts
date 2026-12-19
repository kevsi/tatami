import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ancreSection,
  SECTIONS_PARAMETRES,
  sectionParId,
} from "./parametres-sections.ts";

test("chaque section de paramètres a un identifiant unique", () => {
  const ids = SECTIONS_PARAMETRES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("contenu"));
  assert.ok(ids.includes("accueil"));
});

test("les ancres sont stables et distinctes", () => {
  const ancres = SECTIONS_PARAMETRES.map((s) => ancreSection(s.id));
  assert.equal(new Set(ancres).size, ancres.length);
  assert.equal(ancreSection("apparence"), "reglage-apparence");
});

test("chaque section porte un titre et une information", () => {
  for (const s of SECTIONS_PARAMETRES) {
    assert.ok(s.cleTitre.length > 0);
    assert.ok(s.cleInfo.length > 0);
    assert.notEqual(s.cleTitre, s.cleInfo);
  }
});

test("la recherche par identifiant retrouve la section ou rien", () => {
  assert.equal(sectionParId("langue")?.cleTitre, "reglages.langue");
  assert.equal(sectionParId("inconnue"), undefined);
});
