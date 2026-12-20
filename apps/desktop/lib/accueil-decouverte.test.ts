import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ajouterSansDoublons,
  assemblerDecouverte,
  lireSourcesAccueil,
  melanger,
  MOTIF_TAILLES,
  repartirTaillesCartes,
  selectionALaUne,
  sourcesDeLAcueil,
  sourcesPreferees,
} from "./accueil-decouverte.ts";

/** Générateur déterministe : la suite est fixée par le test. */
function suite(valeurs: number[]): () => number {
  let i = 0;
  return () => valeurs[i++ % valeurs.length] ?? 0;
}

const sources = [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }];

test("une liste absente ou illisible retombe sur toutes les sources", () => {
  assert.equal(lireSourcesAccueil(null), null);
  assert.equal(lireSourcesAccueil("pas du json"), null);
  assert.deepEqual(lireSourcesAccueil('["A","C"]'), ["A", "C"]);
  assert.deepEqual(lireSourcesAccueil("[]"), []);
});

test("sans sélection, le tirage porte sur toutes les sources disponibles", () => {
  const choisies = sourcesDeLAcueil(null, sources, 2, suite([0.99, 0.99]));
  assert.equal(choisies.length, 2);
  // Le tirage ne sort que des sources connues, jamais un nom inventé.
  for (const nom of choisies) {
    assert.ok(sources.some((s) => s.name === nom), nom);
  }
  // La fonction reçoit son générateur : un autre flux donne un autre ordre.
  // (Mesuré sur `melanger` : avec 0.99 constant, Fisher-Yates ne déplace rien
  // — j = i+1 à chaque tirage — donc ['A','B'] ; avec 0 constant, j = 0 et les
  // premières cartes tournent — ['B','C']. L'assertion attendu est celui du
  // comportement réel, pas celui d'un modèle de tête.)
  assert.deepEqual(sourcesDeLAcueil(null, sources, 2, () => 0), ["B", "C"]);
});

test("les sources préférées passent en tête, bornées à deux", () => {
  const preferees = sourcesPreferees(
    [{ source: "C" }, { source: "A" }],
    [{ source: "B" }, { source: "A" }, { source: "A" }],
  );
  // A = 2 (favori) + 2 (deux lectures) = 4 ; C = 2 ; B = 1.
  assert.deepEqual(preferees, ["A", "C", "B"]);
  const choisies = sourcesDeLAcueil(null, sources, 4, () => 0.99, preferees);
  assert.deepEqual(choisies.slice(0, 2), ["A", "C"]);
  assert.equal(choisies.length, 4);
});

test("une préférée hors du vivier est ignorée", () => {
  const choisies = sourcesDeLAcueil(["A"], sources, 2, () => 0, ["Z"]);
  assert.deepEqual(choisies, ["A"]);
});

test("sans préférence, le tirage est celui d'avant", () => {
  assert.deepEqual(sourcesDeLAcueil(null, sources, 2, () => 0), ["B", "C"]);
});

test("une sélection explicite ne garde que les sources connues", () => {
  const choisies = sourcesDeLAcueil(["A", "inconnue", "C", "A"], sources, 10, () => 0);
  assert.deepEqual(choisies, ["C", "A"]);
});

test("une sélection vide ne retombe pas sur toutes les sources", () => {
  assert.deepEqual(sourcesDeLAcueil([], sources, 10, () => 0), []);
});

test("le tirage de sources est borné par max", () => {
  assert.equal(sourcesDeLAcueil(null, sources, 3, () => 0).length, 3);
  assert.equal(sourcesDeLAcueil(null, sources, 0, () => 0).length, 0);
});

test("le mélange ne modifie pas l'entrée et garde les mêmes éléments", () => {
  const avant = ["a", "b", "c", "d"];
  const apres = melanger(avant, suite([0.1, 0.8, 0.3]));
  assert.deepEqual(avant, ["a", "b", "c", "d"]);
  assert.deepEqual([...apres].sort(), [...avant].sort());
});

test("assemblerDecouverte retire les doublons par clé et borne le résultat", () => {
  const listes = [
    [{ source: "A", url: "1" }, { source: "A", url: "2" }],
    [{ source: "A", url: "2" }, { source: "B", url: "3" }],
  ];
  const res = assemblerDecouverte(listes, (m) => `${m.source}|${m.url}`, 10, () => 0.5);
  assert.equal(res.length, 3);
  assert.deepEqual(
    new Set(res.map((m) => `${m.source}|${m.url}`)),
    new Set(["A|1", "A|2", "B|3"]),
  );
  assert.equal(assemblerDecouverte(listes, (m) => `${m.source}|${m.url}`, 1, () => 0.5).length, 1);
});

test("assemblerDecouverte accepte des listes vides", () => {
  assert.deepEqual(assemblerDecouverte([], (x: string) => x), []);
  assert.deepEqual(assemblerDecouverte([[], []], (x: string) => x), []);
});

test("ajouterSansDoublons garde l'ordre existant et ajoute les inédits", () => {
  const existants = [{ id: "a" }, { id: "b" }];
  const nouveaux = [{ id: "b" }, { id: "c" }, { id: "c" }, { id: "d" }];
  const res = ajouterSansDoublons(existants, nouveaux, (x) => x.id, 10);
  assert.deepEqual(res.map((x) => x.id), ["a", "b", "c", "d"]);
});

test("ajouterSansDoublons borne le total sans tronquer les existants", () => {
  const existants = [{ id: "a" }, { id: "b" }];
  const nouveaux = [{ id: "c" }, { id: "d" }];
  assert.deepEqual(
    ajouterSansDoublons(existants, nouveaux, (x) => x.id, 3).map((x) => x.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    ajouterSansDoublons(existants, nouveaux, (x) => x.id, 1).map((x) => x.id),
    ["a"],
  );
  assert.deepEqual(ajouterSansDoublons(existants, nouveaux, (x) => x.id, 0), []);
});

test("selectionALaUne prend les premières cartes dans la limite", () => {
  assert.deepEqual(selectionALaUne([1, 2, 3, 4], 2), [1, 2]);
  assert.deepEqual(selectionALaUne([1], 5), [1]);
  assert.deepEqual(selectionALaUne([], 5), []);
});

test("les tailles de cartes se répètent selon le motif", () => {
  assert.deepEqual(repartirTaillesCartes(0), []);
  const tailles = repartirTaillesCartes(MOTIF_TAILLES.length * 2 + 3);
  assert.equal(tailles.length, MOTIF_TAILLES.length * 2 + 3);
  for (let i = 0; i < tailles.length; i++) {
    assert.equal(tailles[i], MOTIF_TAILLES[i % MOTIF_TAILLES.length]);
  }
  assert.equal(repartirTaillesCartes(-4).length, 0);
});

test("le motif varie sans rendre toutes les cartes identiques", () => {
  const tailles = repartirTaillesCartes(10);
  assert.equal(new Set(tailles).size, 3);
  assert.equal(tailles.filter((t) => t === "large").length, 2);
});
