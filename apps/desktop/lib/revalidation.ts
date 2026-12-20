/**
 * Politique de revalidation des réponses servies par le cache disque.
 *
 * Le cœur marque d'un `cacheAt` (epoch ms) toute réponse venue du cache disque
 * (`commands.rs::marquer_cache`). L'interface s'en servait comme d'un simple
 * drapeau : un `cacheAt` vieux d'une seconde relançait déjà le réseau.
 * Mesuré le 2026-12-19 : ouvrir un chapitre servi par le cache déclenchait
 * `pages refresh: true` pendant que ses images se chargeaient (même verrou de
 * source) — LELSCANVF 1,63 s → 2,94 s.
 *
 * Un seuil par genre garde la fraîcheur utile (les URL d'images signées
 * n'expirent qu'au bout de quelques heures) sans refaire un appel réseau à
 * chaque ouverture.
 */

export type GenreRevalidation = "catalogue" | "chapitres" | "pages" | "fiche";

/** Âge (ms) à partir duquel une réponse du cache mérite une revalidation. */
export const FRAICHEUR_REVALIDATION_MS: Record<GenreRevalidation, number> = {
  catalogue: 15 * 60 * 1000,
  chapitres: 15 * 60 * 1000,
  pages: 30 * 60 * 1000,
  fiche: 4 * 60 * 60 * 1000,
};

/**
 * Vrai si `cacheAt` est assez ancien pour justifier un appel réseau.
 *
 * Absent, nul, non fini ou daté de 1970 (sentinel d'un cache sans horodatage)
 * = pas de revalidation. Une date dans le futur (horloge avancée) non plus.
 */
export function aRevalider(
  cacheAt: number | undefined | null,
  genre: GenreRevalidation,
  maintenant: number = Date.now(),
): boolean {
  if (typeof cacheAt !== "number" || !Number.isFinite(cacheAt) || cacheAt <= 0) {
    return false;
  }
  return maintenant - cacheAt >= FRAICHEUR_REVALIDATION_MS[genre];
}

const filesParSource = new Map<string, Promise<unknown>>();

/**
 * Enchaîne `tache` derrière la revalidation déjà en cours pour `source`.
 *
 * Le moteur sérialise déjà les requêtes d'une même source (verrou du parser) ;
 * empiler côté interface rend l'ordre prévisible et évite qu'une fiche envoie
 * `details` et `chapters` en même temps (deux verrous pris l'un après l'autre
 * pour une seule ouverture). Un échec ne bloque pas la suite de la file.
 */
export function enfilerParSource<T>(source: string, tache: () => Promise<T>): Promise<T> {
  const precedente = filesParSource.get(source) ?? Promise.resolve();
  const suivante = precedente.then(
    () => tache(),
    () => tache(),
  );
  const verrou = suivante.then(
    () => undefined,
    () => undefined,
  );
  filesParSource.set(source, verrou);
  void verrou.then(() => {
    if (filesParSource.get(source) === verrou) filesParSource.delete(source);
  });
  return suivante;
}
