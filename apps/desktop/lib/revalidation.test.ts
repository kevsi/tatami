import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aRevalider,
  enfilerParSource,
  FRAICHEUR_REVALIDATION_MS,
} from "./revalidation.ts";

const maintenant = 1_700_000_000_000;

test("une réponse absente ou sans horodatage valide n'est jamais revalidée", () => {
  assert.equal(aRevalider(undefined, "pages", maintenant), false);
  assert.equal(aRevalider(null, "pages", maintenant), false);
  assert.equal(aRevalider(0, "pages", maintenant), false);
  assert.equal(aRevalider(Number.NaN, "pages", maintenant), false);
  assert.equal(aRevalider(Number.POSITIVE_INFINITY, "pages", maintenant), false);
});

test("une réponse récente n'est pas revalidée, une réponse plus vieille que le seuil l'est", () => {
  const seuil = FRAICHEUR_REVALIDATION_MS.pages;
  assert.equal(aRevalider(maintenant - 1_000, "pages", maintenant), false);
  assert.equal(aRevalider(maintenant - seuil + 1, "pages", maintenant), false);
  assert.equal(aRevalider(maintenant - seuil, "pages", maintenant), true);
  assert.equal(aRevalider(maintenant - seuil - 1, "pages", maintenant), true);
});

test("une date dans le futur ne déclenche pas de revalidation", () => {
  assert.equal(aRevalider(maintenant + 60_000, "catalogue", maintenant), false);
});

test("la fiche a un seuil plus long que les pages", () => {
  assert.ok(FRAICHEUR_REVALIDATION_MS.fiche > FRAICHEUR_REVALIDATION_MS.pages);
  const age = FRAICHEUR_REVALIDATION_MS.pages + 1;
  assert.equal(aRevalider(maintenant - age, "pages", maintenant), true);
  assert.equal(aRevalider(maintenant - age, "fiche", maintenant), false);
});

test("deux revalidations d'une même source s'exécutent l'une après l'autre", async () => {
  const journal: string[] = [];
  let liberer!: () => void;
  const bloque = new Promise<void>((r) => {
    liberer = r;
  });
  const un = enfilerParSource("SOURCE_A", async () => {
    journal.push("un-debut");
    await bloque;
    journal.push("un-fin");
    return 1;
  });
  const deux = enfilerParSource("SOURCE_A", async () => {
    journal.push("deux");
    return 2;
  });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(journal, ["un-debut"]);
  liberer();
  assert.equal(await un, 1);
  assert.equal(await deux, 2);
  assert.deepEqual(journal, ["un-debut", "un-fin", "deux"]);
});

test("un échec ne bloque pas la revalidation suivante de la même source", async () => {
  const un = enfilerParSource("SOURCE_B", async () => {
    throw new Error("boom");
  });
  const deux = enfilerParSource("SOURCE_B", async () => "ok");
  await assert.rejects(un, /boom/);
  assert.equal(await deux, "ok");
});

test("deux sources différentes ne s'attendent pas", async () => {
  let liberer!: () => void;
  const bloque = new Promise<void>((r) => {
    liberer = r;
  });
  const a = enfilerParSource("SOURCE_C", async () => {
    await bloque;
    return "a";
  });
  const b = enfilerParSource("SOURCE_D", async () => "b");
  assert.equal(await b, "b");
  liberer();
  assert.equal(await a, "a");
});
