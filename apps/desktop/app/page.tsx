'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { bandeVirtualisableEst, decalageAncrage, fenetreBande, hauteurRendueMesuree, hauteursBande, largeurImagePx, offsetsBande, pasDeDefilement } from '../lib/bande-hauteurs';
import { refusMoteur } from '../lib/scripts-refuses';
import { reconcilierListeBlanche } from '../lib/liste-blanche';
import {
  EPINGLES_KEY,
  lireEpingles,
  basculerEpingle,
  estEpinglee,
  separerEpinglees,
} from '../lib/sources-epinglees';
import {
  enregistrerEchecChallenge,
  reinitialiserChallenge,
  type TentativesChallenge,
} from '../lib/challenge-garde';
import { describeError, estRejeuRefuse } from '../lib/erreurs-source';
import {
  effacerEchecsSources,
  lireSanteSources,
  noterEchecsSources,
  type SourceHealth,
} from '../lib/source-health';
import { admettreLaCible, admettreUne, admettreCibleEtVoisins, pagesAffichees } from '../lib/quota-pages';
import { lireListeSources } from '../lib/prefs-tolérantes';
import { memeSignet } from '../lib/signet-cle';
import { supprimerPuisRafraichirCatalogue } from '../lib/source-perso-suppression';
import { chapitresSansDoublons } from '../lib/chapitres-doublons';
import { chapitreLu, type PositionLecture } from '../lib/nettoyage-telechargements';
import { prioriserChapitreEnCours } from '../lib/ordre-telechargement';
import { sourceDeLaFiche } from '../lib/source-fiche';
import {
  besoinDetailsSurvol,
  DELAI_INFOBULLE_MS,
  fusionnerMangaSurvol,
  placerInfobulle,
  type RectSurvol,
} from '../lib/survol-carte';
import { attenteDepasseLeSeuil } from '../lib/chargement-long';
import { fusionnerPremierePage, nouvellesEntrees } from '../lib/catalogue-pagination';
import { formatTaille } from '../lib/format-taille';
import { cartesAFaire, entreesFraiches, type EntreeRecent } from '../lib/cartes-recentes';
import { ciblePrechargement, chapitresVoisins } from '../lib/prechargement';
import { PAGES_AVANCE_HORS_FENETRE, DELAI_SURVOL_MS, doitPrechargerAuSurvol, pagesAPrecharger } from '../lib/prechargement-pages';
import {
  ACCUEIL_CARTES_MAX,
  ACCUEIL_SOURCES_KEY,
  ACCUEIL_SOURCES_MAX,
  ACCUEIL_UNE_MAX,
  ajouterSansDoublons,
  assemblerDecouverte,
  lireSourcesAccueil,
  melanger,
  repartirTaillesCartes,
  selectionALaUne,
  sourcesDeLAcueil,
  sourcesPreferees,
} from '../lib/accueil-decouverte';
import { aRevalider, enfilerParSource } from '../lib/revalidation';
import { lireVitesse, prochainDefilement, VITESSE_DEFAUT } from '../lib/auto-defilement';
import {
  ecrireModeLecture,
  lireModeLecture,
  MODE_LECTURE_DEFAUT,
  // `pagesAffichees` existe déjà dans `quota-pages` (pages chargées de la bande) :
  // deux fonctions du même nom, donc une seule peut garder son nom à l'import.
  pagesAffichees as pagesAfficheesMode,
  pasNavigation,
  type ModeLecture,
} from '../lib/mode-lecture';
import { SECTIONS_PARAMETRES, ancreSection } from '../lib/parametres-sections';
import { LecteurBande } from './bande-lecteur';
import { LecteurBarre } from './barre-lecteur';
import { LecteurPage } from './lecteur-page';
import type { Chapter, Page } from './lecteur-types';
import { RAIL_COLONNES, RAIL_ECART, RAIL_PAS, RAIL_TUILE_H, ZOOM_MAX, ZOOM_MIN } from './lecteur-constantes';
import {
  codeErreurMaj,
  doitVerifierAuto,
  horodatage,
  phaseMaj,
  pourcentRecu,
  type CodeErreurMaj,
} from '../lib/maj';
import { open } from '@tauri-apps/plugin-dialog';
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification';

import { useApparence } from './apparence';
import { useI18n, type MessageKey } from './i18n';
import { GuideOverlay, type GuideAction } from './guide';
import { notifActive, notifie, setNotifActive, texteNotification } from './notification';
import {
  lireDemarrage,
  reglerDemarrage,
  type EtatDemarrage,
} from './demarrage';
import { exporterRapport, purgerJournal } from './diagnostic';

type Source = {
  name: string;
  lang: string;
  domains?: string[];
  /** Vrai pour les sources importées par l'utilisateur (`.js` local). */
  custom?: boolean;
  /** Nom d'affichage libre, distinct de l'identifiant `name`. */
  displayName?: string;
};

/** Reflète `CustomSource` de `store.rs`. Retourné par `lister_sources_custom`
 *  et `importer_source`. */
type CustomSource = {
  id: string;
  name: string;
  lang: string;
  path: string;
  installed_at: number;
};
/** Reflète `RapportSauvegarde` de `backup.rs`. Retourné par
 *  `exporter_sauvegarde` et `importer_sauvegarde` — `null` si le dialogue a
 *  été annulé. Les comptes sont des décomptes du fichier à l'export, des
 *  **deltas** à l'import (une entrée déjà identique ne compte pas). */
type RapportSauvegarde = {
  chemin: string;
  categories: number;
  favoris: number;
  historique: number;
  signets: number;
};
type Manga = {
  url: string;
  title: string;
  source: string;
  /** URL distante de la couverture. **Ne jamais l'utiliser dans un `<img src>`** :
   *  la webview n'a ni user-agent, ni cookies, ni déblocage Cloudflare, et
   *  l'échec est silencieux (vignette vide, console propre). */
  coverUrl?: string | null;
  /** Jeton `tatami://cover/...` — la seule source à afficher. */
  coverToken?: string | null;
  authors?: string[];
  altTitle?: string | null;
  description?: string | null;
  state?: string | null;
  rating?: number;
  contentRating?: string | null;
  tags?: Tag[];
};
/** Infobulle de survol : la carte survolée et la boîte qu'elle occupait au
 *  moment où l'infobulle s'est ouverte (pour la placer à côté). */
type SurvolCarte = { manga: Manga; ancre: RectSurvol };
/** Page d'un `.cbz` déjà téléchargé : servie par Rust, sans moteur ni réseau. */
type LocalPage = { index: number; token: string; name: string; width: number; height: number };
/** Résumé d'une passe de recherche globale (`recherche_globale`).
 *
 *  Les noms de champs sont ceux que Rust sérialise — snake_case, dérivé de
 *  `Resume` dans `src-tauri/src/recherche.rs`. `invoke<Type>` est une
 *  affirmation que rien ne vérifie (mesuré le 2026-10-09 sur `Progression`) :
 *  `pnpm ipc:check` est la seule porte, et elle compare aux paires déclarées. */
type ResumeRecherche = {
  id: string;
  sources_interrogees: number;
  sources_avec_resultats: number;
  sources_en_echec: number;
  partielle: boolean;
};
/** Charge utile d'un `recherche://resultat` : les fiches d'**une** source.
 *  `id` est la passe : un lot d'une passe remplacée doit être ignoré. */
type RechercheLot = { id: string; source: string; list: Manga[] };
/** Référence stable : `reader?.pages ?? []` créerait un nouveau tableau à chaque
 *  rendu, donc les `useMemo` de la bande recalculeraient sans cesse. */
const EMPTY_PAGES: Page[] = [];
/** Lecteur paginé (tâche 0.10) : les images viennent du protocole `tatami://`,
 *  jamais d'un appel direct aux hôtes distants. */
/** Un favori enregistré par l'utilisateur (table `favorites`). */
type Bookmark = {
  source: string;
  manga_url: string;
  chapter_url: string;
  title: string;
  cover_url: string | null;
  /** Jeton `tatami://cover/...` — seul champ à afficher (cf. `Manga.coverUrl`). */
  cover_token: string | null;
  chapter_title: string | null;
  page_index: number;
  page_count: number;
  created_at: number;
};

type Category = {
  id: number;
  name: string;
  color: number;
};

type Favorite = {
  source: string;
  manga_url: string;
  title: string;
  cover_url: string | null;
  cover_token: string | null;
  content_rating: string | null;
  added_at: number;
  category_id: number | null;
  category_color: number | null;
  /** Nombre de chapitres de la série, mémorisé à l'ouverture de la fiche.
   *  `0` = inconnu. Rempli par le cœur (`favorites.chapters_total`). */
  chapters_total: number;
  /** Chapitres marqués lus, déjà borné par `chapters_total` côté Rust. */
  chapters_read: number;
};

/** Tâche 3.2 — un chapitre tel que le planificateur le rapporte.
 *
 *  Les champs sont en `snake_case` comme le contrat Rust : le moteur sérialise
 *  `Nouveaute`/`Chapitre` directement dans le payload de l'évènement, sans couche
 *  de conversion. Le nom du champ EST donc le nom Rust, sans quoi `titre`
 *  arriverait `undefined`.
 */
type MajChapitre = {
  url: string;
  titre: string;
  numero: number | null;
  depose_le: number | null;
};

/** Un favori qui a reçu des chapitres nouveaux.
 *
 *  `total` et `chapitres` diffèrent quand `tronque` est vrai : `chapitres` est
 *  plafonné côté moteur, `total` est le compte réel. C'est `total` qu'il faut
 *  afficher — `chapitres.length` annoncerait un nombre faux dès qu'un série
 *  dépasse le plafond. Le détail l'affirme explicitement.
 */
type MajNouveaute = {
  source: string;
  manga_url: string;
  titre: string;
  chapitres: MajChapitre[];
  total: number;
  tronque: boolean;
};

type MajRate = {
  source: string;
  manga_url: string;
  motif: string;
};

/** Le payload de `maj://nouveaux-chapitres` : un bilan de passe complet.
 *
 *  `verifies` / `sources` / `ignores` sont pour le résumé de la ligne « dernière
 *  vérification ». `desactive` sert à distinguer « coupée par le réglage » de
 *  « n'a rien trouvé » — sans quoi l'écran afficherait « 0 nouveau » alors que
 *  la veille ne tournait pas du tout.
 */
type MajPasse = {
  nouveaux: MajNouveaute[];
  rates: MajRate[];
  verifies: number;
  sources: number;
  ignores: number;
  desactive: boolean;
};

/** Une entrée du flux, conservée côté interface après la réception.
 *
 *  `vue` est false tant que l'utilisateur n'a pas ouvert la ligne : le flux est
 *  persistant (on peut le rouvrir au redémarrage), mais ouvrir une ligne doit
 *  rester un geste volontaire.
 */
type MajItem = MajNouveaute & { at: number; vue: boolean };

/** Tâche 3.5 — les réglages du planificateur, tels que renvoyés par Rust.
 *
 *  Les bornes (`*_min_s`, `*_max`) voyagent **depuis** le cœur : c'est
 *  `Reglages::bornes()` qui les connaît, donc l'écran ne peut pas proposer une
 *  valeur que le moteur corrigerait en silence. Les recopier ici ferait
 *  diverger les deux à la première modification.
 */
type PlanReglages = {
  periode_s: number;
  delai_source_s: number;
  max_par_passe: number;
  max_sources_par_passe: number;
  actif: boolean;
  /** Télécharge les nouveaux chapitres des favoris à leur détection. */
  auto_download: boolean;
  periode_min_s: number;
  delai_source_min_s: number;
  max_par_passe_max: number;
  max_sources_max: number;
  dernier_pass: number;
};

/** Écriture **partielle** : seuls les champs fournis voyagent.
 *
 *  Chaque paramètre de la commande est un `Option`, donc un champ omis garde sa
 *  valeur — c'est ce qui permet d'envoyer le seul réglage qu'on change.
 *
 *  **Les clés sont en `camelCase`, volontairement.** Tauri convertit
 *  `camelCase` en `snake_case` côté Rust, et **ignore silencieusement** une clé
 *  déjà en `snake_case`. Mesuré le 2026-10-05 : `periode_s` passait sans erreur
 *  et n'était pas pris — le réglage ne bougeait pas et la commande répondait
 *  quand même avec les anciennes valeurs. Le reste du projet suit déjà cette
 *  convention (`mangaUrl`, `timeoutSecs`, `chapterUrl`).
 */
type PlanPatch = Partial<{
  periodeS: number;
  delaiSourceS: number;
  maxParPasse: number;
  maxSourcesParPasse: number;
  actif: boolean;
  autoDownload: boolean;
}>;

/** Périodes proposées, en secondes. Le plancher est **filtré** à l'affichage
 *  par `plan.periode_min_s` : proposer une valeur que le moteur refuse serait
 *  une interface qui ment.
 */
const PERIODES = [900, 1800, 3600, 3 * 3600, 6 * 3600, 12 * 3600, 86400];
/** Délais par source proposés, en secondes. */
const DELAIS = [5, 10, 20, 30, 60, 120, 300];

/** Durée lisible et **traduite** : « 15 min », « 6 h », « 1 jour ».
 *
 *  La première version renvoyait « 1 jour » en dur, donc l'écran english
 *  affichait « every 1 jour ». Les unités passent par `t`.
 */
function dureeFr(t: ReturnType<typeof useI18n>['t'], s: number): string {
  if (s < 3600) return t('duree.min', { n: Math.round(s / 60) });
  if (s < 86400) {
    const h = Math.round(s / 3600);
    return h === 1 ? t('duree.heure1') : t('duree.heure', { n: h });
  }
  const j = Math.round(s / 86400);
  return j === 1 ? t('duree.jour1') : t('duree.jour', { n: j });
}

/** Tâche 2.4 — ce qu'un import de dossier a produit, tel que renvoyé par Rust.
 *
 *  `refuses` est un tableau de paires `[nom, refus]` : Rust sérialise un
 *  `Vec<(String, Refus)>` en tableau de tableaux, pas en objet.
 *
 *  Le motif est un **code**, pas une phrase : Rust n'a pas à connaître les
 *  langues de l'interface. La version initiale renvoyait du français, et
 *  l'écran anglais affichait « pas un fichier .cbz » au milieu de ses libellés
 *  anglais — mesuré, puis corrigé en code + `detail` technique.
 */
type RefusCode =
  | 'pas-un-cbz'
  | 'archive-illisible'
  | 'aucune-image'
  | 'nom-chapitre'
  | 'collision'
  | 'copie-impossible';

type ImportRapport = {
  dir: string;
  importes: number;
  refuses: [string, { code: RefusCode; detail?: string | null }][];
  titre: string;
};

/** Rend un chemin lisible par un humain.
 *
 *  Rust renvoie le chemin **canonicalisé**, donc préfixé de `\\?\` sur Windows
 *  (forme longue). C'est indispensable en interne — c'est ce qui permet les
 *  chemins longs au-delà de 260 caractères — mais illisible à l'écran, et
 *  l'utilisateur ne doit pas avoir à le savoir pour retrouver son dossier dans
 *  l'explorateur.
 */
function cheminLisible(p: string): string {
  return p.startsWith('\\\\?\\') ? p.slice(4) : p;
}

/** Table **explicite** des motifs d'import, code → clé de traduction.
 *
 *  Une clé construite à la volée (`import.refus.${code}`) aurait deux défauts
 *  mesurés : `i18n:check` ne voit que les appels `t()` littéraux, donc il
 *  signalait les six motifs comme morts ; et un code ajouté côté Rust sans
 *  traduction afficherait la clé brute, sans le moindre avertissement.
 *
 *  Ici le type est `Record<RefusCode, …>` : **un code nouveau ne compile pas**
 *  tant que sa traduction n'est pas branchée. C'est le compilateur qui tranche,
 *  pas une recherche de texte.
 */
const MOTIF_REFUS: Record<RefusCode, Parameters<ReturnType<typeof useI18n>['t']>[0]> = {
  'pas-un-cbz': 'import.refus.pas-un-cbz',
  'archive-illisible': 'import.refus.archive-illisible',
  'aucune-image': 'import.refus.aucune-image',
  'nom-chapitre': 'import.refus.nom-chapitre',
  collision: 'import.refus.collision',
  'copie-impossible': 'import.refus.copie-impossible',
};

/** Traduit un motif d'import. `{detail}` n'existe que pour les refus qui en ont
 *  un — les clés sans paramètre le laissent tel quel.
 */
function motifRefus(
  t: ReturnType<typeof useI18n>['t'],
  r: { code: RefusCode; detail?: string | null },
): string {
  const detail = r.detail ?? '';
  // Un refus sans détail (par exemple « pas un .cbz ») ne doit pas afficher un
  // `{detail}` vide ni un `{nom}` en trop.
  return detail ? t(MOTIF_REFUS[r.code], { detail }) : t(MOTIF_REFUS[r.code], {});
}

/** Une entrée de l'historique de lecture (table `history`). */
type HistoryItem = {  source: string;
  manga_url: string;
  title: string;
  cover_url: string | null;
  cover_token: string | null;
  content_rating: string | null;
  chapter_url: string | null;
  chapter_title: string | null;
  chapter_index: number;
  page_index: number;
  page_count: number;
  read_at: number;
};

type Reader = {
  chapter: Chapter;
  pages: Page[];
  index: number;
  source: string;
  /** Le chapitre vient du disque : aucune requête ne part vers le site. */
  horsLigne?: boolean;
  mangaTitre?: string;
  /** URL du webtoon : le lecteur doit se suffire à lui-même pour enregistrer
   *  la progression, sans dépendre d'une fiche ouverte. */
  mangaUrl?: string;
  coverUrl?: string | null;
};
type Tag = { key: string; title: string };
type LibraryItem = {
  title: string;
  source: string;
  url: string;
  coverUrl?: string | null;
  /** Jeton `tatami://cover/...` — seul champ à afficher (cf. `Manga.coverUrl`). */
  coverToken?: string | null;
  dir: string;
  downloaded: number;
  totalChapters: number;
  complete: boolean;
  sizeBytes: number;
  updatedAt: number;
  chapters: { url: string; title: string; file: string }[];
};
/** Un webtoon dans la file de téléchargement multi-sélection. */
type QueueItem = {
  key: string;
  title: string;
  source: string;
  total: number;
  done: number;
  skipped: number;
  failed: number;
  state: 'attente' | 'téléchargement' | 'terminé' | 'erreur' | 'pause';
  current?: string;  /** Pourquoi le téléchargement s'est arrêté, quand il s'est arrêté.
   *
   *  Mesuré le 2026-10-09 (audit) : le `catch` de la boucle faisait
   *  `failed += 1` et **jetait la cause**. L'item passait en `erreur` avec
   *  `current` = le libellé du chapitre, et rien d'autre. Or le chemin simple
   *  (`downloadChapter`) affiche `t('erreur.telechargement', { raison })` — la
   *  file, elle, perd l'information au moment où l'utilisateur en a le plus
   *  besoin : un téléchargement de 40 chapitres qui échoue au 37ᵉ.
   *
   *  Un 403 du CDN, un challenge non résolu et un disque plein sont trois
   *  problèmes à trois remèdes différents. */
  raison?: string;
};
type Progress = {
  source: string;
  chapter: string;
  page: number;
  total: number;
  done: boolean;
  error: string | null;
};

/** Avancement d'un lot de chapitres demandé depuis une fiche.
 *
 *  Mesuré le 2026-10-18 : la barre de la fiche affichait « Chapitre 13 —
 *  page 7/19 », donc la progression d'**une page** alors que l'utilisateur
 *  avait demandé 45 chapitres. Le compteur de chapitres dit ce qui est fini ;
 *  la page dit seulement que le chapitre en cours avance. */
type LotChapitres = {
  source: string;
  url: string;
  total: number;
  done: number;
  failed: number;
};

/** Ce que l'historique sait d'une lecture, tel que `derniere_lecture` le rend.
 *
 *  `chapterUrl` est la seule clé **stable** : c'est elle qui permet de retrouver
 *  le chapitre dans la liste. `chapterIndex` est un rang au moment de la lecture
 *  — une source qui réordonne sa liste le rendrait faux — donc il ne sert qu'à
 *  afficher un numéro, jamais à adresser le chapitre. */
/** **snake_case, parce que c'est ce que le cœur sérialise.** `HistoryEntry`
 *  porte un `#[derive(Serialize)]` **sans** `rename_all`, donc ses champs
 *  sortent en `chapter_url`, `page_index`… et non en camelCase. Mesuré le
 *  2026-10-09 : le type était déclaré en camelCase, donc `chapterUrl` valait
 *  `undefined`, `repriseUtile` renvoyait `false`, et le marqueur comme le bouton
 *  « reprendre » **n'apparaissaient jamais** — pour une raison invisible à
 *  `tsc`, qui ne vérifie pas ce que le cœur sérialise réellement.
 *
 *  Corollaire : tout `invoke<Type>` est une **affirmation**, pas une conversion
 *  vérifiée. Le garde qui l'empêche de mentir est `check-type-ipc.mjs`
 *  (`pnpm ipc:check`), et le test Rust `les_champs_de_history_entry_sont_snake_case`.
 */
type Progression = {
  // Les douze champs de `HistoryEntry` (`store.rs`), pas seulement ceux que
  // l'écran de reprise consomme. Déclarer une **vue** sous le nom de la charge
  // utile fait qu'un champ ajouté côté cœur reste invisible ici : `pnpm
  // ipc:check` le signalait dans les deux sens, et il avait raison — lire moins
  // de champs que le cœur n'en envoie n'est pas un défaut, mais **dire** que le
  // type est la charge utile alors qu'il en omet sept, c'est une affirmation
  // fausse que rien ne vérifiait.
  source: string;
  manga_url: string;
  title: string;
  cover_url: string | null;
  cover_token: string | null;
  content_rating: string | null;
  chapter_url: string | null;
  chapter_title: string | null;
  chapter_index: number;
  page_index: number;
  page_count: number;
  read_at: number;
};

/** La reprise est-elle assez complète pour être proposée ?
 *
 *  Un `chapterUrl` manquant veut dire « on a lu ce webtoon, mais on ne sait pas
 *  à quel chapitre » — cas réel d'une reprise depuis l'accueil, qui ne charge pas
 *  la fiche. Proposer « reprendre » sans chapitre enverrait vers une liste
 *  complète sans savoir où aller : c'est pire que rien. */
function repriseUtile(p: Progression | null): p is Progression {
  return !!p && !!p.chapter_url;
}

/** Charge utile de `etat_maj` / `verifier_maj` / `installer_maj` (`maj.rs`). */
type VersionDisponible = {
  version: string;
  versionCourante: string;
  /** Notes du manifeste, texte brut ou Markdown : affichées telles quelles. */
  notes: string | null;
  dateMs: number | null;
};

type EtatMaj = {
  versionCourante: string;
  disponible: VersionDisponible | null;
  derniereVerificationMs: number | null;
  installationEnCours: boolean;
};

/** Charge utile de `mise-a-jour://progression`. */
type ProgressionMaj = {
  recu: number;
  /** `null` quand le serveur n'annonce pas de `Content-Length`. */
  total: number | null;
};

/** Codes d'erreur du cœur → clés de traduction.
 *
 *  Une table et non un `t(`maj.erreur.${code}`)` : `pnpm i18n:check` lit les
 *  littéraux, donc un gabarit ferait passer les six clés pour mortes. */
const MAJ_ERREUR_CLE: Record<CodeErreurMaj, MessageKey> = {
  reseau: 'maj.erreur.reseau',
  signature: 'maj.erreur.signature',
  espace: 'maj.erreur.espace',
  droits: 'maj.erreur.droits',
  nonConfigure: 'maj.erreur.non.configure',
  inconnu: 'maj.erreur.inconnu',
};

const PAGE = 24;
// Une source peut renvoyer plusieurs centaines de chapitres : on n'en rend
// qu'une tranche a la fois (le reste est derriere « Afficher plus »).
const CHAPTER_PAGE = 100;
const CHAPTER_STEP = 200;
// Squelettes de la fiche : assez pour remplir l'écran, pas plus.
//
// Mesuré le 2026-11-02 : le squelette rendait `CHAPTER_PAGE` (100) lignes quel
// que soit le webtoon. Sur « Pet Beasthuman » (11 chapitres), la liste arrivait
// et 89 lignes disparaissaient d'un coup — tout le contenu sous la grille
// remontait. Un squelette qui rétrécit est pire qu'un squelette court : il ne
// doit couvrir que la fenêtre visible (4 rangées de 6 ≈ 24 lignes).
const CHAPITRES_SQUELETTE = 24;
/** Résultats de recherche globale rendus d'un coup. Une passe peut remonter
 *  des centaines de fiches (1370 sources × 5) : on en rend une tranche, le
 *  reste est derrière « Voir plus de résultats ». */
const RECHERCHE_PAGE = 48;
const PAGE_KEY = 'tatami.pageSize';
const SOURCES_KEY = 'tatami.enabledSources';
/** Deuxième clé de la liste blanche : l'UNIVERS des noms déjà présentés.
 *
 *  Sans elle, un nom absent d'`enabledSources` est ambigu — désactivé par
 *  l'utilisateur, ou arrivé depuis ? Mesuré le 2026-10-10 : un script importé
 *  et toute source neuve d'une mise à jour du catalogue disparaissaient du
 *  catalogue, sans un mot. Voir `lib/liste-blanche.ts`.
 */
const SEEN_KEY = 'tatami.seenSources';
const SAFE_KEY = 'tatami.contentRating';
const TIMEOUT_KEY = 'tatami.listTimeout';
const TAGS_SHOWN = 24;
// Valeurs acceptées par les parsers (enum ContentRating). Une seule à la fois :
// en envoyer plusieurs lève « Multiple Content ratings are not supported ».
/** Palette des catégories. La base ne stocke qu'un INDEX, jamais une couleur :
 *  ces variables sont les seules à fournir une teinte, cf. AGENTS.md §9.2. */
const CATEGORY_COLORS = [
  'var(--cat-1)',
  'var(--cat-2)',
  'var(--cat-3)',
  'var(--cat-4)',
  'var(--cat-5)',
  'var(--cat-6)',
  'var(--cat-7)',
  'var(--cat-8)',
] as const;

function couleurCategorie(index: number | null | undefined): string {
  if (index == null) return 'var(--text-3)';
  return CATEGORY_COLORS[(index - 1) % CATEGORY_COLORS.length];
}

type Tri = 'source' | 'az' | 'za';

const TRIS: { value: Tri; cle: MessageKey }[] = [
  { value: 'source', cle: 'tri.source' },
  { value: 'az', cle: 'tri.az' },
  { value: 'za', cle: 'tri.za' },
];

// Les libellés sont des CLÉS i18n, pas du texte : la liste est constante mais
// sa traduction dépend de la langue courante.
const RATINGS = [
  { value: 'SUGGESTIVE', cle: 'reglages.rating.suggestive' },
  { value: 'SAFE', cle: 'reglages.rating.safe' },
  { value: 'ALL', cle: 'reglages.rating.all' },
] as const satisfies readonly { value: string; cle: MessageKey }[];

const TIMEOUTS = [30, 60, 120] as const;

const INCOGNITO_KEY = 'tatami.incognito';
/** Préférence : le tirage de l'accueil tient compte des favoris et lectures. */
const ACCUEIL_PERSO_KEY = 'tatami.accueil.perso';
/** Derniers termes cherchés (6 au plus), proposés sous le champ. */
const RECH_RECENTS_KEY = 'tatami.recherche.recent';
const RECH_RECENTS_MAX = 6;
// Préférences de la mise à jour **de l'application** (ADR 0020).
//
// `tatami.maj` désigne déjà les **chapitres** nouveaux du planificateur : le
// préfixe `updater` évite deux significations pour une même famille de clés.
// Ce sont des préférences d'affichage et de fréquence, pas une donnée que le
// cœur applique — d'où `localStorage` (AGENTS.md §6).
const MAJ_AUTO_KEY = 'tatami.updater.auto';
const MAJ_DERNIER_KEY = 'tatami.updater.dernier';
/** Nom de l'événement de progression, tenu de `maj::EVT_PROGRESSION`. */
const EVT_MAJ_PROGRESSION = 'mise-a-jour://progression';
const RECENT_LIMIT = 24;

/** Délai maximal d'une requête de découverte de l'accueil : c'est du trafic
 *  de fond, et le réglage utilisateur peut aller à 60 s. Mesuré le
 *  2026-12-19 sur l'app réelle : 2 réponses pour 11 requêtes, donc une passe
 *  pouvait durer une minute et un clic ressemblait à une panne.
 *  10 s et non 8 : `list_timeout` côté Rust borne `timeout_secs` à 10 s
 *  minimum, un 8 serait silencieusement relevé à 10. */
const DELAI_DECOUVERTE_S = 10;

/** Écart d'apparition entre deux cartes de la découverte (cascade bornée). */
const DELAI_CASCADE_MS = 35;

function loadPrefs(): {
  pageSize: number;
  enabled: string[] | null;
  rating: string;
  listTimeout: number;
} {
  if (typeof window === 'undefined') {
    return { pageSize: PAGE, enabled: null, rating: 'SUGGESTIVE', listTimeout: 60 };
  }
  const raw = window.localStorage.getItem(PAGE_KEY);
  const rawSources = window.localStorage.getItem(SOURCES_KEY);
  const rawRating = window.localStorage.getItem(SAFE_KEY);
  const rawTimeout = window.localStorage.getItem(TIMEOUT_KEY);
  return {
    pageSize: raw ? Number(raw) || PAGE : PAGE,
    // **JSON.parse gardé** par `lireListeSources`. Mesuré le 2026-10-09 : un
    // `JSON.parse` nu ici faisait échouer l'effet de montage **avant**
    // `chargerSources()`, `refreshDownloads()` et les trois `listen` — donc
    // l'app démarrait sans bibliothèque, sans téléchargements et sans écouteur
    // d'événements, sans le dire. Voir `lib/prefs-tolérantes.ts` et ses tests.
    enabled: lireListeSources(rawSources),
    rating: rawRating || 'SUGGESTIVE',
    listTimeout: rawTimeout ? Number(rawTimeout) || 60 : 60,
  };
}
const TABS = [
  { id: 'home', cle: 'nav.accueil' },
  { id: 'lectures', cle: 'nav.collection' },
  { id: 'catalog', cle: 'nav.catalogues' },
  { id: 'downloads', cle: 'nav.telechargements' },
  { id: 'settings', cle: 'nav.parametres' },
] as const;

// ---------- Notifications (toasts) ----------

/** Durée d'affichage d'une notification, demande explicite de l'utilisateur. */
const TOAST_DUREE_MS = 3000;

/**
 * Compteur d'identifiants pour les toasts.
 *
 * `Date.now()` ne suffit pas : deux notifications dans la même milliseconde
 * partageraient le même identifiant, et la première ferait disparaître la
 * seconde avec elle. Même famille que le dossier temporaire des tests Rust.
 */
let compteurToast = 0;

type ToastKind = 'info' | 'download' | 'resume' | 'new' | 'update' | 'error';
type Toast = {
  id: number;
  texte: string;
  kind?: ToastKind;
  titre?: string;
  description?: string;
  coverToken?: string | null;
  actionLabel?: string;
  onAction?: () => void;
};

/**
 * Pile de notifications, rendue hors du flux : elle survit au changement de vue
 * et n'en décale aucune.
 *
 * La croix est un vrai `<button>` avec un nom accessible — sans lui, la seule
 * façon de fermer une notification au clavier serait d'attendre les 3 secondes.
 */
function Toaster({
  toasts,
  onClose,
}: {
  toasts: Toast[];
  onClose: (id: number) => void;
}) {
  const { t } = useI18n();
  if (toasts.length === 0) return null;
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((x) => {
        const riche = !!(x.titre || x.description || x.kind);
        if (!riche) {
          return (
            <div className="toast" key={x.id}>
              <span className="toast-texte">{x.texte}</span>
              <button
                className="toast-fermer"
                aria-label={t('notification.fermer')}
                title={t('notification.fermer')}
                onClick={() => onClose(x.id)}
              >
                {'×'}
              </button>
            </div>
          );
        }
        return (
          <div className={`toast toast-${x.kind ?? 'info'}`} key={x.id}>
            <div className="toast-vignette">
              {x.coverToken ? (
                <Vignette jeton={x.coverToken} titre={x.titre ?? x.texte} classe="toast-cover" />
              ) : (
                <span className="toast-symbole" aria-hidden="true">
                  {x.kind === 'download' ? '↓' : x.kind === 'resume' ? '▶' : x.kind === 'new' ? '•' : x.kind === 'update' ? '↻' : x.kind === 'error' ? '!' : 'i'}
                </span>
              )}
            </div>
            <div className="toast-corps">
              <span className="toast-categorie">{t(`toast.categorie.${x.kind ?? 'info'}` as MessageKey)}</span>
              <strong className="toast-titre">{x.titre ?? x.texte}</strong>
              {x.description && <span className="toast-description">{x.description}</span>}
              {x.actionLabel && x.onAction && (
                <button
                  className="toast-action"
                  onClick={() => {
                    x.onAction?.();
                    onClose(x.id);
                  }}
                >
                  {x.actionLabel}
                </button>
              )}
            </div>
            <button
              className="toast-fermer"
              aria-label={t('notification.fermer')}
              title={t('notification.fermer')}
              onClick={() => onClose(x.id)}
            >
              {'×'}
            </button>
          </div>
        );
      })}
    </div>
  );
}
 
// Bandeau d'avertissement : base en mémoire (repli de secours).
// Affiche un message fixe en haut de la fenêtre tant que la base est en mémoire.
function BaseMemoireBanner({ visible }: { visible: boolean }) {
  const { t } = useI18n();
  if (!visible) return null;
  return (
    <div className="bandeau-memoire" role="alert" aria-live="assertive">
      <span>{t('bandeau.base_en_memoire')}</span>
      <button
        className="bandeau-fermer"
        aria-label={t('notification.fermer')}
        title={t('notification.fermer')}
        onClick={() => window.localStorage.setItem('bandeau_memoire_masque', '1')}
      >
        {'×'}
      </button>
    </div>
  );
}
 
// Barre d'application persistante : brand + onglets, visible dans toutes les vues.
function AppBar({
  tab,
  onTab,
  children,
}: {
  tab: string;
  onTab: (id: string) => void;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="appbar">
      <div className="brand">
        <span className="logo" />
        {t('app.nom')}
      </div>
      <nav className="tabs" role="tablist" aria-label={t('nav.catalogues')}>
        {TABS.map((tabule) => (
          <button
            key={tabule.id}
            className="tab"
            role="tab"
            // Attribut stable : un onglet se cible par son id, jamais par son
            // libellé — qui change avec la langue et casse toute sonde (leçon
            // AGENTS.md §14).
            data-tab={tabule.id}
            aria-selected={tab === tabule.id}
            onClick={() => onTab(tabule.id)}
          >
            {t(tabule.cle)}
          </button>
        ))}
      </nav>
      {children}
    </div>
  );
}

/** Couverture via le moteur : même protocole, préfixe `cover/`.
 *
 *  C'est cette fonction, et non `coverUrl`, qui doit alimenter un `<img src>`.
 *  Rust répond `undefined` si la série n'a pas de couverture, ce qui laisse la
 *  vignette de remplacement s'afficher au lieu d'une image cassée. */
function coverSrc(token?: string | null): string | undefined {
  return token ? `http://tatami.localhost/cover/${token}` : undefined;
}

/**
 * Une vignette de couverture qui **se replie** quand la source ne la sert pas.
 *
 * Mesuré le 2026-10-17 sur `custom:niadd-fr` : sur les 60 couvertures de son
 * catalogue, **4 sont des fichiers vides chez la source** — servis `200
 * image/jpeg`, `Content-Length: 0`, `etag: "…-0"`, mis en cache 30 jours par
 * Cloudflare. Le moteur les refuse (`octetsImage`, « empty cover body »), le
 * cœur répond 404, et sans `onError` la carte affichait une **image cassée**
 * que rien n'expliquait. Le site fait l'inverse : son `<img>` porte un
 * `onerror` vers son logo par défaut.
 *
 * Un `onError` ne relance rien — le corps est vide, il le restera — il affiche
 * l'initiale du titre, comme le fait déjà un jeton absent. L'état retient **quel
 * jeton** a échoué, et non un simple booléen : sinon une vignette réutilisée
 * pour une autre série (fiche suivante, recherche relancée) garderait
 * l'initiale alors que sa couverture est valable.
 *
 * Déclaré **au niveau du module**, comme `Toaster` et `AppBar` : un composant
 * écrit dans le corps de la page serait un nouveau type à chaque rendu, donc
 * React le remonterait et l'état « cassée » repartirait de zéro à l'infini
 * (`react-hooks/static-components`, refusé par `pnpm lint`).
 */
function Vignette({
  jeton,
  titre,
  classe = 'thumb',
}: {
  jeton?: string | null;
  titre: string;
  classe?: string;
}) {
  const [cassee, setCassee] = useState<string | null>(null);
  if (!jeton || cassee === jeton) {
    return (
      <span className={`${classe} thumb-empty`} aria-hidden="true">
        {(titre.trim()[0] ?? '?').toUpperCase()}
      </span>
    );
  }
  return (
    <img
      className={classe}
      src={coverSrc(jeton)}
      alt=""
      loading="lazy"
      onError={() => setCassee(jeton)}
    />
  );
}

/**
 * Infobulle de survol d'une carte webtoon : ce que la liste ne montre pas
 * (statut, auteur, genres, note, résumé) sans avoir à ouvrir la fiche.
 *
 * Montée dans `renderSuperpositions()`, donc **hors de `.manga`** (qui a
 * `overflow: hidden` et un `transform` au survol : un enfant y serait rogné
 * ou déplacé avec la carte) et en `position: fixed` comme le toast et le
 * bouton retour en haut. Elle n'est rendue que lorsqu'une carte est survolée
 * — l'export statique ne la voit jamais côté serveur. `pointer-events: none`
 * pour ne pas voler le survol ni intercepter le clic de la carte décrite.
 *
 * Positionnement : `placerInfobulle` (pur, testé) choisit le côté, puis
 * `useLayoutEffect` pose `left`/`top` sur le nœud **avant la peinture**
 * — pas de `setState` dans un effet, donc pas de rendu en cascade.
 */
function InfobulleSurvol({
  survol,
  nomSource,
}: {
  survol: SurvolCarte | null;
  nomSource: (nom: string) => string;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement | null>(null);
  const ancre = survol?.ancre ?? null;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !ancre) return;
    const placer = () => {
      const boite = el.getBoundingClientRect();
      const p = placerInfobulle(
        ancre,
        { largeur: boite.width, hauteur: boite.height },
        { largeur: window.innerWidth, hauteur: window.innerHeight },
      );
      el.style.left = `${Math.round(p.gauche)}px`;
      el.style.top = `${Math.round(p.haut)}px`;
      el.style.visibility = 'visible';
      el.dataset.cote = p.cote;
    };
    placer();
    // Le résumé arrive parfois après le premier rendu (`details`) : la
    // boîte grandit, donc on recalcule au lieu de laisser le bas dépasser.
    const observateur = new ResizeObserver(placer);
    observateur.observe(el);
    window.addEventListener('resize', placer);
    return () => {
      observateur.disconnect();
      window.removeEventListener('resize', placer);
    };
  }, [ancre]);

  if (!survol) return null;

  const { manga } = survol;
  const nom = nomSource(manga.source);
  // L'en-tête porte déjà la source : la ligne « Source » de `infoRows` serait
  // un doublon, et son libellé brut n'a pas le `displayName` des sources perso.
  const rows = infoRows(manga, t, '');
  const resume = plainText(manga.description);

  return (
    <div className="survol-infobulle" role="tooltip" ref={ref}>
      <div className="survol-entete">
        <Vignette jeton={manga.coverToken} titre={manga.title} classe="survol-cover" />
        <div className="survol-titres">
          <strong className="survol-titre">{manga.title}</strong>
          <span className="survol-source">{nom}</span>
        </div>
        {manga.contentRating === 'ADULT' && (
          <span className="survol-adulte">{t('carte.adulte')}</span>
        )}
      </div>
      {rows.length > 0 && (
        <dl className="survol-rows">
          {rows.map((r) => (
            <div className="survol-row" key={r.label}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {resume && (
        <div className="survol-resume">
          <span className="survol-resume-label">{t('survol.resume')}</span>
          <p className="survol-texte">{resume}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Retour en haut des longues listes. Demandé le 2026-10-25 : « l'icône
 * revenir en haut quand je suis trop en bas dans la liste des webtoons ».
 *
 * Rendu dans `renderSuperpositions()`, donc sur **toutes** les vues à
 * défilement (accueil, catalogue, fiche, téléchargements) et pas dans le
 * lecteur — qui a déjà le sien dans sa barre et n'appelle pas
 * `renderSuperpositions()`. Une seule insertion : chaque vue à sa liste, un
 * bouton par vue aurait fait sept copies.
 *
 * `useSyncExternalStore` plutôt qu'un `useEffect` + `setState` : la valeur est
 * juste au montage (une liste rouverte déjà défilée l'affiche tout de suite) et
 * `react-hooks/set-state-in-effect` refuse le motif « setState dans l'effet ».
 *
 * Seuil à 400 px — mesuré le 2026-10-25 : avec 600 px, la liste des sources ne
 * l'affichait jamais (défilement maximal 458 px dans une fenêtre de 745 px) ;
 * la moitié d'un écran suffit pour « je suis trop en bas ».
 */
const SEUIL_RETOUR_HAUT_PX = 400;

function abonnerAuDefilement(prevenir: () => void): () => void {
  window.addEventListener('scroll', prevenir, { passive: true });
  return () => window.removeEventListener('scroll', prevenir);
}

function RetourHaut() {
  const { t } = useI18n();
  const defile = useSyncExternalStore(
    abonnerAuDefilement,
    () => window.scrollY > SEUIL_RETOUR_HAUT_PX,
    () => false,
  );
  if (!defile) return null;
  return (
    <button
      className="retour-haut"
      type="button"
      onClick={() => {
        const reduire = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduire ? 'auto' : 'smooth' });
      }}
      aria-label={t('liste.haut')}
      title={t('liste.haut')}
    >
      {'⤒'}
    </button>
  );
}

// MangaDex et quelques Madara renvoient un UUID comme titre de chapitre :
// on retombe alors sur le numéro, sinon l'interface n'affiche qu'un identifiant.
const UUID_LIKE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function chapterLabel(c: Chapter): string {
  if (c.title && !UUID_LIKE.test(c.title)) return c.title;
  if (c.number != null) return `Chapitre ${c.number}`;
  return 'Sans titre';
}

/** Numéro brut quand la source en donne un : « Ch. 392 » plutôt que le titre.
 *  Les flottants se rounds : la capture montrait « Ch. 38.09999847… », une
 *  division flottante de la source ne doit pas fuiter dans l'interface. */
function chapterShort(c: Chapter): string {
  if (c.number == null) return chapterLabel(c);
  const n = c.number;
  if (!Number.isFinite(n)) return chapterLabel(c);
  if (Number.isInteger(n)) return `Ch. ${n}`;
  const arrondi = Math.round(n * 100) / 100;
  return `Ch. ${Number.isInteger(arrondi) ? arrondi.toFixed(0) : arrondi}`;
}



const DATE_FR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/** Date de publication d'un chapitre. Le moteur émet l'epoch en ms, 0 quand la
 *  source ne la fournit pas : dans ce cas on n'affiche rien plutôt qu'un 1970. */
function chapterDate(c: Chapter): string | null {
  const ms = c.uploadDate;
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return null;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return DATE_FR.format(d);
}

/** Les résumés de sources arrivent en HTML (mesuré sur REMANGA : `<p>…</p>`) ;
 *  on retire les balises et on retombe sur des espaces, sinon le balisage
 *  s'affiche tel quel dans le texte. */
function plainText(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Les états de série que le moteur énumère, dans l'ordre.
 *
 *  La traduction est dans le dictionnaire (`fiche.etat.*`), pas ici : cette
 *  table ne sert plus qu'à savoir si une clé est traduisible. Mesuré le
 *  2026-10-09 : elle était `Record<string, string>` avec les libellés français
 *  en dur, et `infoRows` était une fonction de module — donc sans `t`.
 *  En anglais, la fiche affichait « Statut / Auteur / Genres » au milieu d'un
 *  reste traduit.
 */
const ETATS_SERIE = [
  'ONGOING',
  'FINISHED',
  'ABANDONED',
  'LICENSED',
  'PUBLISHING_FINISHED',
  'ON_HIATUS',
  'NOT_YET',
  'DISCONTINUED',
  'UNKNOWN',
] as const;

/** Les lignes de la table d'informations : on n'affiche que ce que la source a
 *  réellement donné, une ligne vide est pire qu'une ligne absente. */
function infoRows(
  m: Manga | null,
  t: (k: MessageKey, v?: Record<string, string | number>) => string,
  libelleSource?: string,
): { label: string; value: string }[] {
  if (!m) return [];
  const rows: { label: string; value: string }[] = [];
  const state = m.state ? ETATS_SERIE.find((e) => e === m.state) : undefined;
  if (state && state !== 'UNKNOWN') {
    rows.push({ label: t('fiche.statut'), value: t(`fiche.etat.${state}`) });
  }
  if (m.authors && m.authors.length > 0) {
    rows.push({ label: t('fiche.auteur'), value: m.authors.join(', ') });
  }
  const genres = m.tags ?? [];
  if (genres.length > 0) {
    rows.push({ label: t('fiche.genres'), value: genres.map((g) => g.title).join(', ') });
  }
  const alt = plainText(m.altTitle);
  if (alt.length > 0) {
    rows.push({ label: t('fiche.titre.alternatif'), value: alt });
  }
  if (m.rating != null && m.rating > 0) {
    rows.push({ label: t('fiche.note'), value: t('fiche.note.valeur', { note: m.rating.toFixed(1) }) });
  }
  // Mesuré le 2026-10-18, sur `custom:rimuscan` : les détails d'une source
  // perso peuvent porter une chaîne vide pour certains champs, et la ligne
  // « Source » en sortait **avec un `<dd>` vide** — exactement la « ligne vide
  // pire qu'une ligne absente » que la doc de ce module proscrit. Une chaîne
  // vide n'est pas une donnée. `libelleSource` permet à l'infobulle de survol
  // de nommer la source par son `displayName` (ou de l'omettre quand son
  // en-tête la porte déjà).
  const valeurSource = String(libelleSource ?? m.source ?? '').trim();
  if (valeurSource) {
    rows.push({ label: t('fiche.source'), value: valeurSource });
  }
  return rows;
}

/** Ancienneté courte et traduite : « 5 mois », « 3 j », « il y a 2 h ».
 *
 *  Cette fonction était française en dur — contraire à `AGENTS.md` §7, qui
 *  interdit toute chaîne non traduite dans un composant. Mesuré le 2026-10-05
 *  en ajoutant l'écran 5.4 : alors que l'interface était en anglais, la date
 *  d'une panne s'affichait en français. Les unités passent donc par `t`, et il
 *  n'y a plus qu'une seule fonction de calcul.
 *
 *  Le type du premier paramètre reprend celui de `useI18n` (`Cle`), pas
 *  `string` : c'est lui qui fait qu'une clé d'i18n **inexistante ne compile
 *  pas**. Annoté en `string`, TypeScript aurait accepté n'importe quelle
 *  faute de frappe.
 */
function depuis(t: ReturnType<typeof useI18n>['t'], ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 0) return t('temps.aujourdhui');
  const min = Math.round(diff / 60_000);
  if (min < 60) return min <= 1 ? t('temps.instance') : t('temps.min', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('temps.heure', { n: h });
  const d = Math.round(h / 24);
  if (d < 31) return t('temps.jour', { n: d });
  const mo = Math.round(d / 30.44);
  // Le singulier a sa propre cle : mesuré le 2026-10-05 sur l'écran 5.4,
  // l'anglais affichait « 1 months ago ». Une seule clé `{n} mois` ne peut pas
  // faire les deux, l'anglais et le français n'ayant pas la même règle.
  if (mo < 12) return mo <= 1 ? t('temps.mois1') : t('temps.mois', { n: mo });
  const y = Math.floor(d / 365.25);
  return y <= 1 ? t('temps.an') : t('temps.ans', { n: y });
}

/* Tâche 0.16 : derniers chapitres dans la carte du catalogue.
   Coût assumé : UNE requête `chapters` par carte **visible**. Le cache local
   évite de répéter ces requêtes à chaque visite (30 min), et la concurrence
   est bornée pour ne pas marteler la source.

   **Bornée aux cartes visibles le 2026-10-17, sur mesure.** La marche couvrait
   tout le catalogue chargé (223 cartes pour `custom:rimuscan`) à 4 requêtes
   concurrentes, alors que le moteur n'a que 4 travailleurs : les quatre
   restaient occupés en permanence et toute requête demandée par l'utilisateur
   attendait derrière. Mesuré : 423 appels `chapters` en 13 min sans fin, et
   25 couvertures lancées à la même seconde passant de 0,5 s à 34,3 s pour la
   25ᵉ alors que le travail réel par image vaut ~1,3 s. La décision de qui
   interroger vit dans `lib/cartes-recentes.ts`, où elle est testée. */
const RECENT_KEY = 'tatami.recent';
const RECENT_TTL = 30 * 60 * 1000;
const RECENT_CONCURRENCY = 4;
/** Intervalle **minimal entre deux requêtes** vers la même source.
 *
 *  `RECENT_CONCURRENCY` borne le nombre de requêtes **en vol**, ce qui
 *  n'est pas la même chose que le débit : quatre appels de 0,5 s se
 *  relancent aussitôt. Mesuré le 2026-10-06 avant correction, le journal
 *  du serveur donnait un écart **minimum de 0 ms** sur trois rafales : des
 *  départs simultanés. Or `AGENTS.md` §10 demande de limiter le débit par
 *  source, et un hôte sent les rafales, pas le débit moyen.
 *
 *  Donc on sépare les deux notions : la concurrence reste à 4, et ce délai
 *  borne le débit par hôte.
 *
 *  **Abaissé de 800 à 300 ms le 2026-10-06**, sur plainte de l'utilisateur : à
 *  800 ms, les cartes visibles mettaient 9,4 s à se remplir. Mesuré ensuite :
 *  écart **minimum 248 ms**, médiane 400 ms — donc toujours **aucun départ
 *  simultané**, qui était le défaut réel. Le goulot n'était d'ailleurs pas
 *  l'intervalle : passer de 800 à 300 ms n'avait gagné que 0,7 s, alors que le
 *  tri « visible d'abord » en gagnait 3,6. Ce qui coûte, c'est la latence des
 *  réponses, pas l'intervalle.
 *
 *  Effet secondaire désirable : les cartes se remplissent
 *  **progressivement**, ce que la rafale masquait. Même état que le
 *  squelette : l'utilisateur voit le progrès au lieu d'un gel.
 */
const RECENT_INTERVALLE_MS = 300;

/** Prochain départ autorisé, **par source**. Module-level, donc partagé.
 *
 *  Première version, mesurée fausse : le compteur était local à l'effet des
 *  « derniers chapitres ». Mesuré le 2026-10-06 sur le journal du serveur,
 *  MANGADEX était bien à 800 ms (806, 793, 796, 799)… mais une autre source
 *  finissait sur **200 ms**. Cause : dès que l'effet se relance (changement de
 *  source, `latest` qui change), le compteur repart de zéro et un second flux
 *  frappe en parallèle. Deux horloges, aucune garantie.
 *
 *  D'où le niveau module : la politesse est une propriété de **l'hôte**, pas
 *  d'un effet React. Une seule horloge par source, donc un seul flux.
 *
 *  `Map` et non objet : une source s'appelle `__proto__` sur une source
 *  malveillante, pas sur un `Object.create(null)`.
 */
const prochainDepartParSource = new Map<string, number>();

/**
 * Attend son tour pour une requête **automatique** vers `source`.
 *
 *  Réservé au trafic de fond. Un clic de l'utilisateur — ouvrir une fiche, un
 *  signet, un chapitre — **n'attend pas** : faire attendre quelqu'un qui a
 *  cliqué pour rester poli envers le site serait l'inverse du but. Seules les
 *  requêtes que personne n'a demandées passent par ici.
 *
 *  La lecture puis l'écriture se font sans `await` entre les deux : le code
 *  JavaScript est mono-thread, donc deux.work Workers ne peuvent pas lire la
 *  même valeur et partir ensemble.
 */
async function attendreTourAutomatique(source: string): Promise<void> {
  const maintenant = Date.now();
  const depart = Math.max(maintenant, prochainDepartParSource.get(source) ?? 0);
  prochainDepartParSource.set(source, depart + RECENT_INTERVALLE_MS);
  const attente = depart - maintenant;
  if (attente > 0) await new Promise((r) => setTimeout(r, attente));
}
/** Plafond d'entrées du cache des « derniers chapitres ».
 *
 *  Le TTL purge l'essentiel ; ce plafond est le filet de sécurité pour qu'un
 *  cache ne puisse pas croître sans limite (voir `purgerCacheRecent`).
 */
const MAX_ENTREES_RECENT = 500;

/** Cache des « derniers chapitres » des cartes, avec purge des entrées mortes.
 *
 *  Le TTL existait **à la lecture** depuis le début, mais rien ne purgeait à
 *  l'écriture. Mesuré le 2026-10-06 : `tatami.recent` contenait **443 entrées
 *  dont 422 expirées**, 57 Ko — donc 95 % du cache ne servait plus à rien et
 *  continuait d'être réécrit à chaque série consultée.
 *
 *  La purge est ici, dans `saveRecentCache`, et nulle part ailleurs : c'est le
 *  seul endroit qui décide de la taille du cache. Le faire à la lecture aurait
 *  été prématuré — un cache n'a pas à être purgé pour être lu, et cela coûterait
 *  un `localStorage.setItem` par simple affichage.
 */
function loadRecentCache(): Record<string, EntreeRecent> {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as Record<string, EntreeRecent>) : {};
  } catch {
    return {};
  }
}

/** Retire les entrées trop vieilles, et borne le reste.
 *
 *  La borne est le filet de sécurité : même si le TTL change un jour, le cache
 *  ne peut pas croître sans limite. Mesuré : ~0,13 Ko par entrée, donc
 *  500 entrées ≈ 64 Ko, très en dessous du quota de ~5 Mo — mais un cache non
 *  borné finit toujours par le toucher, sur une machine qui browse beaucoup.
 */
function purgerCacheRecent(cache: Record<string, EntreeRecent>): Record<string, EntreeRecent> {
  const maintenant = Date.now();
  const vivants: [string, EntreeRecent][] = [];
  for (const [cle, entree] of Object.entries(cache)) {
    if (maintenant - (entree.at ?? 0) <= RECENT_TTL) vivants.push([cle, entree]);
  }
  // Les plus récentes d'abord, puis on garde les `MAX_ENTREES_RECENT` premières.
  vivants.sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0));
  return Object.fromEntries(vivants.slice(0, MAX_ENTREES_RECENT));
}

function saveRecentCache(cache: Record<string, EntreeRecent>) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(purgerCacheRecent(cache)));
  } catch {
    /* quota atteint : le cache est un confort, pas une donnée */
  }
}

/** Clés des cartes du catalogue **dans la fenêtre de lecture**.
 *
 *  C'est la seule source des requêtes « derniers chapitres » : une carte hors
 *  écran ne coûte rien tant que personne ne la regarde. Le prédicat est écrit
 *  **une seule fois** — la marche et la surveillance du défilement s'en servent
 *  toutes les deux, et deux copies finiraient par diverger, ce qui déplacerait
 *  silencieusement la borne.
 *
 *  L'appariement se fait par la clé exposée en `data-manga-key`, jamais par
 *  l'index. Mesuré le 2026-10-06 : la première version appariait le nᵉ bouton du
 *  DOM au nᵉ élément de la file, ce qui est faux — la file est filtrée (on saute
 *  les entrées déjà en cache) et la grille est rendue dans l'ordre de
 *  `latestTrie`, qui est trié. Les deux index divergeaient, donc le tri ne
 *  triait rien.
 */
function clesVisibles(): string[] {
  const cles: string[] = [];
  document.querySelectorAll<HTMLElement>('.manga-grid .manga[data-manga-key]').forEach((el) => {
    const r = el.getBoundingClientRect();
    // Une fenêtre de marge : ce qui est juste sous le bord remplit déjà la vue,
    // sinon un petit défilement laisserait des cartes vides.
    if (r.bottom > -window.innerHeight && r.top < window.innerHeight * 2) {
      const cle = el.getAttribute('data-manga-key');
      if (cle) cles.push(cle);
    }
  });
  return cles;
}

/** File de téléchargement persistée : ce qui reste à faire si l'app s'arrête. */
type SavedQueue = { items: Manga[]; startedAt: number };
const QUEUE_KEY = 'tatami.queue';
const READER_ZOOM_KEY = 'tatami.readerZoom';
const RAIL_KEY = 'tatami.readerRail';
// Vitesse d'auto-défilement choisie : une préférence d'affichage, donc
// `localStorage` (AGENTS.md §6), lue après hydratation comme le zoom.
const AUTO_VITESSE_KEY = 'tatami.readerAutoVitesse';
// Mode de lecture (bande/pagé, sens, double page, ajustement) : même nature,
// même mécanisme. Le défaut est la bande, comportement historique.
const MODE_LECTURE_KEY = 'tatami.readerMode';

function loadSavedQueue(): SavedQueue | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedQueue;
    return parsed.items?.length ? parsed : null;
  } catch {
    return null;
  }
}

function saveQueue(items: Manga[]) {
  window.localStorage.setItem(QUEUE_KEY, JSON.stringify({ items, startedAt: Date.now() }));
}

const HEALTH_KEY = 'tatami.sourceHealth';

/** Tâche 3.2 — le flux est une préférence d'affichage *et* un journal court : il
 *  vit dans `localStorage`, pas en base. Même règle que `HEALTH_KEY`.
 *
 *  On ne garde que les entrées non vidées et on plafonne : le flux s'accumule à
 *  chaque passe, et une liste de plusieurs centaines dans `localStorage` est une
 *  base qui déborde. 200 entrées de quelques centaines d'octets chacune restent
 *  sous le quota, et au-delà le tri par date écarte les plus anciennes.
 */
const MAJ_KEY = 'tatami.maj';
const MAJ_MAX = 200;

function loadMaj(): MajItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const brut = JSON.parse(window.localStorage.getItem(MAJ_KEY) || '[]');
    if (!Array.isArray(brut)) return [];
    return brut
      .filter((x) => x && typeof x.source === 'string' && typeof x.titre === 'string')
      .filter((x) => (x.total ?? 0) > 0)
      .slice(0, MAJ_MAX)
      .map((x) => ({
        ...x,
        chapitres: Array.isArray(x.chapitres) ? x.chapitres : [],
        total: typeof x.total === 'number' ? x.total : 0,
        tronque: x.tronque === true,
        at: typeof x.at === 'number' ? x.at : Date.now(),
        vue: x.vue === true,
      }));
  } catch {
    return [];
  }
}

function saveMaj(items: MajItem[]) {
  try {
    window.localStorage.setItem(MAJ_KEY, JSON.stringify(items.slice(0, MAJ_MAX)));
  } catch {
    // Quota dépassé ou `localStorage` indisponible : le flux reste en mémoire,
    // il ne fait pas planter l'application pour une sauvegarde.
  }
}
function loadHealth(): SourceHealth {
  if (typeof window === 'undefined') return {};
  return lireSanteSources(window.localStorage.getItem(HEALTH_KEY));
}

function noteHealth(sources: string[], code: string, message: string) {
  const all = noterEchecsSources(loadHealth(), sources, code, message, Date.now());
  window.localStorage.setItem(HEALTH_KEY, JSON.stringify(all));
}

function clearHealthFor(sources: string[]) {
  const all = effacerEchecsSources(loadHealth(), sources);
  window.localStorage.setItem(HEALTH_KEY, JSON.stringify(all));
}

/** Taille lisible : déléguée à `lib/format-taille` (testée séparément). */

/** Extrait l'URL de vérification d'une erreur `CHALLENGE_REQUIRED`. */
function challengeUrl(raw: string): string | null {
  // Un blocage porte `SOURCE_BLOCKED`, pas « challenge at ». Il n'y a alors rien
  // à résoudre, donc aucune fenêtre à ouvrir. Ce test doit rester devant la
  // recherche d'URL : un jour Cloudflare renverra les deux dans un même message,
  // et promettre une vérification serait un mensonge.
  if (/SOURCE_BLOCKED/i.test(raw)) return null;
  const m = raw.match(/challenge at (\S+)/);
  return m ? m[1] : null;
}

/**
 * `describeError` et `estRejeuRefuse` vivent dans `lib/erreurs-source.ts`.
 *
 * Elles étaient ici, non exportées : aucune porte ne pouvait les vérifier, donc
 * un classement d'erreur faux (un rejeu refusé rendu comme une demande de
 * vérification) était invisible. Extraites pour être testées.
 */

/**
 * Dialogue **modal** : `showModal()`, et non l'attribut `open`.
 *
 * ## Pourquoi l'attribut ne suffisait pas
 *
 * Un `<dialog open>` est non modal : le navigateur ne déclenche `cancel` que
 * sur un dialogue modal, donc le `onCancel` des deux dialogues de
 * confirmation **ne s'exécutait jamais** — `Échap` ne fermait rien. Il n'y a
 * pas non plus de piège de focus, ni d'inertisation du fond : un clic passe
 * derrière la boîte.
 *
 * Le CSS était déjà écrit pour le cas modal — `.confirm::backdrop` existe, et
 * `::backdrop` **ne s'affiche que sur un dialogue modal**. Avec l'attribut
 * `open`, ce voile n'était donc jamais rendu : c'est bien le code qui s'écartait
 * du style, pas l'inverse.
 *
 * `preventDefault()` sur `cancel` est nécessaire : sinon le navigateur ferme le
 * dialogue tout seul, et React garde l'état — la boîte disparaît mais le fond
 * reste inerte et la commande « fermer » n'a plus de gestionnaire.
 */
function DialogueModal({
  labelledBy,
  className,
  onClose,
  children,
}: {
  labelledBy: string;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    // `showModal()` lève `InvalidStateError` si le dialogue est déjà ouvert :
    // deux rendus serrés passeraient par là.
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}

export default function Home() {
  // `lang` et `setLang` sont déjà pris par le FILTRE de langue des
  // catalogues : ceux de l'i18n sont donc aliassés.
  const { t, lang: langue, setLang: setLangue } = useI18n();
  const [apparence, setApparence] = useApparence();
  const [sources, setSources] = useState<Source[]>([]);
  /** Vrai tant que `list_sources` n'a pas répondu. Demande du 2026-10-25 :
   *  « à l'affichage je vois rien puis quelques secondes plus tard les sources
   *  s'affichent » — le catalogue montre des squelettes plutôt qu'un écran
   *  quasi vide (« 0 sources disponibles »), qui se lit comme une panne. */
  const [sourcesChargement, setSourcesChargement] = useState(true);
  const [lang, setLang] = useState('all');
  const [nameFilter, setNameFilter] = useState('');
  const [shownSources, setShownSources] = useState(48);
  // ─── Recherche globale (2026-10-15) ───
  // Un titre cherché sur TOUTES les sources actives, depuis le catalogue.
  // Distincte de `nameFilter` (filtre les **sources** par nom) et de
  // `mangaQuery` (cherche **dans** la source ouverte) : les trois cohabitent,
  // et c'est justement leur confusion qui rendait un webtoon introuvable.
  const [rechQuery, setRechQuery] = useState('');
  // Langue des sources interrogées : 'all' = toutes les actives. Le front
  // résout la liste et Rust la borne (paramètre `sources`).
  const [rechLang, setRechLang] = useState('all');
  // Derniers termes cherchés : un clic les remet dans le champ.
  const [rechRecents, setRechRecents] = useState<string[]>([]);
  const [rechBusy, setRechBusy] = useState(false);
  const [rechResultats, setRechResultats] = useState<Manga[]>([]);
  const [rechResume, setRechResume] = useState<ResumeRecherche | null>(null);
  const [rechAffiches, setRechAffiches] = useState(RECHERCHE_PAGE);
  // Miroir de la passe courante, pour l'écouteur d'événements abonné UNE fois
  // au montage : sans ce ref, l'écouteur capturerait une valeur périmée (même
  // motif que `tCourant` plus bas).
  const rechIdRef = useRef<string | null>(null);
  const [selected, setSelected] = useState<Source | null>(null);
  const [latest, setLatest] = useState<Manga[]>([]);
  // Miroir synchrone de `latest` : la pagination récursive et la revalidation
  // lisent l'état **courant**, pas la closure du rendu qui a lancé la requête
  // (une closure périmée faisait comparer la page 2 à une grille vide).
  const latestRef = useRef<Manga[]>([]);
  const [latestOffset, setLatestOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [openManga, setOpenManga] = useState<Manga | null>(null);
  // Infobulle de survol : la carte survolée et sa boîte au moment de
  // l'ouverture. État `null` = pas de portail monté, export statique propre.
  const [survolCarte, setSurvolCarte] = useState<SurvolCarte | null>(null);
  const minuteurInfobulle = useRef<number | null>(null);
  // Résultats `details` déjà obtenus pour le survol (clé `source|url`), et
  // clés déjà tentées — y compris en échec : un survol ne relance pas une
  // requête réseau qui vient d'échouer à chaque passage de souris.
  const survolDetails = useRef(new Map<string, Manga>());
  const survolTentes = useRef(new Set<string>());
  const survolOuvert = survolCarte !== null;
  // Un défilement (y compris le défilement virtuel du lecteur) ou Échap ferme
  // l'infobulle : sa position est fixe et liée à la carte d'origine, donc la
  // laisser en place après un scroll la détacherait de la carte décrite.
  useEffect(() => {
    if (!survolOuvert) return;
    const fermer = () => setSurvolCarte(null);
    const auClavier = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermer();
    };
    window.addEventListener('scroll', fermer, true);
    window.addEventListener('keydown', auClavier);
    return () => {
      window.removeEventListener('scroll', fermer, true);
      window.removeEventListener('keydown', auClavier);
    };
  }, [survolOuvert]);
  // Cache mémoire des données lentes à recharger : re-ouvrir une fiche ou un
  // chapitre déjà vus ne repasse plus par le réseau. Clé = source|url.
  const cacheChapitres = useRef(new Map<string, Chapter[]>());
  const cacheInfo = useRef(new Map<string, Manga>());
  const cachePages = useRef(new Map<string, Page[]>());
  // Clés de `cachePages` dont la liste vient du **cache disque** (session
  // précédente) et instant de son écriture (`cacheAt`, epoch ms) : ses URL
  // d'images peuvent expirer côté CDN, donc elles sont revalidées au moment de
  // s'en servir — pas au moment où on les reçoit — et seulement si l'entrée
  // dépasse le seuil de fraîcheur (`lib/revalidation.ts`).
  const pagesDuDisque = useRef(new Map<string, number>());
  // Chapitre dont la revalidation `pages` attend qu'une image soit traitée
  // (décodée ou en erreur) : lancée à l'ouverture, `pages refresh: true` prend
  // le verrou de source et bloque les `fetchImage` du même chapitre (mesuré le
  // 2026-12-19 : LELSCANVF 1,63 s → 2,94 s).
  const pagesARevalider = useRef<{ src: string; chapterUrl: string; cle: string } | null>(null);
  // Requêtes `pages` en vol, clé = `source|chapitre` : un pré-chargement et le
  // clic sur le même chapitre partagent la même promesse. Sans cela, le moteur
  // — qui sérialise un chapitre à la fois par source — ferait attendre le clic
  // derrière le pré-chargement, c'est-à-dire l'inverse du but.
  const pagesEnVol = useRef(new Map<string, Promise<Page[]>>());
  // La fiche **montrée** (source|url), vue depuis les rafraîchissements
  // d'arrière-plan : une réponse arrivée après une navigation n'appartient
  // plus à l'écran. Les caches mémoire, eux, sont toujours écrits — leurs clés
  // nomment ce qu'ils contiennent (même règle que `rafraichirChapitres`).
  const ficheOuverte = useRef<string | null>(null);
  // Génération de la **liste de chapitres du webtoon lu** (pas de la fiche).
  // Deux ouvertures successives de webtoons différents lancent deux requêtes ;
  // sans ce compteur, la réponse du premier écraserait la liste du second.
  // Même famille que la file d'analyse de traduction (AGENTS.md §14).
  const chapitresLecteurGen = useRef(0);
  useEffect(() => {
    ficheOuverte.current = openManga ? `${openManga.source}|${openManga.url}` : null;
  }, [openManga]);
  // Génération du catalogue : incrémentée à **chaque** chargement (clic
  // source, pagination, filtres). Un rafraîchissement d'arrière-plan revenu
  // après une nouvelle génération décrit une grille qui n'est plus à l'écran.
  const catalogueGen = useRef(0);
  // Jeton des chargements de `filter_options` : une réponse de la source
  // précédente ne doit pas poser ses genres sur celle qu'on vient d'ouvrir.
  const tagsGen = useRef(0);
  // Source à laquelle appartient la grille `latest` affichée. `selected` seul
  // ne le dit pas : ouvrir une fiche pose `selected` sans recharger la grille
  // (mesuré le 2026-12-19, retour à la source vide).
  const grilleSource = useRef<string | null>(null);
  /** Les pages d'un chapitre, une seule requête à la fois (cf. `pagesEnVol`).
   *  Met les caches mémoire à jour au passage — l'appelant décide de ce qu'il
   *  en fait (ouvrir le lecteur, pré-charger). */
  const pagesDeChapitre = useCallback(async (src: string, chapterUrl: string): Promise<Page[]> => {
    const cle = `${src}|${chapterUrl}`;
    const enVol = pagesEnVol.current.get(cle);
    if (enVol) return enVol;
    const requete = (async () => {
      const r = await invoke<{ pages: Page[]; cacheAt?: number }>('pages', {
        source: src,
        chapterUrl,
      });
      const list = r.pages ?? [];
      if (list.length > 0) {
        cachePages.current.set(cle, list);
        if (r.cacheAt) pagesDuDisque.current.set(cle, r.cacheAt);
        else pagesDuDisque.current.delete(cle);
      }
      return list;
    })();
    pagesEnVol.current.set(cle, requete);
    void requete.catch(() => {}).finally(() => {
      pagesEnVol.current.delete(cle);
    });
    return requete;
  }, []);
  // Tâche 0.17 : fiche détaillée (résumé, état, genres). Les chapters arrivent
  // à part : les deux appels sont indépendants et l'un ne doit pas masquer l'autre.
  const [info, setInfo] = useState<Manga | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  /** Où on s'était arrêté sur le webtoon ouvert, relu depuis l'historique.
   *
   *  `null` = jamais lu, ou lu sans que le chapitre soit connu (reprise depuis
   *  l'accueil, qui ne charge pas la fiche). Les deux cas se ressemblent à
   *  l'écran — « pas de mention de reprise » — et c'est voulu : proposer de
   *  reprendre un chapitre inconnu serait pire que ne rien proposer.
   *
   *  Le champ utile est `chapterUrl` : c'est la seule clé stable pour retrouver
   *  le chapitre dans la liste. `chapterIndex` est un rang **au moment de la
   *  lecture** — une source qui réordonne sa liste le renderait faux, il ne sert
   *  donc qu'à afficher « chapitre n˚ 12 », jamais à adresser le chapitre. */
  const [progression, setProgression] = useState<Progression | null>(null);
  // La reprise est une lecture locale quasi immédiate mais **asynchrone** :
  // `false` tant qu'elle n'est pas arrivée, ce qui empêche le pré-chargement
  // de tirer un premier chapitre avant de savoir qu'on reprend au 87 (cf.
  // l'effet « pré-chargement à l'ouverture d'une fiche »).
  const [reprisePrete, setReprisePrete] = useState(false);
  const [chapterLimit, setChapterLimit] = useState(CHAPTER_PAGE);
  const [chapterQuery, setChapterQuery] = useState('');
  // Nombre de chapitres à cocher d'un clic dans la barre de sélection.
  const [pickCount, setPickCount] = useState(10);
  // Incrémenté pour demander un défilement vers la sélection (voir
  // `pickChapters`) : un `scrollIntoView` direct serait exécuté avant le rendu.
  const [reveal, setReveal] = useState(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  // Chapitres marqués lus pour la fiche OUVERTE (URLs). Rechargé à chaque
  // ouverture : c'est la base qui fait foi, pas un état de session.
  const [lus, setLus] = useState<Set<string>>(new Set());
  // Bibliothèque : filtre de catégorie et tri d'affichage. Purement visuel,
  // donc l'état de session suffit (rien n'est écrit en base).
  const [biblioCat, setBiblioCat] = useState<number | 'all' | 'none'>('all');
  const [biblioTri, setBiblioTri] = useState<'recent' | 'az' | 'za'>('recent');
  // Sous-vue de « Ma collection » : favoris, historique et signets étaient
  // deux écrans voisins qui rendaient la même carte.
  const [sousVueCollection, setSousVueCollection] = useState<
    'favoris' | 'historique' | 'signets'
  >('favoris');
  // Recherche dans la collection : filtre la sous-vue affichée (titre, source,
  // catégorie, chapitre). Purement visuel, donc l'état de session suffit.
  const [collectionQuery, setCollectionQuery] = useState('');
  const [downloading, setDownloading] = useState(false);
  // Mise à jour de l'application (ADR 0020). `majApp` et non `maj` : `maj`
  // désigne déjà les nouveaux chapitres du planificateur (voir `MAJ_KEY`).
  const [majApp, setMajApp] = useState<EtatMaj | null>(null);
  /** Un contrôle a abouti : `disponible: null` veut alors dire « à jour ». */
  const [majLue, setMajLue] = useState(false);
  const [majAuto, setMajAuto] = useState(true);
  const [majDernier, setMajDernier] = useState<number | null>(null);
  const [majOccupe, setMajOccupe] = useState<'verification' | 'installation' | null>(null);
  const [majProgression, setMajProgression] = useState<ProgressionMaj | null>(null);
  const [majErreur, setMajErreur] = useState<CodeErreurMaj | null>(null);
  // File d'attente des telechargements demandes pendant qu'un autre est en cours :
  // un clic sur « telecharger » n'echoue plus en silence (« deja en cours »),
  // il est mis en file et demarre a la fin de l'actuel.
  const downloadingRef = useRef(false);
  const downloadQueueRef = useRef<Chapter[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  // Lot demandé depuis la fiche (« Télécharger la sélection ») : le compteur
  // de chapitres remplace la page dans la barre de progression. `lotActif`
  // évite qu'un téléchargement unitaire lancé plus tard ne fasse avancer un
  // lot déjà terminé.
  const [lotChapitres, setLotChapitres] = useState<LotChapitres | null>(null);
  const lotActif = useRef(false);
  // Bilan du lot en cours (succès, échecs) : un ref, parce que la clôture de
  // la file s'exécute dans une fermeture ancienne et lirait un état périmé.
  const lotBilan = useRef({ done: 0, failed: 0 });
  const [progressParSource, setProgressParSource] = useState<Map<string, Progress>>(() => new Map());
  const [tab, setTab] = useState<string>('home');
  const [guideOuvert, setGuideOuvert] = useState(false);
  const GUIDE_ACTIF_KEY = 'tatami.guide.actif';
  const GUIDE_BOUTON_KEY = 'tatami.guide.bouton';
  const [guideActif, setGuideActif] = useState(true);
  const [guideBouton, setGuideBouton] = useState(true);
  const ouvrirGuideManuel = () => setGuideOuvert(true);
  const naviguerDepuisGuide = (action: GuideAction) => {
    setGuideOuvert(false);
    if (action === 'sources') {
      goTab('settings');
      setSectionActive('sources-perso');
    } else if (action === 'settings') {
      goTab('settings');
      setSectionActive('contenu');
    } else if (action === 'reader') {
      goTab('lectures');
    } else {
      goTab(action);
    }
  };
  // Tâche 3.2 — le flux « mises à jour ». État propre : il est relu au
  // démarrage depuis `localStorage`, donc il survit à un redémarrage. C'est
  // ce que la passe émet ; l'interface ne la déclenche pas.
  //
  // **Pas `loadMaj()` dans l'initialiseur.** Mesuré le 2026-10-06 : l'export
  // statique produit un HTML serveur qui ne peut pas contenir la valeur du
  // `localStorage` de la machine. `loadMaj()` renvoyait donc `[]` côté serveur
  // (son garde `typeof window`) et la vraie liste côté client — donc
  // `<section class="maj">` existait d'un seul côté, et React abandonnait
  // l'hydratation de **tout l'arbre** :
  //
  //   Hydration failed …  + <section className="maj">  /  - <div className="band">
  //
  // Ce n'est pas une alerte cosmétique : abandonner l'hydratation fait
  // reconstruire la page entière sur le client, ce qui est précisément le
  // chargement qu'on cherche à=alléger. La lecture se fait donc dans l'effet
  // de montage, comme les préférences du lecteur (même raison, même endroit).
  const [maj, setMaj] = useState<MajItem[]>([]);
  // Tâche 3.5 — réglages du planificateur. `null` = pas encore chargé, ce qui
  // n'est pas la même chose que « absent » : l'écran affiche alors « chargement »
  // et non des valeurs par défaut inventées.
  const [plan, setPlan] = useState<PlanReglages | null>(null);
  const [planErreur, setPlanErreur] = useState<string | null>(null);
  // Tâche 3.3 — l'état du réglage est lu **une fois** au montage et recopié ici.
  // Le recopier dans un état le ferait diverger de `localStorage` dès qu'une
  // autre fenêtre (ou un walk de mesure) écrit la clé : l'interrupteur
  // afficherait alors « actif » pendant que plus rien n'est envoyé.
  //
  // Même raison que `maj` ci-dessus : `notifActive()` lit le `localStorage`, donc
  // le serveur ne peut pas connaître sa valeur. On part de la **valeur par
  // défaut** (`true`) des deux côtés — sans scintillement, parce que ce
  // interrupteur n'existe que dans l'écran des réglages, que l'utilisateur doit
  // ouvrir : l'effet de montage a donc déjà fait son travail avant le premier
  // rendu de cet écran.
  const [notif, setNotif] = useState(true);
  // Tâche 3.4 — démarrage automatique. `inconnu` au premier rendu : afficher
  // `inactif` avant la lecture du système ferait clignoter l'interrupteur à
  // chaque ouverture de l'écran des réglages.
  const [demarrage, setDemarrage] = useState<EtatDemarrage>('inconnu');
  const [baseEnMemoire, setBaseEnMemoire] = useState(false);
  // Bibliothèque personnelle : favoris, historique, reprise (table SQLite).
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [recent, setRecent] = useState<HistoryItem[]>([]);
  /* Chargement de l'accueil et de la bibliothèque.
   *
   * Ces deux états ont été ajoutés le 2026-10-06 après mesure, contre un
   * commentaire qui affirmait que la lecture locale « dure moins d'une image ».
   * Mesuré sur l'application réelle, chronologie échantillonnée à 120 ms :
   * squelette de 0 à **295 ms**, contenu réel à **436 ms** — et
   * **jamais** de « aucun favori » affiché. En incluant le rechargement
   * complet de la page, l'accueil est prêt en 1,4 s. */
  const [shelfCharge, setShelfCharge] = useState(true);
  const [bibliothequeCharge, setBibliothequeCharge] = useState(true);
  // Mode incognito : les titres classés adultes disparaissent de l'accueil.
  // Préférence d'affichage, donc `localStorage` est le bon endroit (cf. §6).
  const [incognito, setIncognito] = useState(true);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  // Tâche 2.4 — dernier rapport d'import, affiché tel quel. `refuses` porte
  // un motif par fichier : sans lui, l'utilisateur ne sait pas *pourquoi* un
  // chapitre de son dossier manque après l'import.
  const [importRapport, setImportRapport] = useState<ImportRapport | null>(null);
  const [importEnCours, setImportEnCours] = useState(false);
  // Notifications : une pile, pas un message unique. Un toast remplace le
  // précédent, donc deux confirmations rapprochées (« dossier changé » puis
  // « 13 webtoons ») s'effaçaient l'une l'autre — la seconde n'était jamais vue.
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ajouterToast = useCallback((toast: Omit<Toast, 'id'>, duree = TOAST_DUREE_MS) => {
    const id = ++compteurToast;
    setToasts((precedent) => [...precedent, { id, ...toast }]);
    window.setTimeout(() => {
      setToasts((precedent) => precedent.filter((x) => x.id !== id));
    }, duree);
    return id;
  }, []);
  // `setNotice` garde son nom et sa signature : les ~8 appelants existants
  // n'ont aucune raison de savoir qu'un toast est désormais affiché.
  const setNotice = useCallback((texte: string) => {
    const id = ++compteurToast;
    setToasts((precedent) => {
      // Un toast identique déjà affiché n'est pas re-posté : deux appels
      // rapprochés (StrictMode dev, double-clic, plusieurs branches du code)
      // montraient deux bandeaux pour un seul événement.
      if (precedent.some((t) => t.texte === texte)) return precedent;
      return [...precedent, { id, texte }];
    });
    // Le minuteur est posé ici et non dans le composant `Toaster` : un toast
    // déjà retiré ne doit pas pouvoir se retirer lui-même plus tard.
    window.setTimeout(() => {
      setToasts((precedent) => precedent.filter((x) => x.id !== id));
    }, TOAST_DUREE_MS);
  }, []);
  // Premier lancement : informer l'utilisateur que le moteur s'initialise
  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;
      if (window.localStorage.getItem('tatami.firstLaunchDone')) return;
      window.localStorage.setItem('tatami.firstLaunchDone', '1');
      const id = setTimeout(() => {
        setNotice('Premier lancement : initialisation du moteur en cours, le catalogue peut prendre un peu de temps à se charger...');
      }, 0);
      return () => clearTimeout(id);
    } catch {}
  }, [setNotice]);
  const [error, setError] = useState<string | null>(null);
  const fermerToast = useCallback((id: number) => {
    setToasts((precedent) => precedent.filter((x) => x.id !== id));
  }, []);
  const [pageSize, setPageSize] = useState(PAGE);
  const [enabled, setEnabled] = useState<string[] | null>(null);
  // Tâche 1.2 : sources écartées par l'utilisateur (donnée métier, pas une
  // préférence d'affichage : elle vit en base, cf. AGENTS.md §6).
  const [sourcesOff, setSourcesOff] = useState<string[]>([]);
  const [voirDesactives, setVoirDesactives] = useState(false);
  const [epingles, setEpingles] = useState<string[]>([]);
  // Phase S, S2.1 : sources personnalisées (scripts `.js` importés par
  // l'utilisateur). Liste vide au premier rendu — le panneau des réglages la
  // charge à son ouverture (effet sur `tab`).
  const [sourcesPerso, setSourcesPerso] = useState<CustomSource[]>([]);
  const [importPersoEnCours, setImportPersoEnCours] = useState(false);
  // Identifiant de la source en attente de confirmation. `null` = aucune.
  const [aSupprimerPerso, setASupprimerPerso] = useState<string | null>(null);
  // Scripts que le moteur a REFUSÉS, relayés de son stderr par `scripts_refuses`.
  // `sourcesPerso` est la liste de la **base** : un fichier y entre dès
  // l'import, même si le moteur n'a jamais pu l'évaluer. C'est ce qui rendait
  // l'écran menteur avant que cette liste existe.
  const [scriptsRefuses, setScriptsRefuses] = useState<string[]>([]);
  const refusParFichier = useMemo(
    () => refusMoteur(scriptsRefuses),
    [scriptsRefuses],
  );
  // S2.3 — les sources importées **telles que le moteur les voit** (donc
  // filtrables par langue, avec leur nom lisible), à distinguer de
  // `sourcesPerso` qui est la liste de la base, celle des réglages.
  const sourcesImportees = useMemo(() => sources.filter((s) => s.custom), [sources]);
  // La tuile « sources personnalisées » est une entrée du catalogue parmi les
  // autres, pas un encart à part (demande du 2026-10-09). Le clic ouvre donc une
  // vue dédiée, sur le modèle exact de `lang` : tuile → vue.
  //
  // L'état vit ici, **pas** dans le rendu du catalogue : le composant retourne
  // avant d'atteindre le bloc du lecteur selon la vue affichée, donc un
  // `useState` déclaré plus bas serait `undefined` à la lecture.
  const [vueSourcesPerso, setVueSourcesPerso] = useState(false);
  // Tâche 1.7 : signets. Un signet = une page précise d'un chapitre.
  const [signets, setSignets] = useState<Bookmark[]>([]);
  // Tâche 1.5 : catégories de favoris. Une seule par favori (choix humain,
  // parité Kotatsu-Redo) ; `null` = sans catégorie.
  const [categories, setCategories] = useState<Category[]>([]);
  const [nouvelleCategorie, setNouvelleCategorie] = useState('');
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagsTotal, setTagsTotal] = useState(0);
  // Affichage replié : seuls `TAGS_SHOWN` genres visibles ; déplié = tous.
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [mangaQuery, setMangaQuery] = useState('');
  // Tâche 1.3 : tri. Décidé avec l'utilisateur : alphabétique seul, appliqué
  // à tout ce qui est chargé (le moteur ne propose pas de tri, et un tri par
  // « dernière mise à jour » coûterait une requête par source).
  const [tri, setTri] = useState<Tri>('source');
  const [rating, setRating] = useState('SUGGESTIVE');
  const [listTimeout, setListTimeout] = useState(60);
  // ─── Découverte de l'accueil (2026-12-18) ───
  // Sources retenues pour le tirage (`null` = toutes, même convention que la
  // liste blanche du catalogue). Lues au montage — voir l'effet plus bas.
  const [sourcesAccueil, setSourcesAccueil] = useState<string[] | null>(null);
  // Filtre des chips du panneau « Découverte de l'accueil » : 1 388 sources
  // ne se parcourent pas à l'œil.
  const [filtreSourceAccueil, setFiltreSourceAccueil] = useState('');
  // Rubrique des Paramètres affichée. Une section à la fois (demandé le
  // 2026-12-19 : « pas de défilement, section par section ») : les panneaux
  // restent montés (leurs effets d'ouverture dépendent de `tab`), mais un seul
  // est visible.
  const [sectionActive, setSectionActive] = useState('contenu');
  // Cartes tirées au hasard : les premières deviennent « À la une », la suite
  // alimente la grille de découverte bornée.
  const [cartesDecouverte, setCartesDecouverte] = useState<Manga[]>([]);
  const [decouverteCharge, setDecouverteCharge] = useState(false);
  // Passe supplémentaire demandée par « Charger plus » : la grille s'allonge
  // au lieu d'être remplacée (demandé le 2026-12-19).
  const [decouvertePlusEnCours, setDecouvertePlusEnCours] = useState(false);
  // Recherche du sommaire des Paramètres (interface inspirée de la maquette
  // du 2026-12-19 : un champ en tête de la barre latérale).
  const [rechercheReglage, setRechercheReglage] = useState('');
  // Personnalisation du tirage (favoris + lectures). Lue au montage comme les
  // autres préférences, et mirée dans un ref : les passes de découverte ne
  // doivent pas dépendre d'un booléen ou d'un tableau recréé à chaque rendu.
  const [persoAccueil, setPersoAccueil] = useState(true);
  const persoLue = useRef(true);
  const prefereesLues = useRef<string[]>([]);
  const prefereesAccueil = useMemo(
    () => sourcesPreferees(favorites, recent),
    [favorites, recent],
  );
  useEffect(() => {
    persoLue.current = persoAccueil;
  }, [persoAccueil]);
  useEffect(() => {
    prefereesLues.current = prefereesAccueil;
  }, [prefereesAccueil]);
  // Petite carte cliquée dans « À la une » : elle devient la grande carte.
  const [uneIndex, setUneIndex] = useState(0);
  // Génération du tirage : la réponse d'une passe partie avant une nouvelle
  // sélection de sources ne doit pas écraser l'écran (même garde que le
  // catalogue, `catalogueGen`).
  const decouverteGen = useRef(0);
  // Sélection de la dernière passe terminée : distingue « même intention,
  // tirage raté » (on garde les cartes) d'un changement voulu (on remplace).
  const selectionRef = useRef<string | null>(null);
  // Miroir de la liste affichée : une passe terminée décide hors rendu si elle
  // apporte du neuf, et lire l'état dans sa closure donnerait une valeur
  // périmée (même motif que `ficheOuverte`).
  const cartesLues = useRef<Manga[]>([]);
  // Prochain offset par source pour « Charger plus » : sans lui, chaque clic
  // redemandait la première page et ne pouvait jamais rien ajouter.
  const offsetsPlus = useRef(new Map<string, number>());
  // Nombre de chapitres par carte de découverte (demandé le 2026-12-19),
  // partagé avec les cartes du catalogue par le cache `tatami.recent` : une
  // série déjà comptée ailleurs s'affiche tout de suite. Clé absente = compte
  // inconnu, et la pastille n'est pas rendue.
  const [comptesDecouverte, setComptesDecouverte] = useState<Record<string, number>>({});
  const comptesEnVol = useRef(new Set<string>());
  // Cartes de découverte dans la fenêtre de lecture (avec marge), relues au
  // plus une fois par seconde : le comptage des chapitres s'y borne, sinon
  // chaque passe demandait `chapters` pour les 24+ cartes d'un coup (mesuré
  // le 2026-12-19 : 241 appels `chapters`, médiane 4 s). Même motif que
  // `clesVisibles` du catalogue.
  const [fenetreDecouverte, setFenetreDecouverte] = useState<string[]>([]);
  // Les grandes cartes « À la une » sont les premières du tirage ; la suite
  // alimente la grille. Tous ces dérivés sont des **calculs du rendu** — aucun
  // état intermédiaire à recopier (leçon du `setState` dans un effet, §14).
  const cartesUne = useMemo(() => selectionALaUne(cartesDecouverte), [cartesDecouverte]);
  const uneIndexEffectif = cartesUne.length === 0 ? 0 : Math.min(uneIndex, cartesUne.length - 1);
  const uneCourante = cartesUne.length > 0 ? cartesUne[uneIndexEffectif] : null;
  const cartesGrille = useMemo(
    () => cartesDecouverte.slice(ACCUEIL_UNE_MAX),
    [cartesDecouverte],
  );
  const taillesGrille = useMemo(
    () => repartirTaillesCartes(cartesGrille.length),
    [cartesGrille],
  );
  // Détails de la série mise en avant : la grande carte n'a d'abord que son
  // titre, et une carte presque vide ne dit rien. Une requête `details` par
  // série, gardée ici (clé `source|url`) pour ne pas la refaire au va-et-vient.
  const [uneInfos, setUneInfos] = useState<Record<string, Manga>>({});
  const uneCle = uneCourante ? `${uneCourante.source}|${uneCourante.url}` : null;
  const uneDetails = uneCle ? (uneInfos[uneCle] ?? null) : null;
  // Sources que l'application propose vraiment : la liste blanche du
  // catalogue (`enabled`, `null` = toutes) moins celles écartées en base
  // (`sourcesOff`). La découverte tire parmi elles seulement : mesuré le
  // 2026-12-19, elle tirait dans les 1 388 sources dont 975 venaient d'être
  // désactivées, et chaque tirage mort immobilisait un travailleur du moteur
  // jusqu'à 20 s pour ne rien rendre.
  const sourcesActives = useMemo(
    () =>
      sources.filter(
        (s) =>
          !sourcesOff.includes(s.name) && (enabled === null || enabled.includes(s.name)),
      ),
    [sources, sourcesOff, enabled],
  );
  // Signature de la passe en vol : une même intention ne se relance pas.
  const decouverteEnVol = useRef<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryItem | null>(null);
  /** Chapitre lu prêt à être supprimé (confirmation en attente). */
  const [nettoyage, setNettoyage] = useState<{
    item: LibraryItem;
    fichier: string;
    chapitre: string;
  } | null>(null);
  // Vider la liste : la bibliothèque est le disque, donc « vider » supprime
  // tous les dossiers — d'où une confirmation qui annonce le total, jamais un
  // clic qui efface 375 Mo sur une mauvaise cible.
  const [viderConfirme, setViderConfirme] = useState(false);
  // Empêche une seconde confirmation pendant que les dossiers partent : la
  // boucle dure le temps des IPC, et un second clic relancerait la même
  // suppression sur des dossiers déjà absents.
  const [viderEnCours, setViderEnCours] = useState(false);
  // Sélecteur de chapitre d'un webtoon téléchargé : avant, « Lire » ouvrait
  // toujours le premier chapitre, ce qui est inutilisable sur une série de 137.
  const [chapitresVisibles, setChapitresVisibles] = useState<LibraryItem | null>(null);
  const [reader, setReader] = useState<Reader | null>(null);
  /** Préchargement du chapitre **survolé** (ou atteint au clavier).
   *
   *  Mesuré le 2026-11-02 : ouvrir un chapitre jamais lu coûte 11 299 ms de
   *  parsing (`pages`) avant la première image, contre 310 ms quand la réponse
   *  est en cache disque. À l'ouverture d'une fiche, seul le chapitre de
   *  reprise est préchargé : cliquer un autre chapitre payait donc les 11 s.
   *  Le survol est le signal d'intention le moins cher pour les masquer — et
   *  il ne coûte rien si l'utilisateur ne fait que passer sur la liste
   *  (`DELAI_SURVOL_MS`), puisque `pagesDeChapitre` déduplique les requêtes en
   *  vol et garde les réponses en mémoire.
   */
  const minuteurSurvol = useRef<number | null>(null);
  const annulerSurvol = useCallback(() => {
    if (minuteurSurvol.current !== null) {
      window.clearTimeout(minuteurSurvol.current);
      minuteurSurvol.current = null;
    }
  }, []);
  const programmerSurvol = useCallback(
    (c: Chapter) => {
      const src = sourceDeLaFiche(openManga);
      if (!src) return;
      const cle = `${src}|${c.url}`;
      if (!doitPrechargerAuSurvol(cachePages.current.has(cle), Boolean(reader))) return;
      annulerSurvol();
      minuteurSurvol.current = window.setTimeout(() => {
        minuteurSurvol.current = null;
        void (async () => {
          try {
            // Un chapitre déjà téléchargé se lit depuis le fichier : rien à
            // demander au moteur (même garde que le préchargement de fiche).
            const locales = await invoke<LocalPage[]>('local_chapter_pages', {
              source: src,
              mangaTitle: openManga?.title ?? '',
              chapterTitle: chapterLabel(c),
              chapterUrl: c.url,
            }).catch(() => [] as LocalPage[]);
            if (locales.length > 0) return;
            await pagesDeChapitre(src, c.url);
          } catch {
            // silencieux : un survol ne doit jamais produire d'erreur visible
          }
        })();
      }, DELAI_SURVOL_MS);
    },
    [annulerSurvol, openManga, reader, pagesDeChapitre],
  );
  const [readerLoading, setReaderLoading] = useState(false);
  /** Secondes écoulées depuis l'ouverture du chapitre (voir `renderChargement`).
   *  Remis à zéro par `preparerLecture`, donc à chaque chapitre ouvert, et non
   *  dans un effet : `react-hooks/set-state-in-effect` refuse un `setState`
   *  synchrone, et un compteur qui repart de la valeur du chapitre précédent
   *  mentirait pendant une demi-seconde. */
  const [chargementSecondes, setChargementSecondes] = useState(0);
  useEffect(() => {
    if (!readerLoading) return;
    const debut = Date.now();
    const minuteur = window.setInterval(() => {
      setChargementSecondes(Math.round((Date.now() - debut) / 1000));
    }, 500);
    return () => window.clearInterval(minuteur);
  }, [readerLoading]);
  // Pré-chargement du chapitre suivant : quand un chapitre est ouvert, on
  // fetch ses pages en arrière-plan pour que « chapitre suivant » soit
  // instantané. On ne charge que le suivant (pas tout le reste), et on saute
  // si déjà en cache. Confort uniquement : tout échec est silencieux.
  useEffect(() => {
    if (!reader || !chapters.length) return;
    const idx = chapters.findIndex((c) => c.url === reader.chapter.url);
    const suivant = idx >= 0 ? chapters[idx + 1] : null;
    if (!suivant) return;
    const src = reader.source;
    const cle = `${src}|${suivant.url}`;
    if (cachePages.current.has(cle)) return;
    const titre = reader.mangaTitre;
    let annule = false;
    void (async () => {
      try {
        const locales = await invoke<LocalPage[]>('local_chapter_pages', {
          source: src,
          mangaTitle: titre,
          chapterTitle: chapterLabel(suivant),
          chapterUrl: suivant.url,
        }).catch(() => [] as LocalPage[]);
        if (annule) return;
        if (locales.length > 0) {
          pagesDuDisque.current.delete(cle);
          cachePages.current.set(cle, locales.map((p) => ({ index: p.index, url: '', token: p.token, largeur: p.width, hauteur: p.height })));
          return;
        }
        await pagesDeChapitre(src, suivant.url);
      } catch {
        // silencieux
      }
    })();
    return () => { annule = true; };
  }, [reader?.chapter?.url, chapters.length, pagesDeChapitre]);
  // Pré-chargement à l'ouverture d'une fiche (chantier perf 2026-10-19, B) :
  // le premier clic utile — « Reprendre » ou la première carte de chapitre —
  // doit trouver ses pages déjà là. La cible est le chapitre de reprise quand
  // il est connu, le premier sinon (`ciblePrechargement`), et `reprisePrete`
  // impose d'attendre la reprise : sans lui, le pré-chargement tirerait le
  // chapitre 1 au moment où la liste des chapitres arrive — la reprise, elle,
  // est une lecture locale quasi immédiate mais asynchrone — puis la reprise,
  // soit deux requêtes pour un seul clic attendu. `readerLoading` évite de
  // partir pendant qu'un lecteur s'ouvre déjà (ouvrir un signet ou une reprise
  // pose la fiche et le lecteur dans le même souffle : le pré-chargement n'y
  // aurait aucun rôle, et pourrait se mettre derrière la requête du clic).
  // Chapitre téléchargé : rien à faire (le lecteur lit le fichier, sans
  // moteur). Confort uniquement : tout échec est silencieux.
  useEffect(() => {
    if (!reprisePrete || reader || readerLoading || !openManga || !chapters.length) return;
    const cible = ciblePrechargement(chapters, progression?.chapter_url ?? null);
    if (!cible) return;
    const src = openManga.source;
    const titre = openManga.title;
    // Le chapitre visé **d'abord** (c'est celui qu'on ouvrira), puis ses
    // voisins : enchaîner sur le suivant ne doit pas repayer le parsing de sa
    // page — mesuré à 11 299 ms à froid contre 310 ms quand la réponse est en
    // cache disque. Deux voisins, pas plus : ouvrir une fiche ne doit pas
    // devenir une rafale de requêtes.
    const index = chapters.indexOf(cible);
    const aPreparer = [cible, ...chapitresVoisins(chapters, index).filter((c) => c !== cible)];
    let annule = false;
    void (async () => {
      for (const ch of aPreparer) {
        if (annule) return;
        const cle = `${src}|${ch.url}`;
        if (cachePages.current.has(cle)) continue;
        try {
          const locales = await invoke<LocalPage[]>('local_chapter_pages', {
            source: src,
            mangaTitle: titre,
            chapterTitle: chapterLabel(ch),
            chapterUrl: ch.url,
          }).catch(() => [] as LocalPage[]);
          if (annule) return;
          if (locales.length > 0) continue;
          await pagesDeChapitre(src, ch.url);
        } catch {
          // silencieux : le pré-chargement est un confort
        }
      }
    })();
    return () => {
      annule = true;
    };
  }, [reprisePrete, openManga, chapters, reader, readerLoading, progression, pagesDeChapitre]);
  const [challenge, setChallenge] = useState<string | null>(null);
  /** Incrémenté après chaque vérification résolue : force le rechargement des
   *  images du lecteur, dont le 404 est resté en cache. Voir `pageSrc`. */
  const [reprisePages, setReprisePages] = useState(0);
  const [challengeBusy, setChallengeBusy] = useState(false);
  // Compteur de challenges consécutifs, par couple (source, action).
  //
  // Le défaut mesuré le 2026-10-10 (PLAN.md, source TOONFR) : le cycle
  // « vérification → relecture → vérification » ne se terminait jamais —
  // « la fenêtre de résolution se rouvre à chaque essai ». Rien ne comptait
  // les tentatives. Au-delà de MAX_CHALLENGES, `loadSource` ne propose plus
  // de bandeau : cf. `lib/challenge-garde.ts`.
  const [challengeTentatives, setChallengeTentatives] = useState<TentativesChallenge>(
    () => new Map(),
  );
  // Vérification demandée par un TÉLÉCHARGEMENT (et non par une lecture).
  // État distinct de `challenge` : celui-ci est une simple URL rattachée à la
  // source ouverte, alors qu'ici l'évènement Rust porte source + URL + motif,
  // et que l'utilisateur peut être sur la vue Téléchargements sans source
  // sélectionnée. Mesuré : HENTAIORIGINES répond 200 OK avec sa page de
  // vérification d'âge, donc le moteur ne signale aucun challenge.
  const [verif, setVerif] = useState<{ source: string; url: string; reason: string } | null>(
    null,
  );
  // Confort de lecture : largeur de la bande.
  const [zoom, setZoom] = useState(100);
  // Le lecteur est en mode webtoon, c'est le seul qu'on offre. Le mode
  // « pagé », le double écran et l'ajustement hauteur ont été jugés inutiles
  // sur le retour de l'usage : on garde uniquement la bande verticale.
  // Tâche 0.14 : aller directement à un chapitre sans repasser par la fiche.
  const [pageJump, setPageJump] = useState('');
  /** Dossier de téléchargement choisi par l'utilisateur (choix humain du 2026-10-05).
   *
   *  Il est lu et écrit par Rust, pas par `localStorage` : c'est une donnée que
   *  Rust applique à chaque écriture de fichier, et une webview qui l'écrirait
   *  pourrait diverger de l'état réel. `parDefaut` = l'utilisateur n'a rien
   *  choisi, l'app utilise `%APPDATA%\Tatami\downloads`. */
  const [dossierTelechargements, setDossierTelechargements] = useState({
    chemin: '',
    parDefaut: true,
  });
  const stripRef = useRef<HTMLDivElement>(null);
  const stripImages = useRef<(HTMLImageElement | null)[]>([]);
  /**
   * L'observateur **courant**, pour que le `ref` de chaque image puisse
   * s'y inscrire.
   *
   * Observer depuis le seul effet ne suffit pas : en bande virtualisée, les
   * images montées au défilement arrivent **après** lui, donc elles n'étaient
   * jamais observées et le compteur de pages se figeait dès qu'on sortait de la
   * fenêtre initiale. Mesuré le 2026-10-15.
   */
  const observateurBande = useRef<IntersectionObserver | null>(null);
  /** Index des pages que la source ne sert pas, dans le chapitre ouvert.
   *
   *  Ce n'est pas rare, et ce n'est pas notre défaut : mesuré le 2026-10-09 sur
   *  `custom:mangadex-api` (Dragon Ball, chapitres FR), **par le même code et
   *  dans la même seconde** :
   *
   *  | chapitre | pages annoncées | servies |
   *  |---|---|---|
   *  | ch. 1    | 32               | **7/8** sondées, ~200 Ko de JPEG |
   *  | ch. 3    | 15               | **0/8** sondées, toutes en 404 |
   *
   *  MangaDex sert certains chapitres et en perd d'autres. Sans cet état, la
   *  page manquante s'affichait en `<img>` cassée **sans aucun message**, et
   *  l'utilisateur lisait « MangaDex ne sert pas cette page » comme « l'app
   *  est cassée » — ce qu'aucun pixel ne permet de distinguer. */
  const [pagesEnErreur, setPagesEnErreur] = useState<Set<number>>(new Set());
  /** Dimensions réelles des pages, mesurées par le navigateur à leur chargement.
   *
   *  Rust ne connaît les dimensions que des pages **déjà en cache**
   *  (`commands.rs:304`) : un chapitre ouvert pour la première fois n'en a donc
   *  aucune. Mesuré le 2026-10-09 sur TOOMICSFR, c'était la cause de l'étirement
   *  — 6 images sur 6 déformées de 60,9 %, parce que toutes retombaient sur le
   *  repli `1600/900` alors que la vraie page mesurait 720x500.
   *
   *  Le navigateur, lui, a toujours le ratio : `naturalWidth`/`naturalHeight`.
   *  On le remonte donc au fil de l'eau, et la bande se recale toute seule.
   *
   *  Clé = index de page, valeur = dimensions **en pixels d'image** (pas CSS).
   *  `null` = pas encore mesurée. */
  const [dimsPages, setDimsPages] = useState<Record<number, { w: number; h: number }>>({});
  /** Pages dont l'image est **décodée** — sert au placeholder.
   *
   *  Mesuré le 2026-10-09 : à l'ouverture d'un chapitre froid, **8 pages sont
   *  montées et 0 chargées pendant 31 secondes** — la bande est là, la
   *  géométrie est là, et l'utilisateur ne voit **rien**. Sans marque, il ne
   *  sait pas si l'application charge ou si elle est cassée.
   *
   *  Un placeholder par page rend l'attente **lisible** : la structure du
   *  chapitre apparaît tout de suite, et chaque page se remplace quand elle
   *  arrive. Il ne fait pas charger plus vite — il fait voir.
   */
  const [pagesDecodees, setPagesDecodees] = useState<Set<number>>(() => new Set());

  /** Fenêtre de **téléchargement**, distincte de la fenêtre de montage.
   *
   *  Mesuré le 2026-10-09 : à l'ouverture d'un chapitre froid, le navigateur
   *  part **26 requêtes d'images en 8 ms**. Elles ne se Treat pas en parallèle :
   *  le moteur sérialise les requêtes d'une même source (`ParserPool.kt` — un
   *  `Mutex` par source, les parsers ne sont pas réentrants). Résultat mesuré :
   *  une réponse **toutes les ~250 ms**, la première paints tard, et l'utilisateur
   *  attend devant une bande vide.
   *
   *  Donc on n'admet que `FENETRE_TELECHARGEMENT` pages à la fois : les
   *  premières arrivent en ~1,5 s au lieu de faire la queue derrière 25 autres.
   *  Chaque décodage **libère un crédit**, et la page suivante entre.
   *
   *  Le montage, lui, reste large : c'est lui qui rend la bande stable et qui
   *  évite l'à-coup de mesure. Monter n'est pas télécharger.
   */
  const [admis, setAdmis] = useState<number[]>([]);
  /** Note les dimensions d'une page et **ne bouge que si elles changent**.
   *
   *  Sans cette garde, chaque `onLoad` ferait un `setState` donc un rendu, et le
   *  rendu recharge l'image qui redéclenche `onLoad` : une boucle de rendus dont
   *  rien ne prouve qu'elle s'arrêterait. La comparaison rend l'opération
   *  idempotente, donc elle se stabilise au bout d'un rendu par page. */
  /** Lance la revalidation `pages` mise en attente dès qu'une image du chapitre
   *  a été traitée (décodée via `noterDims`, ou en erreur). `rafraichirPages`
   *  n'utilise que des refs et des setters stables : la première capture reste
   *  valable pour toute la session. */
  const lancerPagesEnAttente = useCallback(() => {
    const attente = pagesARevalider.current;
    if (!attente) return;
    pagesARevalider.current = null;
    void rafraichirPages(attente.src, attente.chapterUrl, attente.cle);
  }, []);
  const noterDims = useCallback((i: number, w: number, h: number) => {
    if (w <= 1 || h <= 1) return;
    lancerPagesEnAttente();
    setDimsPages((prec) => {
      const avant = prec[i];
      if (avant && avant.w === w && avant.h === h) return prec;
      return { ...prec, [i]: { w, h } };
    });
  }, [lancerPagesEnAttente]);
  /** Même déclencheur pour une page qui échoue : le lecteur doit afficher son
   *  repli sans attendre une revalidation qui ne bloquera plus les images. */
  const noterPagesEnErreur = useCallback<Dispatch<SetStateAction<Set<number>>>>(
    (action) => {
      setPagesEnErreur(action);
      lancerPagesEnAttente();
    },
    [lancerPagesEnAttente],
  );
  /** Page sur laquelle la bande doit se placer à la prochaine ouverture.
   *
   *  Déclarée ici, et non près de l'effet qui la consomme : `openReaderAt` la
   *  remplit, et cette fonction est **définie plus haut** dans le composant. Un
   *  `useRef` déclaré après son usage resterait `undefined` au moment de la
   *  lecture — sans erreur, sans avertissement, et la reprise affichait la
   *  première page (mesuré le 2026-10-05). */
  const aPositionner = useRef<number | null>(null);
  // Virtualisation de la bande webtoon (tâche 1.9) : hauteur réelle de chaque
  // page, position de la bande, et largeur du conteneur (la hauteur affichée
  // est proportionnelle à cette largeur).
  const dernierScroll = useRef(0);
  const enAttente = useRef(false);
  const [scrollY, setScrollY] = useState(0);
  const [largeurBande, setLargeurBande] = useState(0);
  // Rail d'aperçus des pages (demandé le 2026-10-23). Un panneau **à côté** de
  // la bande, pas par-dessus : il vit dans `.reader-corps`, qui réserve sa
  // largeur, et la largeur de page se recalcule toute seule (ResizeObserver
  // déjà posé sur `.webtoon`).
  const railRef = useRef<HTMLElement | null>(null);
  const [railOuvert, setRailOuvert] = useState(true);
  // Défilement automatique de la bande : joue tant que l'utilisateur ne
  // touche pas, et la vitesse retenue est une préférence d'affichage.
  const [autoActif, setAutoActif] = useState(false);
  const [vitesseAuto, setVitesseAuto] = useState<number>(VITESSE_DEFAUT);
  // Mode de lecture (bande ou pagé, sens, double page, ajustement).
  const [modeLecture, setModeLecture] = useState<ModeLecture>(MODE_LECTURE_DEFAUT);
  // Panneau flottant des options de lecture : le dock reste court.
  const [optionsLecteur, setOptionsLecteur] = useState(false);
  // Dock d'outils du lecteur : il s'efface pendant le défilement (on lit, on
  // ne clique pas) et revient au clic dans la zone de lecture (demandé le
  // 2026-12-19). Un booléen suffit : le dock est monté/démonté, donc rien
  // d'invisible ne reste focusable.
  const [dockLecteur, setDockLecteur] = useState(true);
  // Défilement du rail : il pilote la **fenêtre de tuiles montées** (le rail
  // est virtualisé comme la bande — Killer Peter porte 303 pages, et les
  // monter toutes ferait 303 boutons redessinés à chaque changement de page).
  const [railTop, setRailTop] = useState(0);
  // Hauteur **visible** du rail : la fenêtre doit couvrir ce qui est à l'écran,
  // pas une valeur supposée. 0 avant la première mesure (ResizeObserver).
  const [railHauteur, setRailHauteur] = useState(0);
  const dernierRailScroll = useRef(0);
  const railEnAttente = useRef(false);
  const [health, setHealth] = useState<SourceHealth>({});
  // Sélection multiple de webtoons + file de téléchargement
  const [selectMode, setSelectMode] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<QueueItem[]>([]);
  // Tâche 0.16 : nombre de chapitres par carte du catalogue (la pastille de la
  // couverture). Auparavant, une seconde ligne sous le titre portait le dernier
  // chapitre — retirée le 2026-10-17, à la demande : elle répétait ce compte.
  const [cardTotal, setCardTotal] = useState<Record<string, number>>({});
  const [recentBusy, setRecentBusy] = useState(0);
  const [showRecent, setShowRecent] = useState(true);
  const recentInFlight = useRef<Set<string>>(new Set());
  /** Réveil de la marche : incrémenté quand la **fenêtre de lecture** change.
   *
   *  La marche ne demande plus que les cartes visibles (voir
   *  `lib/cartes-recentes.ts`), donc une carte qui entre dans la vue après coup
   *  resterait sans ligne sans ce signal. `signatureFenetre` garde l'ensemble vu
   *  la dernière fois, pour ne pas relancer au moindre évènement de défilement. */
  const [recentTick, setRecentTick] = useState(0);
  const signatureFenetre = useRef<string | null>(null);
  const [queueRunning, setQueueRunning] = useState(false);
  const cancelQueue = useRef(false);
  // Cibles demandées PENDANT une file en cours. L'ancien code refusait une
  // seconde demande (`runQueue` retournait immédiatement) : l'utilisateur
  // devait attendre la fin du webtoon en cours pour en sélectionner un autre.
  // La boucle de remplissage absorbe ces cibles tour par tour — même file,
  // même plafond de 2 téléchargements parallèles.
  const fileSupplementaire = useRef<Manga[]>([]);

  /** Recharge la liste des sources du moteur.
   *
   *  Mémorisée **sans dépendance** : l'action d'import s'en sert, et une
   *  identité recréée à chaque rendu la relancerait en boucle (leçon AGENTS.md
   *  §14 sur les dépendances d'effet recréées).
   */
  const chargerSources = useCallback((): Promise<void> => {
    setSourcesChargement(true);
    return invoke<{ sources: Source[] }>('list_sources')
      .then((r) => {
        const recues = r.sources ?? [];
        // Réconciliation de la liste blanche — voir `lib/liste-blanche.ts` pour
        // le défaut mesuré. On lit le STOCKAGE, pas l'état : `chargerSources()`
        // peut être appelée avant que l'effet de montage ait posé `enabled`,
        // et l'état serait alors la valeur par défaut `null`, qui fait croire
        // qu'aucune liste n'existe.
        const prefs = loadPrefs();
        const r2 = reconcilierListeBlanche({
          nomsConnus: recues.map((s) => s.name),
          enabled: prefs.enabled,
          seen: lireListeSources(window.localStorage.getItem(SEEN_KEY)),
        });
        if (r2.modifie) {
          if (r2.enabled) {
            window.localStorage.setItem(SOURCES_KEY, JSON.stringify(r2.enabled));
            setEnabled(r2.enabled);
          }
          window.localStorage.setItem(SEEN_KEY, JSON.stringify(r2.seen));
          if (r2.nouveaux.length) {
            console.info(
              `liste blanche : ${r2.nouveaux.length} source(s) activée(s) sans y avoir été vue(s)`,
            );
          }
        }
        setSources(recues);
      })
      .catch((e) => setError(String(e)))
      .finally(() => setSourcesChargement(false));
  }, []);

  /*
   * Miroir de `t` pour les écouteurs d'évènements.
   *
   * `useI18n()` rend `t` sous forme de fonction **recréée à chaque rendu**. Un
   * écouteur abonné une seule fois (`[]`) garde donc la closure du rendu de
   * montage : tout texte qu'il produit reste dans la langue de ce moment-là.
   * Mesuré le 2026-10-08 sur les notifications « N nouveaux chapitres ».
   *
   * On ne peut pas mettre `langue` dans le tableau de dépendances de l'effet
   * qui l'abonne : cet effet recharge aussi les téléchargements et les sources,
   * donc le rejouer à chaque changement de langue réabonnerait trois écouteurs
   * et relancerait deux requêtes. D'où le miroir, mis à jour par un effet
   * séparé qui ne dépend que du **primitif** `langue`.
   */
  // Miroir de l'état pour les écouteurs abonnés **une seule fois** (tableau
  // `[]`) : leur closure ne voit que le rendu de montage. `challenge://resolu`
  // a besoin de la source sélectionnée **au moment de l'événement** — pour
  // rejouer la lecture du bon catalogue, pas celle d'il y a une heure. Même
  // motif que `tCourant`, appliqué à des valeurs qui changent à chaque
  // action. Cet effet n'a pas de tableau : il doit courir après **chaque**
  // rendu pour rester frais, et il n'appelle aucun `setState`.
  const miroirChallenge = useRef<{
    selected: Source | null;
    verif: { source: string; url: string; reason: string } | null;
    charger: ((s: Source, offset?: number) => Promise<void>) | null;
  }>({ selected: null, verif: null, charger: null });
  useEffect(() => {
    miroirChallenge.current = {
      selected,
      verif,
      charger: (s, offset = 0) => loadSource(s, offset),
    };
  });

  const tCourant = useRef(t);
  useEffect(() => {
    tCourant.current = t;
    // `t` est volontairement absent : il est recréé à chaque rendu, donc le
    // l'ajouter relancerait ce miroir à chaque rendu — l'inverse de l'effet
    // recherché. La dépendance utile est le primitif `langue`, qui change
    // exactement quand la traduction change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langue]);

  /*
   * Préférences et santé des sources lues APRÈS l'hydratation : en export
   * statique le HTML est produit au build, il ne peut pas contenir ce qui est
   * stocké sur la machine de l'utilisateur. Les poser dans un initialiseur
   * paresseux créerait un écart serveur/client. `set-state-in-effect` est donc
   * désactivé pour ce seul effet, et uniquement lui.
   */
/* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const prefs = loadPrefs();
    setPageSize(prefs.pageSize);
    setEnabled(prefs.enabled);
    setRating(prefs.rating);
    setListTimeout(prefs.listTimeout);
    setHealth(loadHealth());
    setEpingles(lireEpingles(window.localStorage.getItem(EPINGLES_KEY)));
    // Mise à jour de l'application : la préférence et la date du dernier
    // contrôle sont des préférences d'affichage, donc dans `localStorage`.
    // Lues ici et non dans un initialiseur de `useState`, pour la même raison
    // que ci-dessus : le HTML est produit au build.
    setMajAuto(window.localStorage.getItem(MAJ_AUTO_KEY) !== '0');
    setMajDernier(horodatage(window.localStorage.getItem(MAJ_DERNIER_KEY)));
    // Instantané : donne la version installée tout de suite, et récupère une
    // version trouvée plus tôt dans la session (le cœur garde le disponible
    // tant que l'application tourne). Ne touche pas au réseau.
    void invoke<EtatMaj>('etat_maj')
      .then((etat) => setMajApp(etat))
      .catch(() => {
        /* l'écran affiche « … » ; la vérification manuelle dira pourquoi */
      });
    // Dossier de téléchargement : lu au démarrage, car Rust l'a déjà appliqué
    // avant même que la fenêtre s'affiche.
    void invoke<{ chemin: string; parDefaut: boolean }>('get_downloads_dir')
      .then(setDossierTelechargements)
      .catch(() => {
        /* l'affichage retombe sur le dossier par défaut */
      });
    // Vérification base en mémoire : si le dossier de données est verrouillé,
    // Rust a basculé sur une base en mémoire — rien ne persistera.
    void invoke<boolean>('est_base_en_memoire')
      .then(setBaseEnMemoire)
      .catch(() => {
        /* silencieux : si la commande échoue, on assume base persistante */
      });
    const modeIncognito = window.localStorage.getItem(INCOGNITO_KEY);
    if (modeIncognito != null) setIncognito(modeIncognito === '1');
    // Lecture des préférences après l'hydratation : en export statique le HTML
    // est produit au build, il ne peut donc pas contenir la valeur stockée sur
    // la machine de l'utilisateur. Les poser dans un initialiseur paresseux
    // créerait un écart serveur/client ; l'effet est ici le bon moment.
    if (typeof window !== 'undefined') {
      setZoom(Number(window.localStorage.getItem(READER_ZOOM_KEY)) || 100);
      // Le rail d'aperçus se souvient d'être masqué : même raison que le zoom,
      // sa valeur vit dans le navigateur et le HTML statique ne peut pas la
      // contenir (l'initialiseur paresseux créerait un écart d'hydratation).
      setRailOuvert(window.localStorage.getItem(RAIL_KEY) !== '0');
      setVitesseAuto(lireVitesse(window.localStorage.getItem(AUTO_VITESSE_KEY)));
      setModeLecture(lireModeLecture(window.localStorage.getItem(MODE_LECTURE_KEY)));
      // Même raison pour ces deux-là : leur valeur vit dans le navigateur, donc
      // le HTML statique du serveur ne peut pas la contenir.
      setMaj(loadMaj());
      setNotif(notifActive());
    }
    chargerSources();
    refreshDownloads();
    const unlisten = listen<Progress>('download://progress', (event) => {
      // Deux téléchargements actifs = deux sources distinctes (cf. verrou
      // Rust), donc la source est une clé sans collision.
      setProgressParSource((prev) => {
        const next = new Map(prev);
        next.set(event.payload.source, event.payload);
        return next;
      });
    });
    // Une source peut répondre 200 OK avec sa page de vérification d'âge : le
    // moteur ne signale alors aucun challenge (il ne voit que 403/503). C'est
    // Rust qui constate l'absence d'image ou l'URL vide et demande l'ouverture
    // de la fenêtre ; l'utilisateur y confirme lui-même.
    //
    // `tCourant.current`, et non `t` : cet écouteur est abonné **une seule fois**
    // (tableau de dépendances vide), donc `t` serait capturé au rendu de montage
    // et toute la closure resterait dans la langue de ce moment-là. Mesuré le
    // 2026-10-09 (audit) : après un basculement FR→EN, « La fenêtre de
    // vérification a été ouverte » restait en français. Même défaut que celui des
    // notifications, corrigé ligne ~1386 avec le même miroir — d'où le
    // `// eslint-disable` de l'effet : `t` est recréé à chaque rendu, donc
    // l'ajouter relancerait l'abonnement et relancerait deux requêtes.
    const unlistenVerif = listen<{ source: string; url: string; reason: string }>(
      'download://challenge',
      (event) => {
        const { source, url, reason } = event.payload;
        setVerif({ source, url, reason });
        invoke('open_challenge', { source, url, hoteImage: null })
          .then(() => setNotice(tCourant.current('telechargements.verification.ouverte', { source })))
          .catch((e) => {
            const detail = String(e);
            setError(
              detail.includes('CHALLENGE_DOMAIN_UNAVAILABLE')
                ? tCourant.current('challenge.domaine.indisponible')
                : tCourant.current('telechargements.verification.erreur', { detail }),
            );
          });
      },
    );
    // Fenêtre de vérification fermée par la croix rouge. Rien, côté app, ne
    // suivait cette fermeture : l'état restait « vérification en cours » —
    // boutons désactivés alors que la fenêtre n'existe plus, donc plus
    // aucun moyen de la rouvrir depuis ce bandeau. On remet l'indicateur à
    // zéro. Le bandeau, lui, reste : la source est toujours bloquée, et
    // « Résoudre la vérification » ouvre une fenêtre neuve.
    const unlistenFermee = listen<{ source: string }>('challenge://fermee', () => {
      setChallengeBusy(false);
    });
    // **Une image du lecteur demande une vérification.** Ajouté le 2026-10-13.
    //
    // Le cœur rencontre `CHALLENGE_REQUIRED` sur `fetchImage` et émet ce
    // signal ; jusque-là il se contentait de renvoyer 404, donc le lecteur
    // montrait des images cassées **sans jamais proposer de fenêtre** — et le
    // seul bandeau visible restait celui du catalogue, d'où l'impression que
    // « les cookies sont envoyés » alors que rien n'avait été débloqué.
    //
    // `host` vient du cœur, qui l'a déduit de l'URL qu'il avait lui-même
    // demandée. L'interface ne choisit aucun hôte : elle ne fait que le
    // transmettre à `open_challenge`, qui refuse tout hôte non public et
    // toute URL qui ne soit pas exactement sur cet hôte.
    const unlistenPage = listen<{ source: string; url: string; host: string; reason: string }>(
      'challenge://page',
      (event) => {
        const { source, url, host, reason } = event.payload;
        setChallenge(url);
        setChallengeBusy(true);
        // Pas de notification ici : à ce stade les cookies ne sont pas encore
        // partis. L'annonce honnête est celle de `challenge://resolu`, qui
        // connaît le nombre réellement transmis.
        invoke('open_challenge', { source, url, hoteImage: host }).catch((e) => {
          const detail = String(e);
          setError(
            detail.includes('CHALLENGE_DOMAIN_UNAVAILABLE')
              ? tCourant.current('challenge.domaine.indisponible')
              : tCourant.current('erreur.verification', { source }),
          );
          setChallengeBusy(false);
        });
      },
    );
    // Résolution détectée automatiquement. La surveillance Rust pousse les
    // cookies dès que `cf_clearance` apparaît dans la fenêtre, sans attendre
    // le clic « C'est fait, réessayer » — mesuré sur TOONFR (2026-10-10) :
    // sans ce clic, `setCookies` n'était appelé 0 fois sur 2 challenges
    // (PLAN.md:1356-1359). On rejoue la même action que le bouton manuel.
    // Le bouton reste le secours ; Rust garantit un seul déclenchement par
    // fenêtre (drapeau `SURVEILLANCES`), donc pas de double relecture ici.
    const unlistenResolu = listen<{ source: string; cookies: number }>(
      'challenge://resolu',
      (event) => {
        const { source, cookies } = event.payload;
        setChallengeBusy(false);
        // **Toujours**, avant toute branche : les images du lecteur ne sont
        // rechargées par rien d'autre. Mesuré le 2026-10-13 — après
        // résolution, l'interface ne rechargeait que le catalogue (et le
        // téléchargement, le cas échéant) : le lecteur restait sur ses
        // 404, d'où « le cookie est envoyé mais les webtoons ne
        // s'affichent pas du tout ».
        setReprisePages((n) => n + 1);
        const miroir = miroirChallenge.current;
        if (miroir.selected && miroir.selected.name === source) {
          setChallenge(null);
          setError(null);
          setNotice(
            tCourant.current('libelle.verification.cookies', {
              n: cookies,
              source: nomSource(miroir.selected),
            }),
          );
          void miroir.charger?.(miroir.selected, 0);
          return;
        }
        // Fenêtre ouverte par un téléchargement : le même signal vaut notice,
        // et le panneau « vérification » disparaît comme après un clic.
        if (miroir.verif?.source === source) {
          setVerif(null);
          setNotice(
            tCourant.current('telechargements.verification.cookies', { n: cookies, source }),
          );
        }
      },
    );
    // Tâche 3.2 — le flux « mises à jour ». Le planificateur émet
    // `maj://nouveaux-chapitres` avec un bilan de passe, et **rien** quand il
    // n'y a rien de neuf : on ne se réabonne donc pas pour rien.
    //
    // Une passe remplace le flux précédent plutôt que de s'y ajouter : le même
    // favori peut être signalé à chaque passe tant que ses chapitres sont dans
    // la fenêtre « non lus » de la source, et empiler créerait des doublons.
    // On fusionne donc par `(source, manga_url)`, en gardant la date la plus
    // récente et en cumulant les totaux — deux '_total_' distincts pour le même
    // favori sont des chapitres différents, pas les mêmes comptés deux fois.
    const unlistenMaj = listen<MajPasse>('maj://nouveaux-chapitres', (event) => {
      const passe = event.payload;
      if (!passe || !Array.isArray(passe.nouveaux)) return;
      const maintenant = Date.now();

      // Tâche 3.3 — une notification **par passe**, pas par chapitre. Une passe
      // peut en trouver 12 dans 5 séries ; douze alertes d'un coup sont pires
      // qu'aucune. Le rejet est sans conséquence ici : le flux « mises à »
      // n'en dépend pas, et notifier est un bonus.
      // `tCourant`, pas `t` : cet effet est abonné **une fois** (tableau `[]`,
      // pour ne pas réabonner à chaque `refreshDownloads`), donc sa closure
      // garde la fonction de traduction du rendu de montage. Mesuré le
      // 2026-10-08 : après un basculement FR → EN, toutes les notifications
      // « 3 nouveaux chapitres » restaient en français. La porte
      // `hooks:check` ne le voit pas, car elle cherche `t` **dans** le tableau
      // de dépendances — qui est vide.
      void notifie(texteNotification(tCourant.current, passe.nouveaux));
      const reels = passe.nouveaux.filter((n) => (n.total ?? 0) > 0);
      if (reels.length > 0) {
        const total = reels.reduce((n, e) => n + (e.total ?? 0), 0);
        const series = new Set(reels.map((e) => `${e.source}\u001f${e.manga_url}`)).size;
        const id = ++compteurToast;
        setToasts((precedent) => [...precedent, {
          id,
          texte: tCourant.current('toast.nouveaux.titre'),
          kind: 'new',
          titre: tCourant.current('toast.nouveaux.titre'),
          description: tCourant.current('toast.nouveaux.description', { n: total, s: series }),
          actionLabel: tCourant.current('toast.action.nouveautes'),
          onAction: () => goTab('home'),
        }]);
        window.setTimeout(() => {
          setToasts((precedent) => precedent.filter((x) => x.id !== id));
        }, 7000);
      }

      setMaj((precedent) => {
        const cumul = new Map<string, MajItem>();
        for (const item of precedent) {
          cumul.set(item.source + '\u001f' + item.manga_url, item);
        }
        for (const n of passe.nouveaux) {
          if (!n || typeof n.source !== 'string' || (n.total ?? 0) <= 0) continue;
          const cle = n.source + '\u001f' + n.manga_url;
          const deja = cumul.get(cle);
          cumul.set(cle, {
            ...n,
            source: n.source,
            manga_url: n.manga_url,
            titre: n.titre || deja?.titre || n.source,
            chapitres: Array.isArray(n.chapitres) ? n.chapitres : [],
            total: (deja?.total ?? 0) + (n.total ?? 0),
            tronque: n.tronque === true || deja?.tronque === true,
            at: maintenant,
            vue: false,
          });
        }
        const suivant = [...cumul.values()].sort((a, b) => b.at - a.at).slice(0, MAJ_MAX);
        saveMaj(suivant);
        return suivant;
      });
    });
    // Résultats de la recherche globale, **par source qui répond** : la grille
    // se remplit dès la première réponse, sans attendre la fin de la passe
    // (jusqu'à 1370 requêtes). `rechIdRef`, pas un état : cet effet est abonné
    // une seule fois (tableau `[]`), donc un `rechId` capturé serait celui du
    // montage — chaque recherche suivante serait ignorée.
    const unlistenRecherche = listen<RechercheLot>('recherche://resultat', (event) => {
      const lot = event.payload;
      if (!lot || lot.id !== rechIdRef.current || !Array.isArray(lot.list)) return;
      if (lot.list.length === 0) return;
      setRechResultats((prec) => [...prec, ...lot.list]);
    });
    // Mise à jour de l'application : progression du téléchargement de
    // l'installeur. Nom distinct de `maj://nouveaux-chapitres`, où `maj`
    // désigne les chapitres (ADR 0020).
    const unlistenProgressionMaj = listen<ProgressionMaj>(EVT_MAJ_PROGRESSION, (event) => {
      setMajProgression(event.payload);
    });
    // Vérification automatique (décision D2) : 5 s après le montage, au plus
    // une par 24 h. Le délai laisse passer le démarrage — moteur et
    // bibliothèque — une requête partie en même temps retarderait le premier
    // écran utile. La décision elle-même est dans `lib/maj.ts`, testée.
    let minuterieMaj: number | null = null;
    if (
      doitVerifierAuto({
        actif: window.localStorage.getItem(MAJ_AUTO_KEY) !== '0',
        dernier: horodatage(window.localStorage.getItem(MAJ_DERNIER_KEY)),
        maintenant: Date.now(),
      })
    ) {
      minuterieMaj = window.setTimeout(() => {
        // Relu au moment de partir : la case a pu être décochée dans les 5 s,
        // et un refus explicite doit gagner sur une minuterie déjà posée.
        if (window.localStorage.getItem(MAJ_AUTO_KEY) === '0') return;
        void invoke<EtatMaj>('verifier_maj')
          .then((etat) => {
            setMajApp(etat);
            setMajLue(true);
            setMajDernier(etat.derniereVerificationMs ?? Date.now());
            window.localStorage.setItem(MAJ_DERNIER_KEY, String(Date.now()));
            if (etat.disponible) {
              // Discret : un toast, pas de modale qui interrompt la lecture.
              const id = ++compteurToast;
              setToasts((precedent) => [...precedent, {
                id,
                texte: tCourant.current('maj.toast', { version: etat.disponible!.version }),
                kind: 'update',
                titre: tCourant.current('maj.disponible.titre'),
                description: tCourant.current('maj.toast', { version: etat.disponible!.version }),
                actionLabel: tCourant.current('toast.action.voir.mise.a.jour'),
                onAction: () => {
                  setSectionActive('maj');
                  goTab('settings');
                },
              }]);
              window.setTimeout(() => {
                setToasts((precedent) => precedent.filter((x) => x.id !== id));
              }, 9000);
            }
          })
          .catch(() => {
            // Silencieux : une vérification automatique qui échoue ne doit pas
            // déranger. Le bouton « Rechercher » affiche l'erreur, lui.
          });
      }, 5000);
    }
    return () => {
      if (minuterieMaj !== null) window.clearTimeout(minuterieMaj);
      unlisten.then((off) => off()).catch(() => {});
      unlistenVerif.then((off) => off()).catch(() => {});
      unlistenFermee.then((off) => off()).catch(() => {});
      unlistenPage.then((off) => off()).catch(() => {});
      unlistenResolu.then((off) => off()).catch(() => {});
      unlistenMaj.then((off) => off()).catch(() => {});
      unlistenRecherche.then((off) => off()).catch(() => {});
      unlistenProgressionMaj.then((off) => off()).catch(() => {});
    };
    // Montage uniquement : rejouer cet effet à chaque changement de
    // `refreshDownloads` réabonnerait l'écouteur d'événements.
    }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  /** Tâche 3.5 — lit les réglages du planificateur.
   *
   *  Volontairement **sans** rejeu automatique dans l'effet de montage : les
   *  régler ne concerne que l'écran Réglages, et une requête inutile au
   *  démarrage pour un écran rarement ouvert n'est pas un détail (le moteur est
   *  séquentiel, il sert d'abord l'utilisateur).
   */
  /** Tâche 3.4 — écrit le démarrage automatique, puis **relit**.
   *
   *  `reglerDemarrage` renvoie déjà l'état obtenu ; on ne devine donc jamais le
   *  résultat localement. Si le système refuse, l'interrupteur revient à sa
   *  position réelle — coché pour rien serait le pire résultat.
   */
  const basculerDemarrage = useCallback(async (actif: boolean) => {
    setDemarrage('inconnu');
    setDemarrage(await reglerDemarrage(actif));
  }, []);

  /** Recherche une mise à jour, à la demande de l'utilisateur.
   *
   *  Contraste voulu avec la vérification automatique : ici l'échec est
   *  **affiché**. Un utilisateur qui clique a demandé une réponse, pas un
   *  silence. */
  async function lancerVerificationMaj() {
    setMajOccupe('verification');
    setMajErreur(null);
    setMajProgression(null);
    try {
      const etat = await invoke<EtatMaj>('verifier_maj');
      setMajApp(etat);
      setMajLue(true);
      setMajDernier(etat.derniereVerificationMs ?? Date.now());
      window.localStorage.setItem(MAJ_DERNIER_KEY, String(Date.now()));
    } catch (e) {
      setMajErreur(codeErreurMaj(e));
    } finally {
      setMajOccupe(null);
    }
  }

  /** Télécharge **et** installe en une action (décision D4), après confirmation.
   *
   *  Sous Windows, le cœur ferme l'application au moment d'installer : la
   *  promesse ne se résout donc pas, et le `finally` ne sert qu'au cas d'échec.
   *  C'est pour cela qu'aucun délai de sécurité ne remet l'état à zéro — il
   *  ferait réapparaître un bouton actif pendant que l'installeur travaille. */
  async function lancerInstallationMaj(version: string) {
    if (!window.confirm(t('maj.confirmer', { version }))) return;
    setMajOccupe('installation');
    setMajErreur(null);
    setMajProgression(null);
    try {
      const etat = await invoke<EtatMaj>('installer_maj');
      setMajApp(etat);
    } catch (e) {
      setMajErreur(codeErreurMaj(e));
    } finally {
      setMajOccupe(null);
      setMajProgression(null);
    }
  }

  /** Tâche 5.5 — ce que l'écran affiche **après** l'action.
   *
   *  Un seul champ `null` = « rien à afficher ». Les deux autres sont
   *  volontairement distincts : un succès et une erreur qui afficheraient le même
   *  gris seraient indiscernables, et c'est le cas typique quand on n'affiche que
   *  « terminé ».
   */
  const [journalOccupe, setJournalOccupe] = useState<'export' | 'purge' | null>(null);
  const [journalMessage, setJournalMessage] = useState<string | null>(null);
  const [journalErreur, setJournalErreur] = useState<string | null>(null);

  /** Tâche 5.5 — exporte, puis affiche le chemin **que le cœur a réellement écrit**.
   *
   *  Le chemin vient du retour de la commande, pas d'une concaténation locale :
   *  afficher un chemin fabriqué serait afficher un chemin possiblement faux.
   */
  const lancerExport = useCallback(async () => {
    setJournalOccupe('export');
    setJournalMessage(null);
    setJournalErreur(null);
    try {
      const chemin = await exporterRapport(langue);
      setJournalMessage(t('journal.fait', { chemin }));
    } catch (e) {
      setJournalErreur(t('journal.echec', { raison: String(e).slice(0, 160) }));
    } finally {
      setJournalOccupe(null);
    }
    // `langue` est une dépendance **réelle** : sans elle, changer de langue
    // laisserait le rapport exported dans la langue précédente. L'avertissement
    // `exhaustive-deps` signalait un vrai oubli, pas du bruit.
  }, [t, langue]);

  /** Tâche 5.5 — supprime, puis affiche **combien** de fichiers sont partis.
   *
   *  `0` n'est pas une erreur : c'est l'état déjà propre. Les deux cas ont donc
   *  leur propre message, sinon « rien » et « impossible » se ressembleraient.
   */
  const lancerPurge = useCallback(async () => {
    setJournalOccupe('purge');
    setJournalMessage(null);
    setJournalErreur(null);
    try {
      const n = await purgerJournal();
      setJournalMessage(n > 0 ? t('journal.purge.ok', { n }) : t('journal.purge.rien'));
    } catch (e) {
      setJournalErreur(t('journal.echec', { raison: String(e).slice(0, 160) }));
    } finally {
      setJournalOccupe(null);
    }
  }, [t]);

  /** Tâche 3.4 — pousse les libellés du menu de zone vers Rust.
   *
   *  Le menu est créé par le **cœur** (pour qu'il existe même si la webview
   *  échoue), donc ses textes ne peuvent pas être traduits là-bas : ils viennent
   *  d'ici. Envoyés au démarrage et à chaque changement de langue.
   *
   *  L'échec est **ignoré** : un menu resté en français vaut mieux qu'une
   *  exception au montage qui empêcherait le reste de l'écran de s'afficher.
   *
   *  La commande **renvoie les textes relus depuis le menu** : un simple `Ok`
   *  ne prouverait que la réception. Le retour va dans la console, ce qui donne
   *  un moyen de vérifier sans ajouter `core:menu:allow-get-text` aux
   *  capabilities — que la règle « strict minimum » interdit d'ajouter pour les
   *  besoins d'une mesure.
   *
   *  Dépendance : **`langue`, pas `t`.** Mesuré le 2026-10-05 : `t` est une
   *  fonction recréée à chaque rendu, donc `[t]` déclenchait l'effet **à chaque
   *  rendu** — 18 appels de `set_libelles` au seul démarrage, chacun suivi d'un
   *  `lireDemarrage()`. Le libellé ne dépend que de la langue, donc c'est la
   *  seule dépendance qui compte.
   */
  useEffect(() => {
    invoke<[string, string]>('set_libelles', {
      ouvrir: t('zone.ouvrir'),
      quitter: t('zone.quitter'),
    })
      .then((lus) => console.info('menu de zone', { ouvrir: lus[0], quitter: lus[1] }))
      .catch(() => {});
    // Le démarrage automatique est relu à chaque changement de langue : il peut
    // avoir été modifié ailleurs (gestionnaire de tâches, Paramètres Windows), et
    // un état figé afficherait le contraire de la réalité.
    void lireDemarrage().then(setDemarrage);
    // La directive doit être sur la ligne **immédiatement** précédente : elle ne
    // couvre que celle d'après, donc un commentaire de plusieurs lignes entre les
    // deux la rend « inutilisée » tout en laissant l'avertissement réapparaître
    // trois lignes plus bas. La raison est dans le commentaire de l'effet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langue]);

  const chargerPlan = useCallback(() => {
    invoke<PlanReglages>('reglages_planificateur')
      .then((r) => {
        setPlan(r);
        setPlanErreur(null);
      })
      .catch((e) => setPlanErreur(t('plan.erreur', { detail: String(e) })));
    // `t` change avec la langue : sans lui, un message d'erreur resterait dans
    // la langue de l'ouverture de l'écran.
  }, [t]);

  /** Écrit un **sous-ensemble** des réglages, puis remplace l'état par ce que
   *  Rust renvoie.
   *
   *  On ne devine pas la nouvelle valeur localement : le cœur applique les
   *  bornes, donc une valeur affichée avant sa relecture serait parfois fausse.
   */
  const majPlan = useCallback(
    (patch: PlanPatch) => {
      // Un champ numérique vidé donne `Number('') === NaN`, et `NaN` sérialisé
      // par IPC devient `null` — donc « plateau nul », pas « inchangé ». Un
      // simple effacement de la frappe ferait donc passer le planificateur à
      // 1 favori vérifié par passe. On ignore la saisie tant qu'elle n'est pas
      // un entier fini, et l'affichage reste la valeur relue.
      const propre: PlanPatch = { ...patch };
      if (typeof patch.maxParPasse === 'number') {
        delete propre.maxParPasse;
        if (Number.isFinite(patch.maxParPasse) && patch.maxParPasse >= 1) {
          propre.maxParPasse = Math.round(patch.maxParPasse);
        }
      }
      if (typeof patch.maxSourcesParPasse === 'number') {
        delete propre.maxSourcesParPasse;
        if (Number.isFinite(patch.maxSourcesParPasse) && patch.maxSourcesParPasse >= 1) {
          propre.maxSourcesParPasse = Math.round(patch.maxSourcesParPasse);
        }
      }
      if (Object.keys(propre).length === 0) return;

      setPlanErreur(null);
      invoke<PlanReglages>('set_reglages_planificateur', propre)
        .then((r) => setPlan(r))
        .catch((e) => {
          setPlanErreur(t('plan.erreur', { detail: String(e) }));
          // On relit : l'écran doit revenir à l'état réel plutôt que garder une
          // valeur que la base n'a jamais portée.
          chargerPlan();
        });
    },
    [t, chargerPlan],
  );

  // Première lecture de la bibliothèque de téléchargements : c'est elle qui
  // affiche le squelette. Les rafraîchissements suivants (un par chapitre dans
  // une file) ne doivent PAS le réafficher : la grille clignoterait à chaque
  // chapitre au lieu de se mettre à jour.
  const bibliothequeDejaChargee = useRef(false);
  const refreshDownloads = useCallback(() => {
    if (!bibliothequeDejaChargee.current) setBibliothequeCharge(true);
    invoke<LibraryItem[]>('list_library', { root: '' })
      .then((items) => setLibrary(items ?? []))
      .catch(() => setLibrary([]))
      .finally(() => {
        bibliothequeDejaChargee.current = true;
        setBibliothequeCharge(false);
      });
  }, []);

  /** Tâche 2.4 — importe un dossier de `.cbz` déjà téléchargés.
   *
   *  Le dialogue ne fait que choisir un chemin : c'est Rust qui décide de ce
   *  qui est copié, de ce qui est refusé et où ça atterrit. Le dialogue natif
   *  n'est pas testable par CDP (leçon AGENTS.md §14), donc **seule** la
   *  commande est vérifiée de bout en bout.
   *
   *  Le rapport est affiché tel quel, refus compris : afficher « 12 chapitres
   *  importés » sans dire que 3 fichiers ont été écartés serait un compte
   *  flatteur, et l'utilisateur croirait avoir tout son dossier.
   */
  async function importerDossier() {
    setImportEnCours(true);
    setImportRapport(null);
    try {
      const choisi = await open({
        directory: true,
        multiple: false,
        title: t('import.dossier.choisir'),
      });
      if (typeof choisi !== 'string') return; // annulé
      const rapport = await invoke<ImportRapport>('import_webtoon', { dir: choisi });
      setImportRapport(rapport);
      await refreshDownloads();
    } catch (e) {
      setError(t('import.erreur', { raison: String(e) }));
    } finally {
      setImportEnCours(false);
    }
  }

  /** S2.1 — charge les scripts importés. Mémorisée **sans dépendance** : l'effet
   *  qui suit s'en sert, et une identité recréée à chaque rendu le relancerait
   *  en boucle (leçon AGENTS.md §14 sur les dépendances d'effet recréées).
   */
  const chargerSourcesPerso = useCallback(() => {
    invoke<CustomSource[]>('lister_sources_custom')
      .then((cs) => setSourcesPerso(cs ?? []))
      .catch(() => setSourcesPerso([]));
    invoke<string[]>('scripts_refuses')
      .then((r) => setScriptsRefuses(r ?? []))
      .catch(() => setScriptsRefuses([]));
  }, []);

  // Le panneau n'existe que dans la vue Réglages : on charge à son ouverture.
  // On dépend du **primitif** `tab`, jamais de `t` (même raison).
  useEffect(() => {
    if (tab !== 'settings') return;
    void chargerSourcesPerso();
  }, [tab, chargerSourcesPerso]);

  /** S2.1 — importe un script `.js` choisi par le dialogue natif.
   *
   *  Le dialogue est ouvert par **Rust** : la commande ne reçoit aucun chemin,
   *  donc la page ne peut pas désigner un fichier arbitraire du disque. Elle
   *  valide la taille (256 Ko), assainit le nom et décide de la destination,
   *  même contrat que l'import de dossiers `.cbz` ci-dessus. `null` = annulé.
   */
  async function importerSourcePerso() {
    setImportPersoEnCours(true);
    try {
      const cs = await invoke<CustomSource | null>('importer_source');
      if (!cs) return; // annulé dans le sélecteur natif
      setNotice(t('sources.perso.ok', { nom: cs.name }));
      chargerSourcesPerso();
      // Le moteur ne voit pas le fichier dès la fin de la copie : le
      // `ScriptedSourceLoader` le repère au WatchService puis l'exécute.
      // Mesuré le 2026-07 : la tuile apparaît **~580 ms** après la copie (la
      // première tentative est refusée car le fichier est encore en cours
      // d'écriture, l'événement MODIFY suivant réussit ~1 s après). Un seul
      // rafraîchissement immédiat peut donc la rater : on réessaie à 1,5 s
      // puis 4 s.
      chargerSources();
      window.setTimeout(chargerSources, 1500);
      window.setTimeout(chargerSources, 4000);
    } catch (e) {
      setError(t('sources.perso.erreur', { raison: String(e) }));
    } finally {
      setImportPersoEnCours(false);
      setASupprimerPerso(null);
    }
  }

  /** S2.1 — supprime une source après confirmation.
   *
   *  Pas de mise à jour optimiste, contrairement aux catégories : la commande
   *  efface le `.js` du disque. Retirer la ligne avant l'appel afficherait un
   *  état qui n'existe pas.
   */
  async function supprimerSourcePerso(cs: CustomSource) {
    try {
      await supprimerPuisRafraichirCatalogue(
        () => invoke('supprimer_source_custom', { id: cs.id }),
        chargerSources,
      );
      setNotice(t('sources.perso.suppr.ok', { nom: cs.name }));
    } catch (e) {
      setError(t('sources.perso.suppr.erreur', { raison: String(e) }));
    } finally {
      setASupprimerPerso(null);
      chargerSourcesPerso();
    }
  }

  /** Recharge favoris et historique. `hideAdult` explicite parce que l'appel
   *  déclenché par l'interrupteur arrive AVANT que l'état change : sans
   *  paramètre, la closure renverrait l'ancienne valeur et l'historique
   *  resterait filtré (mesuré : la liste restait vide après désactivation).
   */
  const refreshShelf = useCallback(
    async (hideAdult?: boolean) => {
      const hide = hideAdult ?? incognito;
      // Le commentaire disait « pas d'indicateur de chargement : la lecture est
      // un SQLite local, elle dure moins d'une image ». **L'hypothèse était
      // fausse** : mesuré le 2026-10-06, le squelette tient 295 ms puis les
      // favoris sont là à 436 ms. Sans cet état, l'écran affiche « aucun
      // favori » pendant tout ce temps — un message qui **contredit** celui
      // qui arrive juste après, et que l'utilisateur lit comme une perte.
      setShelfCharge(true);
      try {
        const [fav, hist, cats] = await Promise.all([
          invoke<Favorite[]>('list_favorites', { hideAdult: hide }),
          invoke<HistoryItem[]>('list_recent', { limit: RECENT_LIMIT, hideAdult: hide }),
          invoke<Category[]>('list_categories'),
        ]);
        setFavorites(fav ?? []);
        setRecent(hist ?? []);
        setCategories(cats ?? []);
      } catch (e) {
        // Ne rien afficher ici : l'accueil affiche déjà l'erreur si l'action
        // l'a déclenchée. On trace pour pouvoir diagnostiquer.
        console.error('lecture de la bibliothèque impossible', e);
        setFavorites([]);
        setRecent([]);
      } finally {
        setShelfCharge(false);
      }
    },
    [incognito],
  );

  /** `hideAdult` explicite pour la même raison que `refreshShelf` : le clic sur
   *  l'interrupteur arrive AVANT que l'état `incognito` change. Le lecteur, lui,
   *  doit voir ses propres signets : il passe `mangaUrl`, donc l'incognito ne
   *  s'y applique pas.
   */
  const refreshSignets = useCallback(
    async (mangaUrl?: string, hideAdult?: boolean) => {
      const hide = hideAdult ?? incognito;
      try {
        const r = await invoke<Bookmark[]>('list_bookmarks', {
          limit: 200,
          mangaUrl: mangaUrl ?? null,
          hideAdult: mangaUrl ? false : hide,
        });
        setSignets(r ?? []);
      } catch (e) {
        console.error('lecture des signets impossible', e);
        setSignets([]);
      }
    },
    [incognito],
  );

  const goTab = useCallback(
    (id: string) => {
      if (id === 'downloads') refreshDownloads();
      if (id === 'home') {
        void refreshShelf();
        void refreshSignets();
      }
      // Mes Lectures montre les mêmes données que l'accueil : mêmes frais à
      // l'ouverture, sinon l'écran lit l'état du dernier passage.
      if (id === 'lectures') {
        void refreshShelf();
        void refreshSignets();
      }
      // Tâche 3.5 : les réglages du planificateur sont relus **à l'ouverture**
      // de l'onglet, pas au montage. L'application passe l'essentiel de son
      // temps ailleurs, et le moteur est séquentiel : une requête au démarrage
      // pour un écran rarement ouvert vole un tour aux listes de l'utilisateur.
      // Le refus est ignoré : il n'y a rien à afficher si l'écran est fermé.
      if (id === 'settings') chargerPlan();
      // Changer d'onglet quitte la vue en cours (source, fiche) : sinon
      // l'ancien écran, rendu avant l'accueil, resterait affiché par-dessus.
      setOpenManga(null);
      ficheOuverte.current = null;
      if (id !== 'catalog') setSelected(null);
      // L'infobulle de survol appartient à la vue quittée : la laisser ouverte
      // la ferait flotter au-dessus de l'écran suivant.
      if (minuteurInfobulle.current !== null) {
        window.clearTimeout(minuteurInfobulle.current);
        minuteurInfobulle.current = null;
      }
      setSurvolCarte(null);
      setTab(id);
    },
    [refreshDownloads, refreshShelf, refreshSignets, chargerPlan],
  );

  function isFavorite(m: Manga): boolean {
    return favorites.some((f) => f.source === m.source && f.manga_url === m.url);
  }

  /** Le favori correspondant à un manga, pour lire sa catégorie. */
  function favoriDe(m: Manga): Favorite | undefined {
    return favorites.find((f) => f.source === m.source && f.manga_url === m.url);
  }

  // Charge la bibliothèque au démarrage. Indispensable : `tab` vaut « home »
  // dès le premier rendu SANS passer par `goTab`, donc rien ne déclencherait
  // le rechargement sinon (mesuré : l'accueil affichait « 0 favori » après un
  // redémarrage alors que la base contenait bien la ligne).
  // `refreshShelf` ne touche l'état qu'APRÈS son `await` : aucun setState
  // synchrone ici. La règle n'analyse pas la suspension et le signale à tort.
  /* eslint-disable react-hooks/exhaustive-deps -- effet de montage intentionnel,
     les rappels sont lus depuis les instances stables du premier rendu. */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshShelf();
    void refreshSignets();
    setGuideActif(window.localStorage.getItem(GUIDE_ACTIF_KEY) !== '0');
    setGuideBouton(window.localStorage.getItem(GUIDE_BOUTON_KEY) !== '0');
    if (
      window.localStorage.getItem(GUIDE_ACTIF_KEY) !== '0'
      && window.localStorage.getItem('tatami.guide.vu.global') !== '1'
    ) {
      window.localStorage.setItem('tatami.guide.vu.global', '1');
      setGuideOuvert(true);
    }
    invoke<string[]>('list_disabled_sources')
      .then((r) => setSourcesOff(r ?? []))
      .catch(() => setSourcesOff([]));
    invoke<HistoryItem[]>('list_recent', { limit: 1, hideAdult: incognito })
      .then((historique) => {
        const dernier = (historique ?? [])[0];
        if (!dernier?.chapter_url) return;
        const manga = mangaDepuisHistorique(dernier);
        ajouterToast({
          texte: dernier.title,
          kind: 'resume',
          titre: dernier.title,
          description: dernier.chapter_title
            ? `${dernier.chapter_title} · page ${(dernier.page_index ?? 0) + 1}`
            : `page ${(dernier.page_index ?? 0) + 1}`,
          coverToken: dernier.cover_token,
          actionLabel: t('toast.action.reprendre'),
          onAction: () => {
            setOpenManga(manga);
            void invoke<{ chapters: Chapter[] }>('chapters', {
              source: dernier.source,
              mangaUrl: dernier.manga_url,
              mangaTitle: dernier.title,
            }).then((r) => {
              const chapitre = (r.chapters ?? []).find((c) => c.url === dernier.chapter_url)
                ?? (r.chapters ?? [])[dernier.chapter_index];
              if (chapitre) {
                void openReaderAt(chapitre, dernier.page_index, dernier.source, dernier.title);
              } else {
                setError(t('erreur.reprise.introuvable'));
              }
            }).catch((e) => {
              console.error('reprise impossible', e);
              setError(t('erreur.reprise.introuvable'));
            });
          },
        }, 9000);
      })
      .catch(() => {});
    }, []);
  /* eslint-enable react-hooks/exhaustive-deps */

  // La sélection de sources de l'accueil se lit **dans un effet de montage**,
  // jamais en initialisateur de `useState` : l'export statique ne connaît pas
  // le `localStorage` de la machine, donc une valeur initiale lue là produisait
  // un diff d'hydratation qui faisait abandonner toute la page (leçon du
  // 2026-10-06, même défaut que `useState<MajItem[]>(loadMaj())`).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      setSourcesAccueil(lireSourcesAccueil(window.localStorage.getItem(ACCUEIL_SOURCES_KEY)));
      // Absence de clé = personnalisation active (le défaut utile).
      setPersoAccueil(window.localStorage.getItem(ACCUEIL_PERSO_KEY) !== '0');
    } catch {
      setSourcesAccueil(null);
    }
    // Termes récents : même lecture tolérante (un JSON cassé ne doit pas
    // empêcher l'écran de s'ouvrir).
    try {
      const bruts = window.localStorage.getItem(RECH_RECENTS_KEY);
      const lus: unknown = bruts ? JSON.parse(bruts) : [];
      if (Array.isArray(lus)) {
        setRechRecents(lus.filter((x): x is string => typeof x === 'string').slice(0, RECH_RECENTS_MAX));
      }
    } catch {}
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  /** Un tirage : demande le catalogue de `noms` sources et assemble la liste
   *  bornée (module `lib/accueil-decouverte.ts`). Les échecs sont ignorés —
   *  une source morte ou derrière un challenge ne doit pas priver l'accueil
   *  des autres. C'est du trafic de fond : chaque requête passe par la porte
   *  de politesse partagée (`attendreTourAutomatique`), comme la marche des
   *  derniers chapitres. */
  const demanderCartes = useCallback(async (
    noms: readonly string[],
    avancer = false,
    surArrivee?: (liste: Manga[]) => void,
  ): Promise<Manga[]> => {
    const listes = await Promise.allSettled(
      noms.map(async (nom) => {
        await attendreTourAutomatique(nom);
        // « Charger plus » avance dans chaque source au lieu de redemander sa
        // première page : mesuré le 2026-12-19 sur l'app réelle, une sélection
        // d'une seule source renvoyait toujours les mêmes séries, donc le clic
        // ne pouvait rien ajouter. L'offset ne recule jamais et ne bouge que
        // quand la source a répondu quelque chose.
        const offset = avancer ? offsetsPlus.current.get(nom) ?? 0 : 0;
        const r = await invoke<{ list: Manga[]; cacheAt?: number }>('latest', {
          source: nom,
          offset,
          // Chaque source peut fournir de quoi remplir la grille entière :
          // la borne porte sur l'assemblage, pas sur la collecte.
          limit: ACCUEIL_CARTES_MAX,
          query: '',
          tags: [],
          contentRating: rating === 'ALL' ? '' : rating,
          // Plafonné : c'est du trafic de fond, et le réglage peut aller à
          // 60 s. Mesuré le 2026-12-19 sur l'app réelle : 2 réponses pour
          // 11 requêtes, donc une passe pouvait rester bloquée une minute et
          // le clic « Charger plus » semblait sans effet.
          timeoutSecs: Math.min(listTimeout, DELAI_DECOUVERTE_S),
        });
        const recues = r.list ?? [];
        if (avancer) {
          // Une source épuisée (0 reçue) garde son offset : le faire croître
          // indéfiniment ne rendrait rien de plus.
          if (recues.length > 0) offsetsPlus.current.set(nom, offset + recues.length);
        }
        // Rendu progressif : chaque source qui répond met ses cartes à
        // l'écran sans attendre la plus lente (une source morte peut prendre
        // jusqu'au plafond de 8 s).
        if (recues.length > 0) surArrivee?.(recues);
        return recues;
      }),
    );
    return assemblerDecouverte(
      listes
        .filter((r): r is PromiseFulfilledResult<Manga[]> => r.status === 'fulfilled')
        .map((r) => r.value),
      (m) => `${m.source}|${m.url}`,
    );
  }, [rating, listTimeout]);

  /** Une passe de découverte : remplace la grille de l'accueil. */
  const chargerDecouverte = useCallback(async () => {
    // Une même intention ne se relance pas pendant qu'elle tourne : mesuré le
    // 2026-12-19, `sources` étant posé en deux fois, deux passes identiques
    // partaient et doublaient les requêtes. Une intention différente
    // (sélection, filtre, délai) passe, et l'ancienne est jetée par la
    // génération.
    const clePasse = `${JSON.stringify(sourcesAccueil)}|${rating}|${listTimeout}`;
    if (decouverteEnVol.current === clePasse) return;
    decouverteEnVol.current = clePasse;
    try {
      const generation = ++decouverteGen.current;
      setDecouverteCharge(true);
      // Une passe est « la même intention » que la précédente tant que la
      // sélection configurée n'a pas changé : c'est cette comparaison qui
      // autorise à garder les cartes d'une passe ratée (deux tirages au hasard
      // diffèrent forcément, la sélection non). Un changement de sélection,
      // lui, remet l'écran à zéro exprès.
      const cleSelection = JSON.stringify(sourcesAccueil);
      const selectionChangee = selectionRef.current !== cleSelection;
      selectionRef.current = cleSelection;
      let assemblees: Manga[] = [];
      // Deux tirages au plus : le premier peut tomber sur des sources mortes
      // (mesuré le 2026-12-19 : 9 échecs sur 12 requêtes), et un accueil vide
      // n'a aucune valeur. Le second tirage n'a lieu que si le premier n'a rien
      // rendu, donc le cas nominal reste une seule passe de 6 requêtes.
      for (let essai = 0; essai < 2 && assemblees.length === 0; essai++) {
        const sourcesCiblees = sourcesDeLAcueil(
          sourcesAccueil,
          sourcesActives,
          ACCUEIL_SOURCES_MAX,
          Math.random,
          persoLue.current ? prefereesLues.current : [],
        );
        if (sourcesCiblees.length === 0) break;
        // Rendu progressif (revue du 2026-12-19) : chaque source qui répond
        // pose ses cartes sans attendre la plus lente (plafond 8 s, une source
        // morte pouvait retenir la grille entière). Quand la sélection change
        // ou que la grille est vide, l'écran suit l'accumulation ; sinon
        // l'ancienne grille reste intacte jusqu'à l'assemblage final.
        assemblees = await demanderCartes(sourcesCiblees, false, (recues) => {
          if (generation !== decouverteGen.current) return;
          assemblees = ajouterSansDoublons(
            assemblees,
            recues,
            (m) => `${m.source}|${m.url}`,
            ACCUEIL_CARTES_MAX,
          );
          if (selectionChangee || cartesLues.current.length === 0) {
            setCartesDecouverte(assemblees);
          }
        });
        // Une nouvelle passe (sélection modifiée, filtre de contenu changé) a
        // démarré pendant celle-ci : sa réponse ne décrit plus l'écran.
        if (generation !== decouverteGen.current) return;
      }
      if (generation !== decouverteGen.current) return;
      // **Une passe ratée n'efface pas une bonne passe.** Mesuré le 2026-12-19
      // sur l'application réelle : la seconde passe (déclenchée à l'arrivée des
      // 1 388 sources) retirait 6 sources au hasard, dont assez de mortes pour
      // rendre une liste vide — et l'accueil, rempli juste avant, redevenait
      // vide : « l'accueil n'a pas changé ». Une liste vide ne remplace donc
      // jamais une liste non vide pour la même sélection ; un changement de
      // sélection, lui, remet l'écran à zéro exprès.
      setCartesDecouverte((precedentes) =>
        selectionChangee || assemblees.length > 0 ? assemblees : precedentes,
      );
      setDecouverteCharge(false);
    } finally {
      if (decouverteEnVol.current === clePasse) decouverteEnVol.current = null;
    }
  }, [sourcesAccueil, sourcesActives, rating, listTimeout, demanderCartes]);

  /** « Charger plus » : une passe de plus, **ajoutée** à la grille (sans
   *  doublons), pour la même sélection. La génération n'avance pas : une
   *  recharge complète partie entre-temps jette cette passe.
   *
   *  Chaque clic coûte une passe de 6 requêtes au maximum ; le second tirage
   *  n'a lieu que si le premier n'a rien rendu, comme pour la passe initiale. */
  const chargerPlusDecouverte = useCallback(async () => {
    const generation = decouverteGen.current;
    setDecouvertePlusEnCours(true);
    try {
      // Jusqu'à deux passes : la première peut ne rendre que des séries déjà
      // affichées (les sources déjà tirées renvoient la même première page),
      // et c'était le défaut mesuré le 2026-12-19 : il fallait cliquer deux
      // fois. La seconde passe avance dans les sources (offsetsPlus) et n'a
      // lieu que si la première n'a rien apporté de neuf.
      for (let essai = 0; essai < 2; essai++) {
        const sourcesCiblees = sourcesDeLAcueil(
          sourcesAccueil,
          sourcesActives,
          ACCUEIL_SOURCES_MAX,
          Math.random,
          persoLue.current ? prefereesLues.current : [],
        );
        if (sourcesCiblees.length === 0) {
          setNotice(t('accueil.decouverte.plus.rien'));
          return;
        }
        const nouvelles = await demanderCartes(sourcesCiblees, true);
        if (generation !== decouverteGen.current) return;
        // Ce qui est déjà affiché ne se rajoute pas : la réponse d'une source
        // déjà tirée est identique (même URL).
        const vues = new Set(cartesLues.current.map((m) => `${m.source}|${m.url}`));
        const ajout = nouvelles.filter(
          (m, i) => !vues.has(`${m.source}|${m.url}`) &&
            nouvelles.findIndex((x) => `${x.source}|${x.url}` === `${m.source}|${m.url}`) === i,
        );
        if (ajout.length > 0) {
          setCartesDecouverte((precedentes) => [...precedentes, ...ajout]);
          return;
        }
      }
      setNotice(t('accueil.decouverte.plus.rien'));
    } finally {
      // Toujours remis : un retour anticipé (nouvelle génération) laisserait
      // sinon le bouton bloqué sur « chargement » jusqu'au redémarrage.
      setDecouvertePlusEnCours(false);
    }
    // `t` n'est volontairement pas en dépendance : `useI18n` le recrée à
    // chaque rendu (leçon AGENTS.md §14), et l'effet de découverte dépend de
    // cette fonction : une dépendance instable relancerait tout le tirage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourcesAccueil, sourcesActives, demanderCartes]);

  useEffect(() => {
    void chargerDecouverte();
  }, [chargerDecouverte]);

  useEffect(() => {
    cartesLues.current = cartesDecouverte;
  }, [cartesDecouverte]);

  // Détails de la série mise en avant. Dépend de la clé (une chaîne) et du
  // dictionnaire déjà obtenu, jamais de `t` ni d'un objet recréé à chaque rendu.
  // Un échec laisse la carte au titre seul, sans message : ce n'est qu'un
  // complément d'information.
  useEffect(() => {
    if (!uneCle || uneInfos[uneCle]) return;
    const m = cartesLues.current.find((x) => `${x.source}|${x.url}` === uneCle);
    if (!m) return;
    let annule = false;
    void invoke<{ manga: Manga }>('details', {
      source: m.source,
      mangaUrl: m.url,
      mangaTitle: m.title,
    })
      .then((r) => {
        if (annule || !r.manga) return;
        setUneInfos((prec) => ({ ...prec, [uneCle]: r.manga }));
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [uneCle, uneInfos]);

  // Fenêtre visible de la découverte, relue chaque seconde pendant que des
  // cartes existent. Pas de `setState` synchrone : la première lecture arrive
  // au premier tic, et le comptage des cartes au-dessus du pli n'attend que ça.
  useEffect(() => {
    if (cartesDecouverte.length === 0) return;
    const lire = () => {
      const cles: string[] = [];
      document.querySelectorAll<HTMLElement>('.dec-grid .manga[data-manga-key]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom > -window.innerHeight && r.top < window.innerHeight * 2) {
          const k = el.getAttribute('data-manga-key');
          if (k) cles.push(k);
        }
      });
      setFenetreDecouverte((prec) => (prec.join('|') === cles.join('|') ? prec : cles));
    };
    const minuteur = window.setInterval(lire, 1000);
    return () => window.clearInterval(minuteur);
  }, [cartesDecouverte.length]);

  // Compte les chapitres des cartes **dans la fenêtre**, deux à la fois, en
  // passant par la porte de politesse partagée. Chaque carte est une source :
  // le compte d'un webtoon coûte une requête `chapters`, comme la marche des
  // cartes du catalogue, et le résultat vit dans le même cache
  // (`tatami.recent`). Un échec ne mémorise rien : la carte reste sans
  // pastille et pourra être retentée quand la liste changera.
  useEffect(() => {
    if (cartesDecouverte.length === 0) return;
    let annule = false;
    const cache = loadRecentCache();
    const maintenant = Date.now();
    // La grande carte et les miniatures ne sont pas dans `.dec-grid` : elles
    // sont en tête de page, donc toujours autorisées.
    const autorisees = new Set([
      ...fenetreDecouverte,
      ...cartesUne.map((m) => `${m.source}|${m.url}`),
    ]);
    const file = cartesDecouverte.filter((m) => autorisees.has(`${m.source}|${m.url}`));
    const run = async () => {
      let i = 0;
      const worker = async () => {
        while (!annule && i < file.length) {
          const m = file[i++];
          const cle = `${m.source}|${m.url}`;
          // Réservation au coup par coup : un second passage de l'effet qui
          // démarre pendant que la requête est en vol ne la double pas.
          if (comptesEnVol.current.has(cle)) continue;
          comptesEnVol.current.add(cle);
          try {
            const entree = cache[cle];
            if (entree && maintenant - (entree.at ?? 0) <= RECENT_TTL) {
              setComptesDecouverte((prec) =>
                prec[cle] === entree.total ? prec : { ...prec, [cle]: entree.total },
              );
              continue;
            }
            await attendreTourAutomatique(m.source);
            const r = await invoke<{ chapters: Chapter[] }>('chapters', {
              source: m.source,
              mangaUrl: m.url,
              mangaTitle: m.title,
            });
            const total = (r.chapters ?? []).length;
            cache[cle] = { total, at: Date.now() };
            saveRecentCache(cache);
            if (!annule) {
              setComptesDecouverte((prec) => ({ ...prec, [cle]: total }));
            }
          } catch {
            // Source morte ou derrière un défi : la carte reste sans pastille.
          } finally {
            comptesEnVol.current.delete(cle);
          }
        }
      };
      await Promise.all([worker(), worker()]);
    };
    void run();
    return () => {
      annule = true;
    };
  }, [cartesDecouverte, cartesUne, fenetreDecouverte]);

  function estDesactivee(nom: string): boolean {
    return sourcesOff.includes(nom);
  }

  async function validerNouvelleCategorie() {
    const nom = nouvelleCategorie.trim();
    if (nom.length === 0) return;
    // La couleur tourne : deux catégories créées d'affilée ne se ressemblent pas.
    const couleur = (categories.length % CATEGORY_COLORS.length) + 1;
    const c = await creerCategorie(nom, couleur);
    if (c) setNouvelleCategorie('');
  }

  /** Affecte une catégorie à un favori (ou la retire avec `null`). */
  async function choisirCategorie(f: Manga, categoryId: number | null) {
    const avant = favorites;
    // Mise à jour optimiste : le sélecteur ne doit pas attendre la base.
    setFavorites((prev) =>
      prev.map((x) =>
        x.source === f.source && x.manga_url === f.url
          ? {
              ...x,
              category_id: categoryId,
              category_color:
                categories.find((c) => c.id === categoryId)?.color ?? null,
            }
          : x,
      ),
    );
    try {
      await invoke('set_favorite_category', {
        source: f.source,
        mangaUrl: f.url,
        categoryId,
      });
      await refreshShelf();
    } catch (e) {
      setFavorites(avant);
      setError(t('erreur.categorie', { raison: String(e) }));
    }
  }

  async function creerCategorie(nom: string, couleur: number) {
    try {
      const c = await invoke<Category>('add_category', { name: nom, color: couleur });
      await refreshShelf();
      return c;
    } catch (e) {
      setError(t('erreur.categorie', { raison: String(e) }));
      return null;
    }
  }

  async function supprimerCategorie(id: number) {
    const avant = categories;
    setCategories((prev) => prev.filter((c) => c.id !== id));
    try {
      await invoke('delete_category', { id });
      // Supprimer une catégorie ne supprime pas ses favoris : ils reviennent
      // en « sans catégorie », et `list_favorites` est la source de vérité.
      await refreshShelf();
    } catch (e) {
      setCategories(avant);
      setError(t('erreur.categorie', { raison: String(e) }));
    }
  }

  /** Déplace une catégorie d'un cran. On renvoie TOUS les identifiants dans
   *  le nouvel ordre : la base réécrit les positions plutôt que d'échanger
   *  deux lignes, l'ordre final est donc exactement celui demandé. */
  async function deplacerCategorie(id: number, pas: -1 | 1) {
    const ids = categories.map((c) => c.id);
    const i = ids.indexOf(id);
    const j = i + pas;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const avant = categories;
    setCategories(categories.slice().sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)));
    try {
      await invoke('reorder_categories', { ids });
      await refreshShelf();
    } catch (e) {
      setCategories(avant);
      setError(t('erreur.categories.ordre', { raison: String(e) }));
    }
  }

  async function renommerCategorie(id: number, nom: string, couleur: number) {
    try {
      await invoke('rename_category', { id, name: nom, color: couleur });
      await refreshShelf();
    } catch (e) {
      setError(t('erreur.categorie', { raison: String(e) }));
    }
  }

  /** La page affichée porte-t-elle déjà un signet ? */
  function pageMarquee(): boolean {
    if (!reader) return false;
    return signets.some(
      (b) =>
        b.chapter_url === reader.chapter.url && b.page_index === reader.index,
    );
  }

  async function basculerSignet() {
    if (!reader) return;
    const { chapter, index, pages } = reader;
    const manga = info ?? openManga;
    if (!manga) return;
    // La clé complète, celle de la table : `(source, manga_url, chapter_url,
    // page_index)`. Comparer seulement le chapitre et la page confondait deux
    // sources qui servent la même URL relative (mesuré : `/chapter/456`), et
    // l'affichage retirait une entrée pendant que SQL en supprimait une autre.
    const cle = {
      source: manga.source,
      manga_url: manga.url,
      chapter_url: chapter.url,
      page_index: index,
    };
    const dejaLa = signets.some((b) => memeSignet(b, cle));
    // Mise à jour optimiste avec retour arrière, comme pour les favoris et les
    // sources : l'interface ne montre jamais un état qu'elle ne tient pas.
    const avant = signets;
    const apercu: Bookmark = {
      source: manga.source,
      manga_url: manga.url,
      chapter_url: chapter.url,
      title: manga.title,
      cover_url: manga.coverUrl ?? null,
      cover_token: manga.coverToken ?? null,
      chapter_title: chapterLabel(chapter),
      page_index: index,
      page_count: pages.length,
      created_at: Date.now(),
    };
    setSignets(dejaLa ? avant.filter((b) => !memeSignet(b, cle)) : [apercu, ...avant]);
    try {
      await invoke(dejaLa ? 'remove_bookmark' : 'add_bookmark', {
        source: manga.source,
        mangaUrl: manga.url,
        chapterUrl: chapter.url,
        title: manga.title,
        coverUrl: manga.coverUrl ?? null,
        chapterTitle: chapterLabel(chapter),
        pageIndex: index,
        pageCount: pages.length,
      });
      // On relit depuis la base : la source de vérité reste SQLite, pas l'état
      // optimiste qui vient de disparaître.
      await refreshSignets();
    } catch (e) {
      setSignets(avant);
      setError(t('erreur.signet', { raison: String(e) }));
    }
  }

  /** Tâche 3.2 — ouvre la fiche d'un favori signalé par le planificateur.
   *
   *  On délègue à `loadChapters`, qui pose déjà `setOpenManga` et appelle
   *  `details` + `chapters`. J'avais d'abord écrit une version dédiée avec les
   *  deux appels `Promise.allSettled` — c'était un doublon : le même enchaînement
   *  existe déjà, et ma version inventait un `setChapitresCharges` qui n'existe
   *  pas. Le compilateur l'a dit ; autant l'écouter que le redécouvrir plus tard.
   */
  function ouvrirFavori(f: Favorite) {
    void loadChapters({
      url: f.manga_url,
      title: f.title,
      source: f.source,
      coverUrl: f.cover_url,
      coverToken: f.cover_token,
    });
  }

  /** Rejouer un signet : rouvre son chapitre exactement à sa page. */
  async function ouvrirSignet(b: Bookmark) {
    setError(null);
    const manga: Manga = {
      url: b.manga_url,
      title: b.title,
      source: b.source,
      coverUrl: b.cover_url,
      coverToken: b.cover_token,
    };
    setOpenManga(manga);
    // Le lecteur va s'ouvrir pour un chapitre précis (celui du signet) : le
    // pré-chargement de fiche n'a rien à préparer pendant ce temps.
    setReprisePrete(false);
    // Le moteur ne connaît un chapitre que si la fiche a été listée dans la
    // session : sans cet appel, `pages` échoue et le lecteur ne s'ouvre pas.
    const [ficheRes, chapitresRes] = await Promise.allSettled([
      invoke<{ manga: Manga }>('details', {
        source: b.source,
        mangaUrl: b.manga_url,
        mangaTitle: b.title,
      }),
      invoke<{ chapters: Chapter[]; cacheAt?: number }>('chapters', {
        source: b.source,
        mangaUrl: b.manga_url,
        mangaTitle: b.title,
      }),
    ]);
    if (ficheRes.status === 'fulfilled' && ficheRes.value.manga) {
      setInfo(ficheRes.value.manga);
    }
    if (chapitresRes.status === 'rejected') {
      setError(t('erreur.chapitres', { raison: String(chapitresRes.reason) }));
      return;
    }
    // Le chapitre du signet est prioritaire : si le cache disque ne le
    // contenait pas (publié depuis), `chapitresAvecReprise` retente une fois —
    // sinon le repli silencieux ouvrirait le chapitre 1 à sa place.
    const list: Chapter[] = await chapitresAvecReprise(
      { source: b.source, url: b.manga_url, title: b.title },
      chapitresRes.value,
      b.chapter_url,
    );
    setChapters(list);
    const chapter =
      list.find((c) => c.url === b.chapter_url) ?? list[0];
    if (!chapter) {
      setError('Ce chapitre n’est plus disponible dans cette source.');
      return;
    }
    // Le nom de source doit être passé explicitement : ouvert depuis l'accueil,
    // aucune source n'est sélectionnée et `openReaderAt` sortirait en silence.
    await openReaderAt(
      chapter,
      Math.min(b.page_index, Math.max(0, b.page_count - 1)),
      b.source,
    );
  }

  async function basculerSource(nom: string, actif: boolean) {
    // Mise à jour optimiste comme pour les favoris, avec retour arrière si la
    // base refuse : l'interface ne doit jamais montrer un état qu'elle ne tient
    // pas (mesuré sur les favoris, même principe).
    const avant = sourcesOff;
    setSourcesOff((prev) => (actif ? prev.filter((n) => n !== nom) : [...prev, nom]));
    try {
      await invoke('set_source_enabled', { source: nom, enabled: actif });
    } catch (e) {
      setSourcesOff(avant);
      setError(t('erreur.source', { raison: String(e) }));
    }
  }

  function basculerEpingleSource(nom: string) {
    const nouvelle = basculerEpingle(epingles, nom);
    setEpingles(nouvelle);
    try {
      window.localStorage.setItem(EPINGLES_KEY, JSON.stringify(nouvelle));
    } catch {
      // `localStorage` peut être indisponible en mode privé ; l'état de la
      // session reste correct, il sera perdu à la fermeture — acceptable.
    }
  }

  function renderSourceSlot(s: Source) {
    const dead = health[s.name];
    const off = estDesactivee(s.name);
    const pinned = estEpinglee(epingles, s.name);
    const nom = s.displayName ?? s.name;
    return (
      <div key={s.name + '-' + s.lang} className={`slot${off ? ' off' : ''}`}>
        <button
          className={`card${dead ? ' dead' : ''}`}
          onClick={() => openSource(s)}
          title={dead ? `${t('catalogue.hors.service')} : ${dead.message}` : nom}
          aria-label={t('catalogue.ouvrir', { nom: s.name })}
        >
          <span className="name">{nom}</span>
          {dead ? <span className="badge dead-badge">{t('catalogue.hors.service')}</span> : null}
          {lang === 'all' && <span className="badge">{s.lang}</span>}
          {s.custom ? <span className="badge custom-badge">{t('catalogue.perso')}</span> : null}
        </button>
        <button
          className="slot-pin"
          type="button"
          aria-pressed={pinned}
          aria-label={t(pinned ? 'catalogue.desespingler' : 'catalogue.epingler', { nom: s.name })}
          title={t(pinned ? 'catalogue.desespingler' : 'catalogue.epingler', { nom: s.name })}
          onClick={() => basculerEpingleSource(s.name)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
          </svg>
        </button>
        <button
          className="slot-switch"
          role="switch"
          aria-checked={!off}
          aria-label={t(off ? 'catalogue.reactiver' : 'catalogue.desactiver', { nom: s.name })}
          title={t(off ? 'catalogue.reactiver' : 'catalogue.desactiver', { nom: s.name })}
          onClick={() => void basculerSource(s.name, off)}
        >
          <span className="slot-knob" />
        </button>
      </div>
    );
  }

  async function reactiverToutes() {
    const avant = sourcesOff;
    setSourcesOff([]);
    try {
      await invoke('enable_all_sources');
    } catch (e) {
      setSourcesOff(avant);
      setError(t('erreur.reactivation', { raison: String(e) }));
    }
  }

  async function toggleFavorite(m: Manga) {
    fermerInfobulle();
    const target = !isFavorite(m);
    // Mise à jour optimiste : l'interface ne doit pas attendre la base.
    setFavorites((prev) =>
      target
        ? [
            {
              source: m.source,
              manga_url: m.url,
              title: m.title,
              cover_url: m.coverUrl ?? null,
              cover_token: m.coverToken ?? null,
              content_rating: m.contentRating ?? null,
              added_at: Date.now(),
              // Un favori tout juste ajouté n'a pas encore de catégorie ; il
              // reste visible sous « Sans catégorie » jusqu'au choix.
              category_id: null,
              category_color: null,
              // Aucun chapitre n'est encore marqué lu pour cette série.
              chapters_total: 0,
              chapters_read: 0,
            },
            ...prev,
          ]
        : prev.filter((f) => !(f.source === m.source && f.manga_url === m.url)),
    );
    try {
      await invoke('set_favorite', {
        source: m.source,
        mangaUrl: m.url,
        title: m.title,
        coverUrl: m.coverUrl ?? null,
        contentRating: m.contentRating ?? null,
        favorite: target,
      });
      if (target) setNotice(`${m.title} ajouté à vos favoris.`);
    } catch (e) {
      // On annule l'optimisme si la base refuse : l'interface ne ment pas.
      await refreshShelf();
      setError(t('erreur.favori', { raison: String(e) }));
    }
  }

  const langs = useMemo(
    () => ['all', ...Array.from(new Set(sources.map((s) => s.lang))).sort()],
    [sources],
  );
  const visibleSources = useMemo(() => {
    const base = enabled === null ? sources : sources.filter((s) => enabled.includes(s.name));
    // Les sources désactivées sont retirées du parcours par défaut : elles
    // restent enregistrées et réapparaissent d'un clic (« Afficher les n
    // sources désactivées »).
    return voirDesactives ? base : base.filter((s) => !sourcesOff.includes(s.name));
  }, [sources, enabled, sourcesOff, voirDesactives]);
  // `lang === 'perso'` n'est pas une langue : c'est la vue des sources
    // personnalisées (tuile du catalogue, ouverte le 2026-10-09). Elle affiche
    // les sources importées **toutes langues confondues** — les filtrer par
    // `s.lang` viderait la vue, puisque leur langue est `ja`, `fr`… et jamais
    // `perso`.
    const byLang =
    lang === 'all'
      ? visibleSources
      : lang === 'perso'
        ? visibleSources.filter((s) => s.custom)
        : visibleSources.filter((s) => s.lang === lang);
  const filtered = byLang.filter((s) => s.name.toLowerCase().includes(nameFilter.toLowerCase()));

  // Tri appliqué à TOUT ce qui est chargé, pas seulement à la page courante :
  // sinon l'ordre changerait à chaque « Voir plus ». `localeCompare` sans
  // locale explicite utilise celle du navigateur, quirange correctement les
  // accents et les chiffres ; `numeric` place « Ch. 2 » avant « Ch. 10 ».
  const latestTrie = useMemo(() => {
    if (tri === 'source') return latest;
    const copie = [...latest];
    copie.sort((a, b) => {
      const r = a.title.localeCompare(b.title, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      return tri === 'az' ? r : -r;
    });
    return copie;
  }, [latest, tri]);

  /* 1 370 noms à plat ne se parcourent pas : deux états.
     - Sans recherche et sans langue choisie, on montre les LANGUES (19 tuiles
       avec leur volume) : c'est le point d'entrée, comme les genres du site.
     - Dès qu'une langue est choisie ou qu'on cherche un nom, on montre la liste
       des sources de cette langue sous un bandeau. */
  const NOMS_LANGUE: Record<string, string> = {
    en: 'Anglais', ja: 'Japonais', fr: 'Français', pt: 'Portugais', es: 'Espagnol',
    it: 'Italien', de: 'Allemand', ru: 'Russe', ko: 'Coréen', zh: 'Chinois',
    ar: 'Arabe', pl: 'Polonais', tr: 'Turc', id: 'Indonésien', th: 'Thaï',
    vi: 'Vietnamien', nl: 'Néerlandais', uk: 'Ukrainien', hi: 'Hindi', int: 'International',
  };
  const langCounts = useMemo(() => {
    const map = new Map<string, number>();
    visibleSources.forEach((s) => map.set(s.lang, (map.get(s.lang) ?? 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [visibleSources]);

  // `perso` est une **vue** comme une langue, pas une tuile de plus : le clic sur
    // la tuile doit mener à la LISTE, pas redessiner la grille. Mesuré le
    // 2026-10-09 : en le laissant dans `enTiles`, le clic changeait bien `lang`
    // (le chip actif passait à aucun) mais la grille restait affichée — donc la
    // tuile ne menait nulle part.
  const enTiles = lang === 'all' && nameFilter.trim().length === 0;
  const { epinglees: filteredEpinglees, autres: filteredAutres } = separerEpinglees(filtered, epingles);
  const epingleesTiles = separerEpinglees(visibleSources, epingles).epinglees;

  // **Dédoublonnage avant filtre.** Mesuré le 2026-10-15 sur la fiche « One
  // Piece » (SCANVF) : la source rend des URL de chapitre en double, donc la
  // liste montrait des doublons et React levait 40 à 100 fois « Encountered two
  // children with the same key » (audit `docs/audit-ux-2026-10-15.md`, F6). La
  // clé React n'était qu'un symptôme : deux lignes de même URL sont
  // indiscernables pour l'utilisateur, puisque la case, le téléchargement et le
  // chapitre en cours sont tous indexés sur l'URL. La déduplication est donc
  // faite sur la liste **entière**, pas seulement sur le résultat filtré — sinon
  // un champ de recherche vide laissait repasser tous les doublons.
  const chapitresUniques = useMemo(() => chapitresSansDoublons(chapters), [chapters]);

  // Tâche 0.15 : filtre de la grille de chapitres. Un terme numérique compare
  // aussi les numéros, « 1180 » trouve donc le chapitre 1180 même quand son
  // titre ne contient que des lettres.
  const filteredChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    if (!q) return chapitresUniques;
    const n = Number(q);
    return chapitresUniques.filter(
      (c) =>
        chapterLabel(c).toLowerCase().includes(q) ||
        (c.number != null && Number.isFinite(n) && Math.round(n) === Math.round(c.number)),
    );
  }, [chapitresUniques, chapterQuery]);

  // Changer de vue repart du haut. Mesuré le 2026-07 : le défilement de la vue
  // précédente était conservé — scrollY 787 sur la grille des mangas, 432 après
  // le clic sur un webtoon, entête hors champ. Avec une longue liste de
  // chapitres on atterrit au milieu, et la fiche (résumé, genres) n'est jamais
  // vue : l'utilisateur a l'impression que les chapitres se sont affichés à la
  // place des webtoons.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [openManga?.url, selected?.name, tab]);

  // Défile vers la première case cochée quand la sélection en masse le demande.
  useEffect(() => {
    if (reveal === 0) return;
    const el = document.querySelector('.chapter-cell.on');
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [reveal, checked]);

  async function loadSource(
    s: Source,
    offset = 0,
    opts?: { tags?: string[]; query?: string },
    transportDejaTente = false,
    // Fenêtres sautées d'affilée parce qu'elles répétaient la précédente.
    // Borné : une source qui renvoie toujours la même liste (plusieurs
    // scripts custom) ne doit pas enchaîner indéfiniment.
    sauts = 0,
  ) {
    const useTags = opts?.tags ?? activeTags;
    const useQuery = opts?.query ?? mangaQuery;
    // EXHENTAI utilise des pages de 25 côté parser Kotatsu (`PagedMangaParser`,
    // pageSize=25). Avec la taille globale 24, l'offset 24 tombait dans la
    // première page (24/25) au lieu d'ouvrir la suivante et pouvait sauter des
    // résultats. Garder cette exception ici aligne la fenêtre demandée et les
    // offsets envoyés au moteur avec la pagination réelle du parser.
    const taillePageSource = s.name === 'EXHENTAI' ? 25 : pageSize;
    setSelected(s);
    grilleSource.current = s.name;
    // **L'erreur et le bandeau de challenge ne survivent pas au changement
    // de source.** Mesuré le 2026-10-11 : en revenant sur une source qui
    // marche, l'écran affichait encore l'erreur de la précédente — « la
    // source dit erreur pourtant pas d'erreur ». `error` étant un état
    // global du composant, il ne redevenait faux que parce que rien ne le
    // remettait à zéro ici ; le `catch` le repose si la tentative échoue
    // encore.
    setError(null);
    setChallenge(null);
    const terminerChargement = demarrerChargement();
    setChargementT0(Date.now());
    if (offset === 0) {
      setLatest([]);
      latestRef.current = [];
      setLatestOffset(0);
      // `hasMore` peut encore être vrai pour l'ancienne source (bouton
      // « Voir plus » d'une source qui avait 3 pages, sur une autre qui n'en
      // a qu'une) : on le remet à zéro au départ de la première page.
      setHasMore(false);
    }
    // Chaque chargement invalide les rafraîchissements d'arrière-plan partis
    // avant lui : leur réponse décrirait une grille qui n'est plus à l'écran.
    const generation = (catalogueGen.current += 1);
    try {
      // La requête est **gardée** dans un objet local : le rafraîchissement
      // d'arrière-plan la rejoue telle quelle, condition pour retomber sur la
      // même entrée du cache disque (sa clé est l'ensemble des paramètres).
      const requete = {
        source: s.name,
        offset,
        limit: taillePageSource,
        query: useQuery,
        tags: useTags,
        contentRating: rating === 'ALL' ? '' : rating,
        timeoutSecs: listTimeout,
      };
      const r = await invoke<{ list: Manga[]; cacheAt?: number }>('latest', requete);
      // Une autre source (ou une pagination plus récente) a pris la main
      // pendant l'attente : cette réponse décrit une grille remplacée. Aucun
      // état, aucun rafraîchissement, aucune récursion de sa part.
      if (generation !== catalogueGen.current) return;
      const items = r.list ?? [];
      // Réponse servie par le cache disque : la première page est revalidée en
      // arrière-plan — les titres publiés depuis apparaissent sans clic, et la
      // réponse fraîche remplace l'entrée du cache au passage. Seulement si
      // l'entrée a dépassé le seuil de fraîcheur (`lib/revalidation.ts`) : un
      // cache de dix minutes n'a pas besoin d'un appel réseau.
      if (offset === 0 && aRevalider(r.cacheAt, 'catalogue')) {
        void rafraichirCatalogue(requete, generation);
      }
      // L'action vient de réussir : le compteur de challenges consécutifs
      // retombe à zéro pour ce couple (source, action). Sans cette remise,
      // une source qui a défié l'utilisateur deux fois resterait marquée
      // « épuisée » même après une lecture normale.
      setChallengeTentatives((prec) => reinitialiserChallenge(prec, s.name, 'latest'));
      // `s`, **pas** `selected`. `setSelected(s)` plus haut ne met pas à jour la
      // closure : `selected` y est encore la source du rendu précédent, donc la
      // source précédente. Mesuré le 2026-10-08 : en passant de la source A
      // (en échec) à B, l'échec de B était mémorisé au nom de A, le succès de B
      // effacait la santé de A, et la fenêtre de challenge était rattachée à A.
      // Le cache ne prouve pas que la source répond maintenant ; sa revalidation
      // en arrière-plan mettra l'état à jour. Une réponse réseau réussie compte
      // aussi quand elle est vide : c'est « aucun résultat », pas une panne.
      if (!r.cacheAt) {
        clearHealthFor([s.name]);
        setHealth(loadHealth());
      }
      // Les sources qui ignorent `offset` (plusieurs scripts custom) répondent
      // la même liste pour chaque page : sans dédoublonnage, la grille
      // accumulait des cartes jumelles et la pagination repromettait du vide.
      // On n'ajoute que ce qui n'a pas encore été vu, et on arrête la
      // pagination quand rien de neuf n'arrive. Mesuré le 2026-11-02 sur le
      // moteur réel : `custom:lire-manga` renvoie 43 fiches identiques quel
      // que soit l'`offset`.
      const base = offset === 0 ? [] : latestRef.current;
      const nouveaux = offset === 0 ? items : nouvellesEntrees(base, items, mangaKey);
      const suivante = offset === 0 ? items : [...base, ...nouveaux];
      // Miroir synchrone : la récursion de pagination lit l'état que la page
      // précédente vient de poser, pas la closure d'un rendu antérieur.
      latestRef.current = suivante;
      setLatest(suivante);
      // On avance de la **fenêtre demandée** (`pageSize`), pas du nombre
      // reçu. Les deux ne sont pas égaux quand une source rend des pages plus
      // courtes que la limite, et c'est alors que la pagination s'arrêtait.
      //
      // Mesuré le 2026-10-13, `limit = 24` :
      //   `custom:hentai-scantrad` rend 10 fiches → l'interface relançait avec
      //     `offset=10`, et le moteur **refuse** un `offset` qui n'est pas un
      //     multiple de `limit` (`Server.kt`, garde `offset % limit != 0`) :
      //     réponse vide. La source s'affichait « une seule page » alors que
      //     `offset=24` rend 10 fiches, et `offset=48` en rend 10 autres.
      //   `custom:pantheon-scan` : 12 fiches → `offset=12` → vide ;
      //     `offset=24` → 12. Même arrêt.
      //
      // La garde du moteur reste : elle corrige un vrai cas
      // (`custom:aniverse`, 14 séries sans page 2) où une liste incomplète
      // faisait boucler l'interface sur la même page. C'est l'interface qui
      // doit avancer par la fenêtre qu'elle a demandée, sinon elle demande un
      // décalage qu'aucun jeu de résultats ne peut servir.
      setLatestOffset(offset + taillePageSource);
      // Une source qui renvoie 0 au-delà de la première page ne pagine pas
      // (mesuré sur EXHENTAI) : on masque le bouton au lieu de le laisser
      // promettre des résultats qui n'existent pas.
      setHasMore(nouveaux.length > 0);
      // Une page peut **répéter la précédente** au lieu de rendre vide.
      // Mesuré le 2026-12-20 sur MANGASORIGINES (`limit=24`) : `offset=0` rend
      // 24 fiches, `offset=24` en rend 24 autres, `offset=48` rend **les 24 de
      // 24**, et `offset=72` en rend 24 nouvelles. Sans ce saut, la grille
      // s'arrêtait à 48 séries, le bouton disparaissait, et il fallait cliquer
      // deux fois pour atteindre la suite. On avance donc d'une fenêtre tant
      // que la page reçue n'apporte rien de neuf, au plus deux fois.
      if (nouveaux.length === 0 && items.length > 0 && sauts < 2) {
        await loadSource(s, offset + taillePageSource, opts, transportDejaTente, sauts + 1);
        return;
      }
    } catch (e) {
      // Même garde que dans le `try` : un échec d'une génération remplacée ne
      // doit pas écraser la notice, la santé ou le bandeau de la source courante.
      if (generation !== catalogueGen.current) return;
      const raw = String(e);
      const url = challengeUrl(raw);
      if (url) {
        // **Un rejeu refusé n'ouvre aucun bandeau.** La vérification a déjà eu
        // lieu et le site a refusé quand même : rouvrir la fenêtre ne peut
        // qu'échouer, et c'est le cycle « bandeau → puzzle → fenêtre qui se
        // ferme → rien » mesuré le 2026-10-11 sur HENTAIZONE. On ne compte donc
        // même pas une tentative de plus, et on ne mémorise pas l'échec comme
        // un challenge : c'est un blocage, pas une action en cours.
        if (estRejeuRefuse(raw)) {
          setChallenge(null);
          setError(null);
          setNotice(t('challenge.non.rejouable', { source: nomSource(s) }));
          return;
        }

        // ─── Transport webview, avant tout bandeau. ───
        //
        // Mesuré le 2026-10-13 (spike) : le WebView2 résout seul le challenge
        // et obtient 200 là où OkHttp obtient 403. On tente donc le transport
        // **avant** de déranger l'utilisateur avec une fenêtre de vérification.
        //
        // `transportDejaTente` est la garde anti-récursion : si le transport
        // réussit mais que le rejeu échoue encore (page différente, mémoire
        // expirée), on ne repart pas dans le transport — on retombe sur le
        // bandeau, seul chemin restant.
        if (!transportDejaTente) {
          setNotice(t('challenge.transport.attente', { source: nomSource(s) }));
          try {
            const octets = await invoke<number>('webview_lire', {
              source: s.name,
              url,
            });
            if (generation !== catalogueGen.current) return;
            if (octets > 0) {
              setNotice(
                t('challenge.transport.reussi', { octets: formatTaille(octets) }),
              );
              await loadSource(s, offset, opts, true);
              return;
            }
            setNotice(
              t('challenge.transport.echoue', {
                raison: 'page vide',
              }),
            );
          } catch (erreurTransport) {
            // Échec **silencieux sur l'erreur brute** : elle peut contenir une
            // URL, et le bandeau de challenge est le chemin prévu. On le dit
            // en une phrase traduite, sans promesse de réessai.
            //
            // Cas à part : une page de vérification encore affichée. Le cœur
            // le signale par un code stable (`CHALLENGE_NOT_RESOLVED`) ; on
            // montre alors la phrase traduite dédiée, et non la raison brute.
            if (generation !== catalogueGen.current) return;
            const texte = String(erreurTransport);
            setNotice(
              texte.includes('CHALLENGE_NOT_RESOLVED')
                ? t('erreur.verification.non.rejouable', { source: nomSource(s) })
                : t('challenge.transport.echoue', {
                    raison: texte.slice(0, 80),
                  }),
            );
          }
        }

        // Borne anti-boucle. Au-delà de MAX_CHALLENGES tentatives : plus de
        // bandeau « Résoudre », plus de fenêtre — l'utilisateur ne peut plus
        // relancer un cycle qui ne se terminait jamais (mesuré sur TOONFR).
        // Le `finally` éteint quand même l'indicateur de chargement.
        const r = enregistrerEchecChallenge(challengeTentatives, s.name, 'latest');
        setChallengeTentatives(r.tentatives);
        if (r.epuise) {
          setChallenge(null);
          // Notification en bas, pas un bandeau : la borne rend la main, il
          // n'y a plus rien à cliquer dans le catalogue. Le message est
          // **déjà traduit** — jamais un marqueur interne.
          setNotice(t('erreur.source.bloquee', { source: nomSource(s) }));
          return;
        }
      }
      if (url) {
        // Challenge : le bandeau reste. Il porte les boutons « Résoudre »,
        // « C'est fait, réessayer » et « Annuler » — c'est une action en
        // cours, pas une notification, donc pas un toast de 3 s.
        setError(raw);
        setChallenge(url);
      } else {
        // Erreur simple : **notification en bas, auto-fermante**. Mesuré le
        // 2026-10-11 : le bandeau, lui, restait affiché en haut jusqu'au
        // changement de source suivant — l'utilisateur le lisait comme un
        // blocage permanent, et il collait d'une source à l'autre.
        // Demande explicite : un seul toast, celui du bas.
        setNotice(describeError(raw, s.name, t));
      }
      // Mémorise la source en échec : elle sera signalée dans le catalogue.
      // Une demande de vérification n'est PAS un échec : à résoudre par l'humain.
      // Même règle qu'au-dessus : c'est bien `s` qui a échoué.
      if (!url) {
        const code = raw.slice(0, raw.indexOf(':') > 0 ? raw.indexOf(':') : 12);
        noteHealth([s.name], code, describeError(raw, s.name, t));
        setHealth(loadHealth());
      }
    } finally {
      terminerChargement();
      // Une récursion (saut de fenêtre, transport) a sa propre génération et
      // son propre `t0` : l'appel extérieur ne doit pas effacer le sien.
      if (generation === catalogueGen.current) {
        // `latest` et `chapters` remettent `t0` : le message « ça met du temps »
        // ne doit pas survivre au chargement qui l'a déclenché.
        setChargementT0(0);
        setAttenteMs(0);
      }
    }
  }

  async function loadTags(s: Source) {
    const jeton = (tagsGen.current += 1);
    try {
      const r = await invoke<{ tags: Tag[] }>('filter_options', { source: s.name });
      // Seule la source encore ouverte avec le dernier jeton pose ses genres.
      if (jeton !== tagsGen.current || grilleSource.current !== s.name) return;
      // On conserve la liste **complete** : le plafond TAGS_SHOWN n'est
      // applique qu'a l'affichage (voir le bouton « Voir les N autres »).
      // Tronquer ici rendrait le depliement impossible - c'etait le defaut
      // mesure : 24 chips affichees, 77 annoncees, et le bouton ne changeait rien.
      setTags(r.tags ?? []);
      setTagsTotal(r.tags?.length ?? 0);
    } catch {
      if (jeton !== tagsGen.current || grilleSource.current !== s.name) return;
      setTags([]);
      setTagsTotal(0);
    }
  }

  /** Nom **affiché** d'une source. Le moteur nomme une source scriptée
 *  `custom:<id du fichier>` et porte le vrai nom dans `displayName` ; les
 *  sources natives n'ont pas ce champ.
 *
 *  Mesuré le 2026-07 : la fiche d'une source importée s'affichait
 *  « custom:mangadex-api » — l'identifiant, pas le nom. Les **clés** (désactivation,
 *  cookies, requêtes au moteur) doivent garder `name` : c'est cet identifiant
 *  que le moteur attend.
 */
function nomSource(s: Source): string {
  return s.displayName ?? s.name;
}

  async function openSource(s: Source) {
  setSelected(s);
    setActiveTags([]);
    setTags([]);
    setTagsExpanded(false);
    setMangaQuery('');
    void loadTags(s);
    await loadSource(s, 0, { tags: [], query: '' });
  }

  function toggleTag(key: string) {
    if (!selected) return;
    const next = activeTags.includes(key) ? activeTags.filter((k) => k !== key) : [...activeTags, key];
    setActiveTags(next);
    void loadSource(selected, 0, { tags: next });
  }

  function clearTags() {
    if (!selected) return;
    setActiveTags([]);
    void loadSource(selected, 0, { tags: [] });
  }

  async function searchInSource() {
    if (!selected) return;
    await loadSource(selected, 0, { query: mangaQuery, tags: activeTags });
  }

  const [operationsEnVol, setOperationsEnVol] = useState(0);
  const loading = operationsEnVol > 0;
  // Chaque opération possède son propre compteur : le `finally` d'une requête
  // périmée éteint sa participation, jamais l'indicateur d'une requête encore
  // en cours. Remplace le booléen partagé où la première réponse arrivée
  // éteignait le chargement de la seconde.
  const demarrerChargement = () => {
    setOperationsEnVol((n) => n + 1);
    return () => setOperationsEnVol((n) => Math.max(0, n - 1));
  };

  // **Depuis combien de temps l'écran attend.** Mesuré le 2026-10-16 : sur une
  // source derrière Cloudflare, la grille est restée 60 s sur ses 6 squelettes,
  // sans bandeau ni notification, pendant qu'une fenêtre de vérification
  // s'ouvrait (audit F3 et F13). Un chargement qui dure n'explique rien : il
  // faut donc dire, après quelques secondes, ce que l'utilisateur peut faire.
  //
  // L'écart vient d'une **horloge**, pas d'un compteur de rendus : compter les
  // rendus mesurerait React, pas le temps vécu. Voir `lib/chargement-long.ts`.
  const [chargementT0, setChargementT0] = useState(0);
  const [attenteMs, setAttenteMs] = useState(0);
  const grilleEnAttente = loading && latest.length === 0;

  useEffect(() => {
    if (!grilleEnAttente || chargementT0 === 0) {
      return;
    }
    // Pas de mise à jour synchrone dans l'effet : le premier tic arrive après
    // 1 s, ce qui est indétectable pour un seuil de 8 s, et cela évite le
    // `set-state-in-effect` que `eslint` signale.
    const id = setInterval(() => setAttenteMs(Date.now() - chargementT0), 1000);
    return () => clearInterval(id);
  }, [grilleEnAttente, chargementT0]);

  // Réveille la marche des « derniers chapitres » quand la **fenêtre de lecture**
  // change. Sans ce signal, une carte qui entre dans la vue après la marche
  // resterait sans ligne : c'est le prix de l'avoir bornée (2026-10-17).
  //
  // La relance se décide sur la **signature de l'ensemble visible**, pas sur
  // chaque évènement : un défilement émet des dizaines de `scroll` par seconde,
  // et un `setState` par évènement ferait rendre cet écran de ~4 000 lignes à
  // chaque image. Un rendu n'a donc lieu que quand des cartes entrent ou sortent
  // de la fenêtre. Le tour d'horloge (1 s) est ce qui permet à ce **seul**
  // mécanisme de couvrir aussi ce qui ne défile pas — un tri, un filtre, une
  // page ajoutée en bas — sans dépendre de la liste des états qui les causent,
  // liste qu'il faudrait tenir à jour à chaque ajout d'écran.
  useEffect(() => {
    if (!showRecent || latest.length === 0) return;
    const id = setInterval(() => {
      const signature = clesVisibles().sort().join('|');
      const ancienne = signatureFenetre.current;
      signatureFenetre.current = signature;
      // Première mesure : la marche déclenchée par `latest` lit déjà la fenêtre
      // au moment où elle démarre, il n'y a donc rien à réveiller.
      if (ancienne === null || ancienne === signature) return;
      setRecentTick((n) => n + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [showRecent, latest]);

  // Charge en arrière-plan le **nombre de chapitres** des cartes **visibles** :
  // c'est lui que porte la pastille de la couverture. `recentInFlight` empêche
  // les doublons quand l'effet se redéclenche avant la fin des requêtes ; le
  // cache local évite de refaire le travail au retour.
  useEffect(() => {
    if (!showRecent || latest.length === 0) return;
    const cache = loadRecentCache();
    const maintenant = Date.now();
    const sourceName = selected?.name;
    const cartes = latest.map((m) => ({ m, key: mangaKey(m) }));
    // Cache valide : on l'affiche sans requête. Sans ce report dans l'état, une
    // carte servie par le cache resterait vide (plus aucune requête à faire pour
    // la remplir) — c'est le défaut mesuré le 2026-10-06.
    //
    // Le report passe par un **microtour**, pas par un appel direct : la règle
    // `react-hooks/set-state-in-effect` (plugin `react-hooks` v7, analyse du
    // compilateur React) refuse un `setState` synchrone dans le corps d'un effet.
    //
    // Mesuré le 2026-10-17 : la version d'avant — la même écriture, mais calculée
    // dans le `.filter()` qui construisait la file — passait `pnpm lint` sans
    // erreur ; cette réécriture, qui calcule la même liste par une fonction de
    // `lib/`, a fait sortir **1 erreur** sur cette ligne (4 avertissements → 1
    // erreur + 4 avertissements, puis 0 erreur après ce changement). La mécanique
    // exacte de la règle n'a **pas** été établie (elle vit dans `getSetStateCall`
    // du plugin) : seul le fait est mesuré, donc il ne faut pas en déduire que la
    // forme d'avant était juste.
    const fraiches = entreesFraiches(cartes, cache, maintenant, RECENT_TTL);
    const clesFraiches = Object.keys(fraiches);
    if (clesFraiches.length > 0) {
      const totaux: Record<string, number> = {};
      for (const cle of clesFraiches) totaux[cle] = fraiches[cle].total;
      void Promise.resolve().then(() => {
        setCardTotal((prev) => ({ ...prev, ...totaux }));
      });
    }
    // **La fenêtre de lecture est la borne.** C'est elle qui empêche la marche
    // d'occuper les 4 travailleurs du moteur en permanence (mesuré le
    // 2026-10-17 : 423 appels `chapters` en 13 min, pour tout le catalogue).
    const fenetre = new Set(clesVisibles());
    const todo = cartesAFaire(cartes, fenetre, cache, recentInFlight.current, maintenant, RECENT_TTL);
    if (todo.length === 0) return;
    // **Réserver la file entière, pas chaque départ.** `cartesAFaire` écarte ce
    // qui est déjà en vol, mais la file s'égraine sur plusieurs secondes (la
    // politesse par source impose un écart) : une seconde marche qui démarre
    // entre-temps voit les cartes non encore parties comme « libres » et les
    // redemande. Mesuré le 2026-10-17 : **2 appels par série** sur les 28 cartes
    // visibles (58 appels pour 28 séries, 26 séries à 2 appels). Réserver au
    // démarrage rend la file visible pour la marche suivante ; le `finally`
    // libère chaque clé, donc un échec reste réessayable.
    for (const { key } of todo) recentInFlight.current.add(key);

    let cursor = 0;
    const run = async () => {
      while (cursor < todo.length) {
        const { m, key } = todo[cursor++];
        // Porte de politesse **partagée par source** (niveau module) : voir
        // `attendreTourAutomatique`. C'est du trafic de fond — personne n'a
        // demandé ces requêtes — donc il a le droit d'attendre son tour.
        await attendreTourAutomatique(m.source);
        setRecentBusy((n) => n + 1);
        try {
          // `refresh: true` : la pastille annonce un nombre de chapitres, donc
          // un compte servi par le cache disque d'hier la ferait mentir. Cette
          // file passe déjà par la porte de politesse — le coût est borné.
          const r = await invoke<{ chapters: Chapter[] }>('chapters', {
            source: m.source,
            mangaUrl: m.url,
            mangaTitle: m.title,
            refresh: true,
          });
          const list = r.chapters ?? [];
          // Seul le **nombre** est retenu : c'est lui que porte la pastille
          // posée sur la couverture. La ligne « derniers chapitres » qui était
          // calculée ici (tri par date, formatage `depuis`) a été retirée le
          // 2026-10-17 : elle répétait ce compte.
          cache[key] = { total: list.length, at: Date.now() };
          saveRecentCache(cache);
          // Si la source a changé entre-temps, le résultat n'appartient plus à
          // l'écran courant : on l'écrit quand même au cache, on ne l'affiche pas.
          if (m.source === sourceName) {
            setCardTotal((prev) => ({ ...prev, [key]: list.length }));
          }
        } catch {
          // Source morte ou chapitre vide : la carte reste simplement sans pastille.
          // Rien n'est mémorisé pour ne pas figer un échec définitif.
        } finally {
          recentInFlight.current.delete(key);
          setRecentBusy((n) => Math.max(0, n - 1));
        }
      }
    };
    void Promise.all(
      Array.from({ length: Math.min(RECENT_CONCURRENCY, todo.length) }, () => run()),
    );
    // Aucune valeur recréée à chaque rendu ne figure ici. Mesuré le 2026-10-05 :
    // cet effet appelle `setCardTotal` et `setRecentBusy`, donc une dépendance
    // recréée à chaque rendu le relance **à chaque rendu** — chaque exécution
    // provoque un rendu de plus, qui recrée la dépendance, qui relance l'effet :
    // une **boucle infinie**. Mesuré alors : « Maximum update depth exceeded »
    // × 12 à l'ouverture d'une série, reproduit par le pilotage de
    // l'application (`.mesures/pilot-13.cjs`). La dépendance fautive était `t`
    // (`useI18n()` le recrée à chaque rendu) ; il n'est plus lu ici depuis le
    // 2026-10-17, la seule ligne qu'il format se formatant avec `depuis(t, …)`.
    //
    // La porte `pnpm hooks:check` refuse le retour de `t` (ou d'un
    // `useCallback([t])`) dans un tableau de dépendances d'effet.
    //
    // `recentTick` est le réveil de la borne : il est incrémenté par la
    // surveillance de la fenêtre (effet juste au-dessus), et c'est ce qui
    // remplit la pastille d'une carte qui entre dans la vue après la marche.
    // Il n'est jamais lu dans le corps, et le plugin ne le signale pas —
    // mesuré le 2026-10-17 : la dérogation `eslint-disable` qui le couvrait est
    // devenue inutile dès que `t` a cessé d'être lu ici, et `eslint` la
    // signalait donc elle-même comme non utilisée.
  }, [latest, showRecent, selected?.name, recentTick]);

  async function loadChapters(m: Manga) {
    fermerInfobulle();
    const cleFiche = `${m.source}|${m.url}`;
    // La fiche change **avant** le rendu qui met `ficheOuverte` à jour : un
    // rappel de la fiche précédente encore en vol voit donc immédiatement le
    // jeton périmé et ne peint rien sur la nouvelle.
    ficheOuverte.current = cleFiche;
    setOpenManga(m);
    // La reprise relue plus bas appartient à CETTE fiche : la remettre à zéro
    // évite d'afficher — et de pré-charger — celle de la précédente pendant la
    // lecture en base, le temps que `derniere_lecture` réponde.
    setProgression(null);
    setReprisePrete(false);
    // **La fiche connaît sa source, la sélection non.** Ouverte depuis
    // l'historique ou les favoris, une fiche n'a aucune source sélectionnée :
    // le téléchargement sortait alors en silence (`if (!openManga || !selected)
    // return`), et l'en-tête affichait un sous-titre vide. On résout la source
    // ici, au point d'entrée commun à tous les parcours. Si `sources` n'est pas
    // encore chargé, la résolution ne fait rien — le téléchargement, lui, lit
    // la source de la fiche (`sourceDeLaFiche`).
    const src = sources.find((s) => s.name === m.source);
    if (src) setSelected(src);
    const chapitresEnCache = cacheChapitres.current.get(cleFiche);
    const infoEnCache = cacheInfo.current.get(cleFiche);
    if (chapitresEnCache) setChapters(chapitresEnCache);
    if (infoEnCache) setInfo(infoEnCache);
    const toutEnCache = !!chapitresEnCache && !!infoEnCache;
    if (toutEnCache) {
      setChapterLimit(CHAPTER_PAGE);
      setChapterQuery('');
      setChecked(new Set());
      setLus(new Set());
      chargerLus(m, cleFiche);
      noterTotalChapitres(m, chapitresEnCache.length);
      setError(null);
      void invoke<Progression | null>('derniere_lecture', {
        source: m.source,
        mangaUrl: m.url,
      })
        .then((p) => {
          if (ficheOuverte.current !== cleFiche) return;
          setProgression(p);
          setReprisePrete(true);
        })
        .catch(() => {
          if (ficheOuverte.current !== cleFiche) return;
          setProgression(null);
          setReprisePrete(true);
        });
      return;
    }
    const terminerChargement = demarrerChargement();
    setError(null);
    if (!chapitresEnCache) setChapters([]);
    if (!infoEnCache) setInfo(null);
    setChapterLimit(CHAPTER_PAGE);
    setChapterQuery('');
    setChecked(new Set());
    setLus(new Set());
    chargerLus(m, cleFiche);
    // **La reprise est lue ici, et pas seulement par le lecteur.** Le lecteur
    // écrit sa position dans l'historique (`save_progress`, effet plus bas), et
    // cette donnée n'était relue nulle part. Mesuré le 2026-10-09 : revenir sur
    // la fiche ne montrait ni le dernier chapitre lu, ni la liste des chapitres
    // marquée — l'utilisateur devait se souvenir où il en était.
    //
    // La lecture est **séparée** du chargement des chapitres, et son échec est
    // silencieux : une reprise est un confort, pas une donnée sans laquelle
    // l'écran ne fonctionne pas. Une base illisible ne doit pas empêcher
    // d'afficher la liste.
    void invoke<Progression | null>('derniere_lecture', {
      source: m.source,
      mangaUrl: m.url,
    })
      .then((p) => {
        if (ficheOuverte.current !== cleFiche) return;
        setProgression(p);
        setReprisePrete(true);
      })
      .catch(() => {
        if (ficheOuverte.current !== cleFiche) return;
        setProgression(null);
        setReprisePrete(true);
      });
    // La fiche et les chapitres partent en parallèle : une source lente pour
    // l'une ne doit pas retarder l'autre.
    void invoke<{ manga: Manga; cacheAt?: number }>('details', {
      source: m.source,
      mangaUrl: m.url,
      mangaTitle: m.title,
    })
      .then((r) => {
        // Le cache est indexé par la fiche : une réponse arrivée après une
        // navigation reste utile, seule la mutation visible est réservée à la
        // fiche encore ouverte.
        if (r.manga) cacheInfo.current.set(cleFiche, r.manga);
        if (ficheOuverte.current !== cleFiche) return r;
        setInfo(r.manga ?? null);
        // Fiche servie par le cache disque : revalidée en arrière-plan (le
        // résumé, les genres et la couverture peuvent dater d'une session
        // précédente), sans retarder l'affichage — au-delà du seuil de fraîcheur.
        if (aRevalider(r.cacheAt, 'fiche')) void rafraichirDetailsFiche(m, cleFiche);
        // Les deux sources de classification se contredisent : mesuré,
        // WAMANGA classe `ADULT` dans la liste mais `UNKNOWN` sur la fiche,
        // MANGABUFF fait l'inverse. On prend donc la PREMIÈRE valeur connue,
        // sans jamais écraser celle déjà enregistrée.
        const depuisFiche = r.manga?.contentRating;
        const depuisListe = m.contentRating;
        const connu = [depuisListe, depuisFiche].find((c) => c && c !== 'UNKNOWN');
        if (connu) {
          void invoke('note_content_rating', {
            source: m.source,
            mangaUrl: m.url,
            contentRating: connu,
          }).catch(() => {});
        }
        return r;
      })
      .catch((e) => {
        // **Ne pas avaler.** Mesuré le 2026-10-09 (audit) : la source pouvait
        // répondre pour `chapters` mais échouer sur `details` (timeout,
        // `PARSE_ERROR`, 404). `setInfo(null)` faisait alors disparaître le bloc
        // `(summary || rows.length > 0)` — donc le résumé, les
        // genres et la couverture — **sans le moindre message**, alors qu'un
        // échec identique sur `chapters` est affiché deux lignes plus bas.
        //
        // L'utilisateur voyait une liste de chapitres nue et en concluait que la
        // source ne fournissait rien. Le message dit maintenant laquelle des
        // deux a échoué, ce qui est la seule information utile ici.
        if (ficheOuverte.current !== cleFiche) return;
        setInfo(null);
        setError(t('erreur.fiche', { raison: String(e) }));
      });
    try {
      const r = await invoke<{ chapters: Chapter[]; cacheAt?: number }>('chapters', {
        source: m.source,
        mangaUrl: m.url,
        mangaTitle: m.title,
      });
      cacheChapitres.current.set(cleFiche, r.chapters ?? []);
      noterTotalChapitres(m, r.chapters?.length ?? 0);
      // Même règle que `details` : le cache garde la réponse, l'écran ne la
      // reçoit que si la fiche qu'il montre est toujours celle-ci.
      if (ficheOuverte.current !== cleFiche) return;
      setChapters(r.chapters ?? []);
      // Liste servie par le cache disque : revalidée en arrière-plan pour que
      // les chapitres publiés depuis apparaissent, sans retarder l'affichage
      // qui vient de rendre du déjà connu — au-delà du seuil de fraîcheur.
      if (aRevalider(r.cacheAt, 'chapitres')) void rafraichirChapitres(m, cleFiche);
    } catch (e) {
      if (ficheOuverte.current === cleFiche) setError(String(e));
    } finally {
      terminerChargement();
    }
  }

  // ---------------------------------------------------------------------------
  // Chantier perf 2026-10-19 — seconde moitié (A : revalidation d'arrière-plan,
  // B : pré-chargement). Le cœur sert désormais `chapters`/`details`/`pages`/
  // `latest` depuis un cache disque et marque ces réponses d'un `cacheAt` (ms) :
  // **présent = la réponse vient du disque**. On l'affiche donc tout de suite —
  // c'est tout l'intérêt — et on redemande la vérité en arrière-plan. Absent =
  // réponse réseau de cette session, rien à faire. Les fonctions ci-dessous
  // sont cette seconde moitié : **silencieuses en échec**, et elles n'écrivent
  // à l'écran que si ce qu'il montre est encore la chose rafraîchie. Les caches
  // mémoire, eux, sont toujours écrits : leurs clés nomment ce qu'ils
  // contiennent, donc une réponse arrivée « en retard » y est utile quand même.
  // ---------------------------------------------------------------------------

  /** Revalide en arrière-plan une liste de chapitres servie par le cache
   *  disque (fiche). Sérialisé par source avec les autres revalidations :
   *  ouvrir une fiche ne doit pas lancer `details` et `chapters` en même temps
   *  sur le même parser. */
  async function rafraichirChapitres(m: Manga, cleFiche: string) {
    await enfilerParSource(m.source, async () => {
      try {
        const frais = await invoke<{ chapters: Chapter[] }>('chapters', {
          source: m.source,
          mangaUrl: m.url,
          mangaTitle: m.title,
          refresh: true,
        });
        const list = frais.chapters ?? [];
        if (list.length === 0) return;
        cacheChapitres.current.set(cleFiche, list);
        noterTotalChapitres(m, list.length);
        if (ficheOuverte.current === cleFiche) setChapters(list);
      } catch {
        // silencieux : la liste affichée reste celle du cache
      }
    });
  }

  /** Revalide en arrière-plan une fiche servie par le cache disque. */
  async function rafraichirDetailsFiche(m: Manga, cleFiche: string) {
    await enfilerParSource(m.source, async () => {
      try {
        const frais = await invoke<{ manga: Manga }>('details', {
          source: m.source,
          mangaUrl: m.url,
          mangaTitle: m.title,
          refresh: true,
        });
        if (!frais.manga) return;
        cacheInfo.current.set(cleFiche, frais.manga);
        if (ficheOuverte.current === cleFiche) setInfo(frais.manga);
      } catch {
        // silencieux : la fiche affichée reste celle du cache
      }
    });
  }

  /** La liste de chapitres d'une REPRISE, rafraîchie quand le cache disque ne
   *  contenait pas le chapitre mémorisé — il a pu être publié après l'écriture
   *  du cache, et le repli silencieux ouvrirait le chapitre 1 à sa place. Une
   *  seule nouvelle tentative ; en échec, la liste d'origine est rendue telle
   *  quelle (le repli d'avant aura lieu, comme avant). */
  async function chapitresAvecReprise(
    cible: { source: string; url: string; title: string },
    reponse: { chapters: Chapter[]; cacheAt?: number },
    chapitreUrl: string,
  ): Promise<Chapter[]> {
    const list = reponse.chapters ?? [];
    if (!reponse.cacheAt || list.some((c) => c.url === chapitreUrl)) return list;
    try {
      const frais = await enfilerParSource(cible.source, () =>
        invoke<{ chapters: Chapter[] }>('chapters', {
          source: cible.source,
          mangaUrl: cible.url,
          mangaTitle: cible.title,
          refresh: true,
        }),
      );
      const fraisList = frais.chapters ?? [];
      if (fraisList.length === 0) return list;
      cacheChapitres.current.set(`${cible.source}|${cible.url}`, fraisList);
      return fraisList;
    } catch {
      return list;
    }
  }

  /** Un chapitre par son URL, au réseau quand la liste affichée ne l'a pas
   *  (cache disque antérieur à sa publication). `null` = introuvable des deux
   *  côtés ; la liste rendue par le réseau est alors posée à l'écran si la
   *  fiche est toujours ouverte. */
  async function chapitreParUrlFrais(
    cible: { source: string; url: string; title: string },
    chapitreUrl: string,
  ): Promise<Chapter | null> {
    try {
      const frais = await enfilerParSource(cible.source, () =>
        invoke<{ chapters: Chapter[] }>('chapters', {
          source: cible.source,
          mangaUrl: cible.url,
          mangaTitle: cible.title,
          refresh: true,
        }),
      );
      const list = frais.chapters ?? [];
      if (list.length === 0) return null;
      const cle = `${cible.source}|${cible.url}`;
      cacheChapitres.current.set(cle, list);
      if (ficheOuverte.current === cle) setChapters(list);
      return list.find((c) => c.url === chapitreUrl) ?? null;
    } catch {
      return null;
    }
  }

  /** Revalide une liste de pages servie par le cache disque : les URL d'images
   *  sont souvent signées, donc périmées au bout de quelques heures. N'écrit
   *  le lecteur que s'il lit **toujours ce chapitre** et que la pagination n'a
   *  pas bougé — un remplacement de longueur différente décalerait l'index et
   *  les ancres de la bande en cours de lecture. */
  async function rafraichirPages(src: string, chapterUrl: string, cle: string) {
    await enfilerParSource(src, async () => {
      try {
        const frais = await invoke<{ pages: Page[] }>('pages', {
          source: src,
          chapterUrl,
          refresh: true,
        });
        const list = frais.pages ?? [];
        if (list.length === 0) return;
        cachePages.current.set(cle, list);
        pagesDuDisque.current.delete(cle);
        setReader((prev) =>
          prev && prev.chapter.url === chapterUrl && prev.pages.length === list.length
            ? { ...prev, pages: list }
            : prev,
        );
      } catch {
        // silencieux : les images du cache s'affichent, ou montrent leur repli
      }
    });
  }

  /** Revalide en arrière-plan la **première page** d'un catalogue servie par
   *  le cache disque, en rejouant exactement la même requête (`requete`) —
   *  condition pour retomber sur la même entrée de cache. N'écrit la grille
   *  que si elle montre encore cette génération de catalogue. */
  async function rafraichirCatalogue(
    requete: {
      source: string;
      offset: number;
      limit: number;
      query: string;
      tags: string[];
      contentRating: string;
      timeoutSecs: number;
    },
    generation: number,
  ) {
    await enfilerParSource(requete.source, async () => {
      try {
        const frais = await invoke<{ list: Manga[] }>('latest', { ...requete, refresh: true });
        clearHealthFor([requete.source]);
        setHealth(loadHealth());
        const items = frais.list ?? [];
        if (items.length === 0 || catalogueGen.current !== generation) return;
        // Le rafraîchissement ne porte que la **première page** : il ne doit
        // jamais réduire une grille que l'utilisateur a déjà paginée (avant, il
        // la ramenait à 1 page, et « Voir plus » repartait de l'offset stale).
        // On remplace seulement le début du tableau ; les pages suivantes sont
        // recollées, dédoublonnées par `source|url`. Le miroir synchrone suit :
        // une pagination relancée juste après verrait sinon l'ancienne base.
        const suivante = fusionnerPremierePage(latestRef.current, items, mangaKey);
        latestRef.current = suivante;
        setLatest(suivante);
      } catch (e) {
        // La grille garde le cache, mais l'état de santé reflète l'échec de la
        // revalidation réseau au lieu de laisser une date ancienne.
        const raw = String(e);
        if (!challengeUrl(raw)) {
          const code = raw.slice(0, raw.indexOf(':') > 0 ? raw.indexOf(':') : 12);
          noteHealth([requete.source], code, describeError(raw, requete.source, t));
          setHealth(loadHealth());
        }
      }
    });
  }

  /** Lance une recherche globale. L'`id` de passe est généré **ici** et
   *  renvoyé tel quel par Rust : c'est ce qui permet à l'écouteur d'ignorer
   *  les fiches d'une passe que l'utilisateur a remplacée. Sans cet `id`, une
   *  seconde recherche mélangerait les résultats de la première — un mélange
   *  silencieux, puisque rien ne les distinguerait à l'écran. */
  async function lancerRechercheGlobale() {
    if (rechBusy) return;
    const id = `rech-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    rechIdRef.current = id;
    setRechResultats([]);
    setRechResume(null);
    setRechAffiches(RECHERCHE_PAGE);
    setError(null);
    setRechBusy(true);
    // Terme retenu dès le lancement (pas au succès : un terme peut être long
    // à revenir et l'utilisateur le relancerait).
    const terme = rechQuery.trim();
    if (terme.length >= 2) {
      setRechRecents((prec) => {
        const suivant = [terme, ...prec.filter((x) => x !== terme)].slice(0, RECH_RECENTS_MAX);
        try {
          window.localStorage.setItem(RECH_RECENTS_KEY, JSON.stringify(suivant));
        } catch {}
        return suivant;
      });
    }
    // Restriction de langue : le front nomme les sources, Rust garde
    // l'intersection avec celles qu'il interrogerait déjà (donc une source
    // désactivée reste exclue même si elle est nommée).
    const sourcesDemandees =
      rechLang === 'all'
        ? undefined
        : sourcesActives.filter((s) => s.lang === rechLang).map((s) => s.name);
    try {
      const resume = await invoke<ResumeRecherche>('recherche_globale', {
        id,
        query: rechQuery,
        // La classification part exactement comme `latest` l'envoie : la
        // divergence `search` / `latest` sur ce réglage avait déjà coûté une
        // régression (cf. `recherche.rs`). `''` = aucune, jamais un implicite.
        contentRating: rating === 'ALL' ? '' : rating,
        // **`sourcesDemandees`, pas `sources`** : le paramètre Rust est
        // `sources_demandees`, et Tauri ignore silencieusement une clé qui ne
        // correspond à aucun paramètre. Mesuré le 2026-12-19 : avec `sources`,
        // un filtre sur une langue laissait interroger les 272 sources de la
        // liste active, et l'utilisateur voyait des résultats d'autres sources.
        sourcesDemandees: sourcesDemandees,
      });
      // Une passe remplacée pendant l'attente ne doit rien écrire : son
      // résumé appartiendrait à la recherche que l'utilisateur vient de
      // lancer, pas à celle dont il regarde les résultats.
      if (rechIdRef.current !== id) return;
      setRechResume(resume);
    } catch (e) {
      if (rechIdRef.current !== id) return;
      setRechResume(null);
      setError(t('catalogue.recherche.erreur', { raison: String(e) }));
    } finally {
      if (rechIdRef.current === id) setRechBusy(false);
    }
  }

  /** Efface les résultats affichés.
   *
   *  Le ref est remis à zéro **avant** l'état : les lots d'une passe encore en
   *  vol tombent alors dans le vide, au lieu de remplir une grille que
   *  l'utilisateur vient d'effacer. La passe, elle, continue jusqu'à son
   *  prochain lot — Rust l'annulera de toute façon à la prochaine recherche
   *  (`PasseEnCours`). */
  function effacerRecherche() {
    rechIdRef.current = null;
    setRechResultats([]);
    setRechResume(null);
    setRechBusy(false);
    setRechQuery('');
  }

  /** Nom affiché d'une source dont on n'a que le nom (résultats de recherche :
   *  la fiche porte `source`, pas l'objet). Même règle que `nomSource` — une
   *  source scriptée s'affiche par son `displayName`, jamais par `custom:…`. */
  function nomSourceParNom(nom: string): string {
    return sources.find((s) => s.name === nom)?.displayName ?? nom;
  }

  /** Ouvre la fiche d'un résultat de recherche globale.
   *
   *  `loadChapters` résout ensuite la source de la fiche ; la sélection n'est
   *  donc pas ce qui autorise le téléchargement (cf. `sourceDeLaFiche`). */
  function ouvrirResultat(m: Manga) {
    void loadChapters(m);
  }

  function toggleChapter(url: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  }

  /** Charge l'état « lu » de la fiche ouverte.
   *
   *  Séparé du chargement des chapitres, et silencieux en échec : une liste de
   *  lus absente n'empêche pas d'afficher la fiche, elle prive seulement du
   *  marqueur. La garde de génération compare la fiche à celle qui est ouverte
   *  au moment de la réponse : ouvrir une autre série entre-temps ne doit pas
   *  peindre ses chapitres lus sur la nouvelle. */
  function chargerLus(m: Manga, cleFiche: string) {
    void invoke<string[]>('list_read_chapters', { source: m.source, mangaUrl: m.url })
      .then((urls) => {
        if (ficheOuverte.current === cleFiche) setLus(new Set(urls));
      })
      .catch(() => {
        if (ficheOuverte.current === cleFiche) setLus(new Set());
      });
  }

  /** Retient le total de chapitres de la série sur son favori, pour le
   *  compteur « X/Y » de la bibliothèque. Sans effet si elle n'est pas
   *  favorite (le cœur le sait), donc aucun test n'est nécessaire ici. */
  function noterTotalChapitres(m: Manga, total: number) {
    if (total <= 0) return;
    void invoke('note_chapters_total', {
      source: m.source,
      mangaUrl: m.url,
      total,
    }).catch(() => {});
  }

  /** Marque ou démarque un chapitre lu. Optimiste, puis annulé si la base
   *  refuse : l'écran ne doit pas afficher un état que rien n'a enregistré. */
  async function toggleLu(url: string) {
    const m = openManga;
    if (!m) return;
    const cible = !lus.has(url);
    setLus((prev) => {
      const next = new Set(prev);
      if (cible) next.add(url);
      else next.delete(url);
      return next;
    });
    try {
      await invoke('set_chapter_read', {
        source: m.source,
        mangaUrl: m.url,
        chapterUrl: url,
        read: cible,
      });
    } catch (e) {
      setLus((prev) => {
        const next = new Set(prev);
        if (cible) next.delete(url);
        else next.add(url);
        return next;
      });
      setError(t('erreur.chapitre.lu', { raison: String(e) }));
    }
  }

  /** Marque tous les chapitres de la fiche lus, ou aucun. */
  async function marquerToutLu(read: boolean) {
    const m = openManga;
    if (!m || chapters.length === 0) return;
    const avant = lus;
    const urls = chapters.map((c) => c.url);
    setLus(read ? new Set(urls) : new Set());
    try {
      await invoke('mark_chapters_read', {
        source: m.source,
        mangaUrl: m.url,
        chapterUrls: urls,
        read,
      });
    } catch (e) {
      setLus(avant);
      setError(t('erreur.chapitre.lu', { raison: String(e) }));
    }
  }

  /** Sélection en masse. Cocher 286 chapitres un par un n'est pas tenable :
   *  on propose « les N derniers », « les N premiers », « tout » et « aucun ».
   *  `pool` = les chapitres correspondant au filtre, donc « Tout » ne prend que
   *  ce que la recherche a gardé.
   *  « N derniers » sur une série de 286 alors que 100 cellules sont affichées
   *  cocherait des chapitres invisibles (constaté) : on déplie alors la grille
   *  jusqu'à la fin pour que la sélection soit visible. */
  function pickChapters(howMany: 'last' | 'first' | 'all' | 'none') {
    const pool = filteredChapters;
    const n = Math.min(pool.length, Math.max(1, Math.round(Number(pickCount) || 1)));
    if (howMany === 'last') {
      if (pool.length > chapterLimit) setChapterLimit(pool.length);
      // Amène la sélection dans le champ de vision : sans ça, on clique
      // « N derniers » et la grille affichée reste le début de la série,
      // les cases cochées sont 250 lignes plus bas.
      setReveal((v) => v + 1);
    }
    setChecked((prev) => {
      const next = new Set(prev);
      if (howMany === 'none') {
        pool.forEach((c) => next.delete(c.url));
        return next;
      }
      if (howMany === 'all') {
        pool.forEach((c) => next.add(c.url));
        return next;
      }
      const slice = howMany === 'last' ? pool.slice(-n) : pool.slice(0, n);
      slice.forEach((c) => next.add(c.url));
      return next;
    });
  }

  async function fetchOneChapter(
    source: string,
    manga: Manga,
    chapter: Chapter,
    totalChapters: number,
  ): Promise<string> {
    const title = chapterLabel(chapter);
    setProgressParSource((prev) => {
      const next = new Map(prev);
      next.set(source, { source, chapter: title, page: 0, total: 0, done: false, error: null });
      return next;
    });
    return invoke<string>('download_chapter', {
      source,
      mangaUrl: manga.url,
      mangaTitle: manga.title,
      coverUrl: manga.coverUrl ?? null,
      totalChapters,
      chapterUrl: chapter.url,
      chapterTitle: title,
    });
  }

  // Compte un chapitre terminé pour le lot en cours. Ne fait rien pour un
  // téléchargement unitaire : `lotActif` n'est vrai que pendant un lot.
  function compterLot(echec: boolean) {
    if (!lotActif.current) return;
    lotBilan.current.done += 1;
    if (echec) lotBilan.current.failed += 1;
    setLotChapitres((prev) =>
      prev ? { ...prev, done: prev.done + 1, failed: prev.failed + (echec ? 1 : 0) } : prev,
    );
  }

  // Execution reelle d'un telechargement (un chapitre). Pose le verrou,
  // invoque le moteur, puis libere et passe au suivant dans la file.
  async function runDownload(c: Chapter) {
    const manga = openManga;
    const source = sourceDeLaFiche(manga);
    if (!manga || !source) return;
    downloadingRef.current = true;
    setDownloading(true);
    setError(null);
    try {
      const file = await fetchOneChapter(source, manga, c, chapters.length);
      compterLot(false);
      // Un toast par chapitre inondait l'écran sur un lot de 45 : pendant un
      // lot, le bilan part une seule fois, à la fin de la file (dans le
      // `finally`), et la progression vit dans la barre du lot.
      if (!lotActif.current) {
        ajouterToast({
          texte: t('notice.telecharge', { f: cheminLisible(file) }),
          kind: 'download',
          titre: t('toast.telechargement.termine.titre'),
          description: manga.title,
          coverToken: manga.coverToken,
          actionLabel: t('toast.action.ouvrir.telechargements'),
          onAction: () => goTab('downloads'),
        }, 6000);
      }
      refreshDownloads();
    } catch (e) {
      compterLot(true);
      setError(t('erreur.telechargement', { raison: String(e) }));
    } finally {
      downloadingRef.current = false;
      setDownloading(false);
      setProgressParSource((prev) => {
        const next = new Map(prev);
        next.delete(source);
        return next;
      });
      const suivant = downloadQueueRef.current.shift();
      if (suivant) {
        setQueueCount(downloadQueueRef.current.length);
        void runDownload(suivant);
      } else {
        setQueueCount(0);
        // Fin de la file : c'est ici que le lot se termine, pas dans la boucle
        // qui l'a lancé (elle n'a fait qu'empiler les chapitres).
        if (lotActif.current) {
          const { done, failed } = lotBilan.current;
          ajouterToast({
            texte: failed > 0
              ? t('notice.lot.echecs', { n: done, e: failed })
              : t('notice.lot', { n: done }),
            kind: failed > 0 ? 'error' : 'download',
            titre: failed > 0 ? t('toast.telechargement.erreur.titre') : t('toast.telechargement.termine.titre'),
            description: failed > 0
              ? t('notice.lot.echecs', { n: done, e: failed })
              : t('notice.lot', { n: done }),
            coverToken: manga?.coverToken,
            actionLabel: t('toast.action.ouvrir.telechargements'),
            onAction: () => goTab('downloads'),
          }, 7000);
        }
        lotActif.current = false;
      }
    }
  }

  // Point d'entree : si un telechargement est deja en cours, le chapitre est
  // mis en file (pas d'echec silencieux « deja en cours ») ; sinon il demarre.
  // `depuisLot` : appelé par « Télécharger la sélection », le lot en cours ne
  // doit pas être effacé.
  async function downloadChapter(c: Chapter, depuisLot = false) {
    if (!sourceDeLaFiche(openManga)) return;
    if (!depuisLot) {
      lotActif.current = false;
      setLotChapitres(null);
    }
    if (downloadingRef.current) {
      downloadQueueRef.current.push(c);
      setQueueCount(downloadQueueRef.current.length);
      setNotice(t('notice.telechargement.file', { chapitre: chapterLabel(c), n: downloadQueueRef.current.length }));
      return;
    }
    void runDownload(c);
  }
  async function downloadSelected() {
    const targets = chapters.filter((c) => checked.has(c.url));
    const manga = openManga;
    const source = sourceDeLaFiche(manga);
    if (!manga || !source || targets.length === 0) return;
    // Le lot se compte en chapitres : c'est ce que l'utilisateur a demandé,
    // et la page d'un chapitre ne dit rien des 44 autres.
    lotActif.current = true;
    lotBilan.current = { done: 0, failed: 0 };
    setLotChapitres({
      source,
      url: manga.url,
      total: targets.length,
      done: 0,
      failed: 0,
    });
    for (const c of targets) {
      await downloadChapter(c, true);
    }
  }

  // ---------- Sélection multiple + file de téléchargement ----------

  // ---------- Infobulle de survol des cartes ----------

  function annulerInfobulle() {
    if (minuteurInfobulle.current !== null) {
      window.clearTimeout(minuteurInfobulle.current);
      minuteurInfobulle.current = null;
    }
  }

  function fermerInfobulle() {
    annulerInfobulle();
    setSurvolCarte(null);
  }

  /** Complète la carte par `details` si elle n'a ni résumé ni genres. */
  function enrichirSurvol(m: Manga, cle: string) {
    if (survolTentes.current.has(cle)) return;
    if (!besoinDetailsSurvol(m)) return;
    survolTentes.current.add(cle);
    void invoke<{ manga: Manga }>('details', {
      source: m.source,
      mangaUrl: m.url,
      mangaTitle: m.title,
    })
      .then((r) => {
        if (!r.manga) return;
        const fusion: Manga = fusionnerMangaSurvol(m, r.manga);
        survolDetails.current.set(cle, fusion);
        // Si le pointeur est encore sur cette carte, l'infobulle se complète
        // en place ; sinon le résultat reste en cache pour le prochain survol.
        setSurvolCarte((s) =>
          s && `${s.manga.source}|${s.manga.url}` === cle ? { ...s, manga: fusion } : s,
        );
      })
      .catch(() => {});
  }

  function entrerSurvol(m: Manga, el: HTMLElement) {
    annulerInfobulle();
    const cle = `${m.source}|${m.url}`;
    const dejaConnue = survolDetails.current.get(cle);
    minuteurInfobulle.current = window.setTimeout(() => {
      minuteurInfobulle.current = null;
      // La carte a pu disparaître entre le survol et le délai (recherche,
      // changement de source) : ne pas ouvrir une infobulle sans ancre.
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect();
      setSurvolCarte({
        manga: dejaConnue ?? m,
        ancre: {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        },
      });
      enrichirSurvol(m, cle);
    }, DELAI_INFOBULLE_MS);
  }

  function mangaKey(m: Manga) {
    return `${m.source}|${m.url}`;
  }

  function togglePick(m: Manga) {
    // Débloqué pendant une file en cours : cocher n'écrit rien sur le disque,
    // et le bouton « Ajouter à la file » en a besoin (voir `startQueue`).
    setPicked((prev) => {
      const next = new Set(prev);
      const key = mangaKey(m);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function leaveSelectMode() {
    setSelectMode(false);
    setPicked(new Set());
  }

  /** Télécharge tous les chapitres de chaque webtoon de `targets`, en
   *  ignorant ce qui est déjà sur le disque. Annulable, et la file est
   *  persistée : si l'app s'arrête, il reste à la reprise.
   *
   *  **Deux webtoons en parallèle au maximum, et jamais deux de la même
   *  source.** Les chapitres D'UN webtoon restent séquentiels — même source,
   *  donc même `Mutex` dans le moteur, aucun gain à les mêler. Par contre deux
   *  webtoons de sources différentes ont chacune leur instance de parser, et le
   *  verrou global de Rust a été retiré pour leur permettre de se chevaucher.
   *  Mesuré : le téléchargement était strictement séquentiel (un chapitre à la
   *  fois, une page toutes les ~2 s selon la source). */
  async function runQueue(targets: Manga[]) {
    if (targets.length === 0) return;

    // Une file en cours n'est plus un mur : la demande s'ajoute à la fin de la
    // file vivante. Sauvegardée de suite : même coupure de l'app, rien n'est perdu.
    if (queueRunning) {
      fileSupplementaire.current.push(...targets);
      saveQueue([...(loadSavedQueue()?.items ?? []), ...targets]);
      setQueue((prev) => [
        ...prev,
        ...targets.map((m) => ({
          key: mangaKey(m),
          title: m.title,
          source: m.source,
          total: 0,
          done: 0,
          skipped: 0,
          failed: 0,
          state: 'attente' as const,
        })),
      ]);
      return;
    }

    cancelQueue.current = false;
    setQueueRunning(true);
    // **On quitte le mode sélection au lancement.** Avant, il restait actif :
    // les cartes restaient « cochables »… mais `togglePick` no-opait pendant
    // la file, donc chaque clic paraissait mort — impossible d'ouvrir un
    // webtoon pour le lire, de la relance du téléchargement à sa fin.
    leaveSelectMode();
    setError(null);
    const pending = [...targets];
    saveQueue(pending);
    setQueue(
      targets.map((m) => ({
        key: mangaKey(m),
        title: m.title,
        source: m.source,
        total: 0,
        done: 0,
        skipped: 0,
        failed: 0,
        state: 'attente' as const,
      })),
    );

    /** Télécharge les chapitres absents d'un webtoon, dans l'ordre.
     *  Chapitres **séquentiels** : même source = même `Mutex` moteur. */
    async function telechargerWebtoon(m: Manga) {
      const key = mangaKey(m);
      const patch = (changes: Partial<QueueItem>) =>
        setQueue((prev) => prev.map((q) => (q.key === key ? { ...q, ...changes } : q)));

      if (cancelQueue.current) {
        patch({ state: 'pause' });
        return;
      }
      patch({ state: 'téléchargement', current: t('telechargements.etape.liste') });

      let list: Chapter[] = [];
      try {
        const r = await invoke<{ chapters: Chapter[] }>('chapters', {
          source: m.source,
          mangaUrl: m.url,
          mangaTitle: m.title,
        });
        list = r.chapters ?? [];
      } catch (e) {
        patch({ state: 'erreur', current: '', raison: describeError(String(e), m.source, t) });
        return;
      }

      let todo: Chapter[] = list;
      try {
        patch({ current: t('telechargements.etape.fichiers') });
        await invoke('clean_partials', { source: m.source, title: m.title });
        const missingUrls = await invoke<string[]>('missing_chapters', {
          source: m.source,
          title: m.title,
          urls: list.map((c) => c.url),
          titles: list.map((c) => chapterLabel(c)),
        });
        const missing = new Set(missingUrls);
        todo = list.filter((c) => missing.has(c.url));
      } catch {
        todo = list;
      }
      const skipped = list.length - todo.length;
      // Le total n'est posé qu'une fois tout connu : tant qu'il vaut 0, la ligne
      // affiche l'étape en cours au lieu d'un compteur vide.
      patch({ total: list.length, skipped, current: '' });

      // Le chapitre en cours de lecture passe devant : c'est celui qu'on veut
      // ouvrir, pas le plus récent de la source. Mesuré le 2026-11-02 — sur un
      // webtoon de 121 chapitres, le chapitre lu arrivait après des dizaines
      // d'autres. `derniere_lecture` est local (SQLite) : une requête, pas un
      // aller-retour moteur, et un échec retombe sur l'ordre de la source.
      try {
        const reprise = await invoke<Progression | null>('derniere_lecture', {
          source: m.source,
          mangaUrl: m.url,
        });
        if (reprise?.chapter_url) {
          todo = prioriserChapitreEnCours(todo, reprise.chapter_url);
        }
      } catch {
        // silencieux : la priorité est un confort, pas une condition
      }

      let done = 0;
      let failed = 0;
      // Pourquoi le dernier échec, et sur quel chapitre : voir `QueueItem.raison`.
      let derniereRaison = '';
      let chapitreEnEchec = '';
      for (const c of todo) {
        if (cancelQueue.current) {
          patch({ done, failed, state: 'pause' });
          break;
        }
        try {
          await fetchOneChapter(m.source, m, c, list.length);
          done += 1;
        } catch (e) {
          failed += 1;
          // La cause est conservée, et **le chapitre nommé** : un message qui ne
          // dit pas lequel des 40 a échoué oblige à les rejouer tous.
          derniereRaison = String(e);
          chapitreEnEchec = chapterLabel(c);
        }
        patch({ done, failed, current: chapterLabel(c) });
        // La carte du webtoon sur l'écran Téléchargements suit chaque chapitre
        // écrit, pas seulement la fin de la file : pendant une file de 45
        // chapitres, la liste restait figée des minutes et semblait ne rien
        // télécharger. Sans squelette (cf. `refreshDownloads`).
        refreshDownloads();
      }
      patch({
        done,
        skipped,
        failed,
        state: cancelQueue.current ? 'pause' : failed > 0 ? 'erreur' : 'terminé',
        // Le message n'est posé qu'en cas d'échec : un `raison: undefined` sur
        // un téléchargement réussi ferait afficher « Téléchargement : undefined ».
        ...(failed > 0 && derniereRaison
          ? {
              raison: chapitreEnEchec
                ? t('erreur.telechargement.chapitre', {
                    chapitre: chapitreEnEchec,
                    raison: derniereRaison,
                  })
                : t('erreur.telechargement', { raison: derniereRaison }),
            }
          : {}),
      });

      if (!cancelQueue.current) {
        const at = pending.findIndex((x) => mangaKey(x) === key);
        if (at >= 0) pending.splice(at, 1);
        saveQueue(pending);
      }
    }

    // Boucle de remplissage : tant qu'il reste des cibles et que les slots
    // libres sont distincts en source.
    const restants = [...targets];
    const enCours = new Map<string, { source: string; p: Promise<void> }>();
    while (
      restants.length > 0 ||
      enCours.size > 0 ||
      fileSupplementaire.current.length > 0
    ) {
      // Cibles ajoutées pendant l'exécution : elles entrent ici, au tour
      // suivant, exactement comme si elles avaient été cochées avant le
      // lancement. Sauvegardées de suite (coupure d'app = rien perdu).
      if (fileSupplementaire.current.length > 0) {
        restants.push(...fileSupplementaire.current);
        pending.push(...fileSupplementaire.current);
        saveQueue(pending);
        fileSupplementaire.current = [];
      }
      if (!cancelQueue.current) {
        for (let i = 0; i < restants.length && enCours.size < 2; i++) {
          const sourceEnCours = new Set([...enCours.values()].map((e) => e.source));
          if (sourceEnCours.has(restants[i].source)) continue;
          const m = restants.splice(i, 1)[0];
          i--;
          const p = telechargerWebtoon(m).finally(() => {
            enCours.delete(mangaKey(m));
          });
          enCours.set(mangaKey(m), { source: m.source, p });
        }
      }
      if (enCours.size === 0) break; // plus rien à lancer et rien à attendre
      await Promise.race([...enCours.values()].map((e) => e.p));
    }

    // Cibles arrivées pendant la clôture (course fine entre la garde
    // `queueRunning` et la sortie de boucle) : elles sont remises dans la
    // sauvegarde — la fenêtre « file interrompue » les retrouve au réveil.
    if (fileSupplementaire.current.length > 0 && !cancelQueue.current) {
      pending.push(...fileSupplementaire.current);
      saveQueue(pending);
      fileSupplementaire.current = [];
    }
    if (cancelQueue.current) {
      setQueue((prev) =>
        prev.map((q) =>
          q.state === 'attente' || q.state === 'téléchargement'
            ? { ...q, state: 'pause' as const }
            : q,
        ),
      );
      saveQueue(pending);
    }
    setQueueRunning(false);
    setProgressParSource(new Map());
    refreshDownloads();
    setTab('downloads');
  }

  function startQueue() {
    if (!selected) return;
    void runQueue(latest.filter((m) => picked.has(mangaKey(m))));
  }

  function resumeQueue() {
    const saved = loadSavedQueue();
    if (saved) void runQueue(saved.items);
  }

  /** Reprend un webtoon précis déjà entamé : on ne retélécharge que les
   *  chapitres absents (la commande `missing_chapters` fait la différence). */
  async function resumeManga(item: LibraryItem) {
    // Reprendre un webtoon entamé pendant une file : comme toute autre cible,
    // la demande s'ajoute à la file vivante (voir `runQueue`).
    await runQueue([
      { url: item.url, title: item.title, source: item.source, coverUrl: item.coverUrl ?? null },
    ]);
  }

  function forgetQueue() {
    window.localStorage.removeItem(QUEUE_KEY);
    setQueue([]);
  }

  // ---------- Dossier de téléchargement ----------

  async function refreshDossier() {
    try {
      setDossierTelechargements(await invoke('get_downloads_dir'));
    } catch (e) {
      setError(t('telechargements.dossier.erreur', { raison: String(e) }));
    }
  }

  /** Ouvre le sélecteur natif, puis fait valider le dossier par Rust.
   *
   *  Le dialogue ne fait que choisir un chemin : c'est Rust qui décide s'il est
   *  utilisable (existe, accessible en écriture) et qui l'enregistre. Un
   *  dialogue qui accepte n'importe quoi serait une invitation à casser tous
   *  les téléchargements. */
  async function parcourirDossier() {
    try {
      const choisi = await open({ directory: true, multiple: false, title: t('telechargements.dossier.parcourir') });
      if (typeof choisi !== 'string') return; // annulé
      setDossierTelechargements(await invoke('set_downloads_dir', { chemin: choisi }));
      setNotice(t('telechargements.dossier.change'));
      await refreshDownloads();
    } catch (e) {
      setError(t('telechargements.dossier.erreur', { raison: String(e) }));
    }
  }

  async function restaurerDossier() {
    try {
      const chemin = await invoke<string>('reset_downloads_dir');
      await refreshDossier();
      setNotice(t('telechargements.dossier.retour', { chemin }));
      await refreshDownloads();
    } catch (e) {
      setError(t('telechargements.dossier.erreur', { raison: String(e) }));
    }
  }

  // ---------- Sauvegarde de la bibliothèque ----------

  /** Écrit la bibliothèque dans un fichier JSON choisi par l'utilisateur.
   *  Le dialogue est ouvert par Rust : le chemin ne traverse jamais l'IPC
   *  (même raison que l'import d'une source personnalisée). */
  async function exporterSauvegarde() {
    try {
      const r = await invoke<RapportSauvegarde | null>('exporter_sauvegarde');
      if (!r) return; // dialogue annulé : rien à dire, rien à faire
      // Valeurs nommées une à une : la porte i18n vérifie les placeholders,
      // et un objet passé entier lui cache quels champs les portent.
      setNotice(
        t('sauvegarde.export.ok', {
          chemin: cheminLisible(r.chemin),
          favoris: r.favoris,
          historique: r.historique,
          signets: r.signets,
          categories: r.categories,
        }),
      );
    } catch (e) {
      setError(t('sauvegarde.erreur', { raison: String(e) }));
    }
  }

  /** Fusionne un fichier de sauvegarde dans la bibliothèque. La fusion ne
   *  supprime jamais rien (côté Rust) ; ici, on relit les listes de l'accueil
   *  pour que ce qui revient apparaisse sans changer d'onglet. */
  async function importerSauvegarde() {
    try {
      const r = await invoke<RapportSauvegarde | null>('importer_sauvegarde');
      if (!r) return; // dialogue annulé
      setNotice(
        t('sauvegarde.import.ok', {
          chemin: cheminLisible(r.chemin),
          favoris: r.favoris,
          historique: r.historique,
          signets: r.signets,
          categories: r.categories,
        }),
      );
      await Promise.allSettled([refreshShelf(), refreshSignets(), refreshDownloads()]);
    } catch (e) {
      setError(t('sauvegarde.erreur', { raison: String(e) }));
    }
  }

  async function removeDownload(item: LibraryItem) {
    try {
      const n = await invoke<number>('remove_download', {
        source: item.source,
        title: item.title,
      });
      setNotice(`${item.title} : ${n} chapitre(s) supprimé(s).`);
      refreshDownloads();
    } catch (e) {
      setError(t('erreur.suppression', { raison: String(e) }));
    }
  }

  /** Prépare la suppression du chapitre lu jusqu'au bout (confirmation).
   *
   *  On relit la position au moment du clic : `progression` ne décrit que la
   *  fiche ouverte, pas chaque webtoon de la liste. Un webtoon sans chapitre
   *  terminé ne fait rien et le dit — la suppression est irréversible, donc on
   *  ne devine jamais.
   */
  async function preparerNettoyage(item: LibraryItem) {
    try {
      const position = await invoke<PositionLecture | null>('derniere_lecture', {
        source: item.source,
        mangaUrl: item.url,
      });
      const chapitre = chapitreLu(item.chapters, position);
      if (!chapitre) {
        setNotice(t('telechargements.nettoyage.aucun'));
        return;
      }
      setNettoyage({ item, fichier: chapitre.file, chapitre: chapitre.title });
    } catch (e) {
      setError(describeError(String(e), item.source, t));
    }
  }

  async function confirmerNettoyage() {
    if (!nettoyage) return;
    const { item, fichier } = nettoyage;
    setNettoyage(null);
    try {
      await invoke<number>('remove_chapters', {
        source: item.source,
        title: item.title,
        files: [fichier],
      });
      setNotice(t('telechargements.nettoyage.ok'));
      refreshDownloads();
    } catch (e) {
      setError(describeError(String(e), item.source, t));
    }
  }

  // Vide la liste : la bibliothèque est le dossier de téléchargements, donc
  // chaque entrée part avec son dossier. `remove_download` est appelé une fois
  // par webtoon — la commande existante, déjà confinée et testée — plutôt
  // qu'une commande « tout supprimer » qui devrait refaire ce confinement.
  // Un échec sur un dossier ne doit pas interrompre les suivants : le bilan
  // nomme ceux qui restent, et la liste est relue quoi qu'il arrive.
  async function removeAllDownloads() {
    let supprimes = 0;
    let echecs = 0;
    let premiereErreur = '';
    setViderEnCours(true);
    try {
      for (const item of library) {
        try {
          await invoke<number>('remove_download', {
            source: item.source,
            title: item.title,
          });
          supprimes += 1;
        } catch (e) {
          echecs += 1;
          if (!premiereErreur) premiereErreur = String(e);
        }
      }
    } finally {
      setViderEnCours(false);
    }
    refreshDownloads();
    if (echecs > 0) {
      setError(
        t('telechargements.vider.partiel', {
          n: echecs,
          s: echecs > 1 ? 's' : '',
          raison: premiereErreur,
        }),
      );
    } else {
      setNotice(
        t('telechargements.vider.fait', {
          n: supprimes,
          s: supprimes > 1 ? 's' : '',
        }),
      );
    }
  }

  function cancelQueueNow() {
    cancelQueue.current = true;
  }

  /** Tâche 0.11 : ouvre la fenêtre de résolution anti-bot. */
  async function startChallenge() {
    if (!challenge || !selected) return;
    setChallengeBusy(true);
    // **Pas de `setError(null)` ici.** Mesuré le 2026-10-11 sur HENTAIZONE :
    // le bandeau ne s'affiche que si `error` est non nul, donc l'effacer au
    // moment d'ouvrir la fenêtre faisait disparaître le bandeau — donc aussi
    // le bouton « C'est fait, réessayer », qui est le seul secours quand la
    // détection automatique ne se déclenche pas. La fenêtre s'ouvrait, et
    // l'utilisateur n'avait plus rien à cliquer.
    try {
      await invoke('open_challenge', {
      source: selected.name,
      url: challenge,
      hoteImage: null,
    });
    } catch (e) {
      const detail = String(e);
      setError(
        detail.includes('CHALLENGE_DOMAIN_UNAVAILABLE')
          ? t('challenge.domaine.indisponible')
          : `Fenêtre de vérification impossible : ${detail}`,
      );
    } finally {
      setChallengeBusy(false);
    }
  }

  /** Après résolution : pousse les cookies au moteur et rejoue la requête.
   *
   *  **Ne pas effacer `challenge` avant le résultat.** Mesuré le 2026-10-09 :
   *  un `setError(null)` en tête faisait disparaître le bandeau pendant
   *  l'appel, et surtout, si `solve_challenge` échouait ensuite, le `catch`
   *  posait une erreur **sans** remettre `challenge` — donc l'écran basculait
   *  sur « Réessayer » et le bouton de vérification disparaissait. Symptôme vu :
   *  « après avoir fermé la fenêtre, plus rien, même pas le bouton ».
   *
   *  Ici on garde `challenge` pendant toute l'opération, et on ne le vide qu'en
   *  cas de succès. Un échec laisse donc les trois boutons disponibles.
   */
  async function applyChallenge() {
    if (!challenge || !selected) return;
    const url = challenge;
    setChallengeBusy(true);
    try {
      const n = await invoke<number>('solve_challenge', {
        source: selected.name,
        url,
      });
      setNotice(t('libelle.verification.cookies', { n, source: nomSource(selected) }));
      setChallenge(null);
      setError(null);
      await loadSource(selected, 0);
    } catch (e) {
      // L'échec est souvent « la fenêtre est fermée » : dans ce cas les cookies
      // sont illisibles, et c'est justement le moment de proposer de rouvrir la
      // fenêtre plutôt que d'abandonner.
      const msg = String(e);
      setError(
        /fenêtre de vérification est fermée/.test(msg)
          ? t('libelle.verification.fenetre.fermee')
          : `${t('libelle.verification.non.appliquee')} ${msg}`,
      );
    } finally {
      setChallengeBusy(false);
    }
  }

  async function cancelChallenge() {
    if (!selected) return;
    // **L'ordre compte.** Mesuré le 2026-10-09 (audit) : `setChallenge(null)`
    // venait AVANT l'appel, et le `catch(() => {})` avalait l'erreur. Si
    // `cancel_challenge` échouait, l'écran affichait « annulé » alors que la
    // fenêtre de vérification restait ouverte — et cette fenêtre n'a pas
    // d'icône de zone, donc l'utilisateur ne pouvait plus la ramener.
    //
    // On ferme d'abord, et on ne nettoie l'état qu'en cas de succès. L'erreur
    // est dite : `cancel_challenge` peut rendre `Ok(())` même sans fenêtre
    // (elle fait `if let Some(w) = w.close()`), donc un échec ici est réel.
    try {
      await invoke('cancel_challenge', { source: selected.name });
      setChallenge(null);
    } catch (e) {
      setError(t('libelle.verification.annulation', { raison: String(e) }));
    }
  }

  /** L'utilisateur a confirmé dans la fenêtre du site : on transmet les
   *  cookies au moteur. Le chapitre reste absent, donc il sera retéléchargé. */
  async function applyVerif() {
    if (!verif) return;
    setChallengeBusy(true);
    setError(null);
    try {
      const n = await invoke<number>('solve_challenge', {
        source: verif.source,
        url: verif.url,
      });
      if (n === 0) {
        setError(t('telechargements.verification.aucun.cookie'));
      } else {
        setNotice(t('telechargements.verification.cookies', { n, source: verif.source }));
        setVerif(null);
      }
    } catch (e) {
      setError(t('telechargements.verification.erreur', { detail: String(e) }));
    } finally {
      setChallengeBusy(false);
    }
  }

  async function cancelVerif() {
    if (!verif) return;
    setVerif(null);
    await invoke('cancel_challenge', { source: verif.source }).catch(() => {});
  }

  function backToSource() {
    const source = selected;
    setOpenManga(null);
    ficheOuverte.current = null;
    setChapters([]);
    setChapterLimit(CHAPTER_PAGE);
    setChapterQuery('');
    // La fiche s'ouvre aussi sans passer par la grille de sa source (accueil,
    // Mes Lectures, découverte) : sans ce chargement, « retour à la source »
    // affichait une page vide (signalé le 2026-12-19). Une grille déjà chargée
    // pour cette source n'est pas redemandée — mais une grille **vide** ne
    // compte pas comme chargée : un échec réseau laisse le marqueur posé et la
    // liste vide, et croire l'inverse afficherait un écran sans webtoon.
    if (source && (grilleSource.current !== source.name || latest.length === 0)) {
      void loadSource(source);
    }
  }

  function backToCatalog() {
    setSelected(null);
    setLatest([]);
    latestRef.current = [];
    // Le marqueur de grille chargée suit la liste : la laisser à l'ancien nom
    // ferait croire à `backToSource` que la grille est encore là alors qu'elle
    // vient d'être vidée (mesuré le 2026-12-19 : retour à la source → 0 webtoon).
    grilleSource.current = null;
    setOpenManga(null);
    ficheOuverte.current = null;
    setChapters([]);
    setChapterLimit(CHAPTER_PAGE);
    setChapterQuery('');
  }

  function savePageSize(value: number) {
    setPageSize(value);
    window.localStorage.setItem(PAGE_KEY, String(value));
  }

  function toggleSourceEnabled(name: string) {
    const current = enabled ?? sources.map((s) => s.name);
    const next = current.includes(name) ? current.filter((n) => n !== name) : [...current, name];
    setEnabled(next);
    window.localStorage.setItem(SOURCES_KEY, JSON.stringify(next));
  }

  /** Bascule une source dans le tirage de la découverte de l'accueil
   *  (panneau réglages). Écrit `ACCUEIL_SOURCES_KEY` — **ne pas confondre** avec
   *  `SOURCES_KEY`, la liste blanche du catalogue (même famille de clé, autre
   *  usage). Le stockage est tolérant à l'échec : un réglage d'affichage ne
   *  doit pas casser l'écran. */
  function basculerSourceAccueil(nom: string) {
    const actuelles = sourcesAccueil === null ? sources.map((s) => s.name) : sourcesAccueil;
    const suivantes = actuelles.includes(nom)
      ? actuelles.filter((n) => n !== nom)
      : [...actuelles, nom];
    setSourcesAccueil(suivantes);
    try {
      window.localStorage.setItem(ACCUEIL_SOURCES_KEY, JSON.stringify(suivantes));
    } catch {}
  }

  /** « Tout réactiver » : plus de sélection = toutes les sources (`null`). */
  function reinitialiserSourcesAccueil() {
    setSourcesAccueil(null);
    try {
      window.localStorage.removeItem(ACCUEIL_SOURCES_KEY);
    } catch {}
  }

  /** « Tout désactiver » : une sélection vide, écrite comme telle. `null`
   *  signifierait « toutes », d'où le tableau vide explicite. */
  function desactiverToutesSourcesAccueil() {
    setSourcesAccueil([]);
    try {
      window.localStorage.setItem(ACCUEIL_SOURCES_KEY, JSON.stringify([]));
    } catch {}
  }

  // ---------- Lecteur (0.10) ----------

/** URL d'une page du lecteur, via le protocole local.
 *
 *  `reprise` est un **cache-buster** et il n'est pas décoratif. Le 2026-10-13 :
 *  quand une image est bloquée par une vérification Cloudflare, le cœur répond
 *  404 à la requête de la webview, et le navigateur **retient ce 404**. Une
 *  fois la vérification résolue, relancer la lecture sans changer l'URL
 *  redonnait donc l'échec mis en cache — le lecteur restait noir alors que la
 *  source était débloquée. Le paramètre ne change donc que lorsque le lecteur
 *  a été explicitement relancé, et jamais à chaque rendu.
 */
function pageSrc(token: string, reprise: number) {
  // Sous Windows, le protocole enregistré s'atteint par ce nom d'hôte.
  return reprise > 0
    ? `http://tatami.localhost/page/${token}?r=${reprise}`
    : `http://tatami.localhost/page/${token}`;
}

/**
 * Transforme une entrée d'historique en `Manga` exploitable par `loadChapters`.
 *
 * Partagé par la reprise de lecture et par le clic sur la carte : les deux ont
 * besoin des mêmes champs, et une reconstruction dans chaque sens divergenceait
 * déjà par le passé.
 */
function mangaDepuisHistorique(h: HistoryItem): Manga {
  return {
    url: h.manga_url,
    title: h.title,
    source: h.source,
    coverUrl: h.cover_url,
    coverToken: h.cover_token,
    contentRating: h.content_rating,
  };
}

/** Un favori se comporte comme un manga : même source, même URL, même
 *  couverture (le jeton, jamais l'URL distante). */
function mangaDepuisFavori(f: Favorite): Manga {
  return {
    url: f.manga_url,
    title: f.title,
    source: f.source,
    coverUrl: f.cover_url,
    coverToken: f.cover_token,
    contentRating: f.content_rating,
  };
}

async function openReader(c: Chapter) {
  return openReaderAt(c, 0);
}

/** Ouvre un chapitre à une page donnée. `sourceName` permet la reprise depuis
 *  l'accueil, où aucune source n'est sélectionnée.
 *
 *  **Un chapitre téléchargé se lit DANS son fichier, sans le moteur et sans
 *  réseau** (tâche 2.3). Avant, le lecteur passait toujours par le moteur : un
 *  `.cbz` écrit par Tatami était donc illisible par Tatami, et le seul moyen de
 *  le lire était d'ouvrir un autre logiciel. On demande donc le local d'abord,
 *  et on ne retombe sur la source que si le fichier est absent.
 */
/**
 * Remet à zéro l'état du lecteur pour un **nouveau chapitre**.
 *
 * Les cinq valeurs partent ensemble parce qu'elles sont toutes indexées par
 * numéro de page du chapitre **précédent** :
 *
 * - `pagesEnErreur` : sinon les index indisponibles de l'ancien chapitre
 *   s'afficheraient sur le suivant, qui peut être intact (mesuré : ch.3 =
 *   0/8 servies, ch.1 = 7/8 — l'inverse existe aussi).
 * - `dimsPages` : une page de 1 200 px dupliquée sur un chapitre dont la vraie
 *   page fait 500 px donne une bande 2,4× trop haute.
 * - `pagesDecodees` : idem, le décodage déjà annoncé ne l'est plus.
 * - `admis` : le quota est une file de **ce** chapitre ; celui du précédent
 *   affiche une bande sans `src`.
 * - `aPositionner` : la position à prendre appartient au chapitre qui s'ouvre.
 *
 * `nbPages` et `position` sont des **paramètres**, pas une lecture de l'état :
 * au moment de l'appel, `reader` porte encore l'ancien chapitre.
 *
 * **Pourquoi une seule fonction.** Les deux chemins qui posent un lecteur
 * (`openReaderAt` et `openLocalChapter`) dupliquaient ces cinq lignes, et la
 * copie en avait perdu cinq : lire un `.cbz` depuis Téléchargements après un
 * chapitre en ligne héritait de ses dimensions et de son quota. Une fonction
 * partagée ne peut plus diverger — et `pnpm lecteur:check` vérifie qu'un
 * troisième chemin l'appellerait bien.
 */
function preparerLecture(nbPages: number, position: number) {
  setChargementSecondes(0);
  setPagesEnErreur(new Set());
  setDimsPages({});
  setPagesDecodees(new Set());
  // **L'état de défilement appartient au chapitre qui s'ouvre.** Mesuré le
  // 2026-10-23 (reprise d'un webtoon depuis l'accueil) : `scrollY` survivait à
  // la fermeture du lecteur avec la valeur de la session précédente
  // (~12 000 px). La fenêtre se calculait donc autour de la page 12-18, alors
  // que `admis` contenait les pages 0-5 — intersection **vide**, aucun `src`,
  // 0 requête, écran figé en haut pendant toute l'observation : le compteur
  // disait « 13 / 19 », l'écran montrait le haut d'une bande vide. Le
  // positionnement de reprise (plus bas) remet `scrollY` à la bonne valeur,
  // mais seulement quand la bande devient virtualisable — trop tard pour la
  // première fenêtre. Remettre à zéro ici couvre tous les chemins d'ouverture.
  dernierScroll.current = 0;
  setScrollY(0);
  // Les premières pages sont admises d'emblée : le quota est une **file**, pas
  // une privation — sans cela le lecteur attendrait le premier crédit, et aucun
  // téléchargement en cours ne pourrait le libérer.
  setAdmis(Array.from({ length: Math.min(FENETRE_TELECHARGEMENT, nbPages) }, (_, k) => k));
  aPositionner.current = position;
}

/**
 * Charge, en arrière-plan, la liste des chapitres du webtoon **lu**.
 *
 * Deux chemins posent un lecteur sans passer par une fiche : la vue
 * Téléchargements (`openLocalChapter`) et un chapitre ouvert depuis le lecteur
 * lui-même. Tant que `chapters` ne décrit pas ce webtoon, le sélecteur de
 * chapitre (rendu seulement si `chapters.length > 0`) et les boutons
 * « précédent / suivant » n'existent pas : le lecteur est un cul-de-sac, on ne
 * peut en sortir qu'en le fermant. Mesuré le 2026-10-26 : un `.cbz` ouvert
 * depuis Téléchargements n'affichait aucun sélecteur, et `save_progress`
 * recevait `chapterIndex = -1` (la liste était vide).
 *
 * La liste est un **confort** : un échec reste silencieux, le chapitre déjà
 * ouvert n'en dépend pas. Elle est écrite dans le cache mémoire sous la même
 * clé que `loadChapters` (`source|url`), donc ouvrir la fiche ensuite ne
 * redemande rien.
 */
function assurerChapitresLecteur(src: string, mangaUrl: string, titre: string) {
  const generation = ++chapitresLecteurGen.current;
  const cle = `${src}|${mangaUrl}`;
  const enCache = cacheChapitres.current.get(cle);
  if (enCache) {
    setChapters(enCache);
    return;
  }
  invoke<{ chapters: Chapter[] }>('chapters', {
    source: src,
    mangaUrl,
    mangaTitle: titre,
  })
    .then((r) => {
      const liste = r.chapters ?? [];
      cacheChapitres.current.set(cle, liste);
      // Réponse d'un webtoon qu'on ne lit plus : utile au cache, pas à l'écran.
      if (chapitresLecteurGen.current === generation) setChapters(liste);
    })
    .catch(() => {
      /* confort : le chapitre déjà ouvert se lit sans la liste */
    });
}

/**
 * Ouvre un chapitre à une page donnée.
 *
 * `mangaTitre` est un **paramètre**, pas une lecture de `openManga`. Mesuré le
 * 2026-10-05 : à la reprise, `openManga?.title` valait `""` — `setOpenManga()`
 * venait d'être appelé dans la même continuation `await`, et React n hadn't
 * pas encore appliqué l'état. Conséquence : `local_chapter_pages` cherchait un
 * dossier `downloads\<source>\` vide, renvoyait 0 page, et le lecteur partait
 * sur le moteur — donc **hors ligne ne l'était plus**, la bande perdait toutes
 * ses dimensions, et la reprise s'affichait à la page 1.
 *
 * Le lecteur porte déjà `mangaTitre` dans son état ; il suffit de s'y fier.
 */
async function openReaderAt(c: Chapter, startIndex: number, sourceName?: string, titreExplicite?: string) {
  // **De la source la plus spécifique à la moins spécifique.** Mesuré le
  // 2026-10-06 : le code ne lisait que `selected?.name`, c'est-à-dire la source
  // *sélectionnée dans le catalogue*. Ouverte depuis l'accueil ou un favori —
  // donc sans source sélectionnée — cette fonction faisait `if (!src) return;`
  // et **rien ne se passait, sans la moindre erreur**. 25 chapitres affichés,
  // clic reçu sur le bouton, lecteur jamais ouvert, 0 erreur console.
  //
  // Or la source est connue par trois autres moyens, tous plus fiables que la
  // sélection du catalogue :
  //   - `reader.source` : on est déjà en train de lire CETTE source — c'est ce
  //     qui débloque le sélecteur de chapitre du lecteur, qui rappelait
  //     `openReaderAt(c)` sans rien passer ;
  //   - `openManga.source` : la fiche affichée porte sa source.
  const src = sourceName ?? reader?.source ?? openManga?.source ?? selected?.name;
  if (!src) {
    // Ne jamais sortir en silence : une garde muette sur un chemin nommé est
    // un bug qui ne se voit pas (leçon AGENTS.md §14).
    setError(t('erreur.source.inconnue'));
    return;
  }
  const mangaTitre = titreExplicite ?? reader?.mangaTitre ?? openManga?.title ?? '';
  if (!mangaTitre) {
    // Sans titre, le chapitre local est introuvable : mieux vaut le dire que
    // ouvrir silencieusement une version en ligne d'un chapitre téléchargé.
    console.warn('openReaderAt: titre du webtoon inconnu, lecture locale impossible');
  }
  setReaderLoading(true);
  setError(null);
  // Toute ouverture de chapitre arrête l'auto-défilement : il reprendrait au
  // milieu du chapitre suivant, alors que le début se lit depuis le haut.
  setAutoActif(false);
  pagesARevalider.current = null;
  try {
    const locales = await invoke<LocalPage[]>('local_chapter_pages', {
      source: src,
      mangaTitle: mangaTitre,
      chapterTitle: chapterLabel(c),
      chapterUrl: c.url,
    }).catch(() => [] as LocalPage[]);

    let pages: Page[];
    let horsLigne = false;
    if (locales.length > 0) {
      pages = locales.map((p) => ({ index: p.index, url: '', token: p.token, largeur: p.width, hauteur: p.height }));
      horsLigne = true;
    } else {
      const clePages = `${src}|${c.url}`;
      const pagesEnCache = cachePages.current.get(clePages);
      if (pagesEnCache) {
        pages = pagesEnCache;
        // Mémoire remplie **depuis le cache disque** (pré-chargement d'une
        // session précédente) : ses URL d'images peuvent être périmées côté
        // CDN. La revalidation n'est pas lancée tout de suite : `pages
        // refresh: true` prend le verrou de source et retarderait les images
        // du chapitre (mesuré le 2026-12-19 : LELSCANVF 1,63 s → 2,94 s). Elle
        // part dès qu'une image est traitée (`lancerPagesEnAttente`).
        if (aRevalider(pagesDuDisque.current.get(clePages), 'pages')) {
          pagesARevalider.current = { src, chapterUrl: c.url, cle: clePages };
        }
      } else {
        // `pagesDeChapitre` déduplique une requête déjà en vol (pré-chargement
        // de la fiche ou du chapitre suivant) au lieu de la relancer.
        pages = await pagesDeChapitre(src, c.url);
        // Réponse du disque : mêmes URL potentiellement périmées que ci-dessus.
        if (aRevalider(pagesDuDisque.current.get(clePages), 'pages')) {
          pagesARevalider.current = { src, chapterUrl: c.url, cle: clePages };
        }
      }
    }
    if (pages.length === 0) {
      setError(t('erreur.chapitre.vide'));
      return;
    }
    setPageJump('');
    // La position mémorisée peut dépasser le chapitre si celui-ci a été
    // raccourci depuis : on retombe sur sa dernière page.
    const index = Math.max(0, Math.min(pages.length - 1, startIndex));
    // La bande devra se placer sur cette page : le mode paginé n'en a pas
    // besoin, le webtoon si (c'est un conteneur de défilement).
    //
    // **`index` et non `index > 0 ? index : null`.** Le `null` disait « ne
    // positionne pas », ce qui est faux : `.webtoon` est un conteneur de
    // défilement **conservé** d'un chapitre à l'autre, donc ne rien faire
    // laisse le `scrollTop` du chapitre précédent. Mesuré le 2026-10-10 :
    // lu à la page 13, « chapitre suivant » ouvrait la page 13 du chapitre
    // suivant — le compteur annonçait « 1 / 15 », la bande montrait la 13.
    // L'effet qui consomme ce ref attend déjà `offsets[i]` et
    // `bandeVirtualisable`, donc passer par `0` ne défile pas trop tôt : c'est
    // exactement la protection que le `null` avait fait perdre.
    // Un seul appel pour les cinq remises à zéro, celui des deux chemins qui
    // posent un lecteur : voir `preparerLecture`.
    preparerLecture(pages.length, index);
    setReader({
      chapter: c,
      pages,
      index,
      source: src,
      horsLigne,
      mangaTitre,
      mangaUrl: openManga?.url,
      coverUrl: openManga?.coverUrl ?? null,
    });
    // **Le lecteur est le dernier endroit où la liste des chapitres peut
    // manquer.** Ouvert depuis un signet ou une reprise, ou depuis la fiche,
    // `chapters` est déjà rempli : ces trois chemins appellent `chapters` avant
    // d'ouvrir. Reste le chapitre ouvert sans fiche — la liste est alors vide,
    // et le lecteur se retrouve sans sélecteur ni navigation.
    //
    // L'URL du webtoon n'est pas toujours dans `openManga` : ouverte depuis le
    // sélecteur du lecteur, la fiche peut être fermée. Le lecteur, lui, la
    // porte depuis le 2026-10-19 — c'est le repli qui débloque ce cas.
    const mangaUrlLecteur = openManga?.url ?? reader?.mangaUrl;
    if (chapters.length === 0 && mangaUrlLecteur) {
      assurerChapitresLecteur(src, mangaUrlLecteur, mangaTitre);
    }
  } catch (e) {
    setError(t('erreur.lecture', { raison: String(e) }));
  } finally {
    setReaderLoading(false);
  }
}

/**
 * Les surcouches de l'application : panneau de vérification et notifications.
 *
 * Rendues **après la barre de navigation dans toutes les vues**, par un seul
 * appel. Le panneau de vérification avait déjà ce point unique, et il l'avait
 * mérité : rendu seulement dans une vue, il était invisible depuis les autres.
 * Les toasts suivent la même règle — une vue qui oublierait le conteneur
 * afficherait des notifications qui n'apparaissent jamais.
 */
function renderSuperpositions() {
  return (
    <>
      {renderVerif()}
      {renderChargement()}
      <Toaster toasts={toasts} onClose={fermerToast} />
      <BaseMemoireBanner visible={baseEnMemoire} />
      <RetourHaut />
      <InfobulleSurvol survol={survolCarte} nomSource={nomSourceParNom} />
      {guideBouton && (
        <button
          className="guide-bouton"
          type="button"
          onClick={ouvrirGuideManuel}
          aria-label={t('guide.ouvrir')}
          title={t('guide.ouvrir')}
        >
          {'?'}
        </button>
      )}
      {guideOuvert && (
        <GuideOverlay
          onClose={() => setGuideOuvert(false)}
          onNavigate={naviguerDepuisGuide}
        />
      )}
    </>
  );
}

/** Chargeur d'ouverture de chapitre, rendu dans **toutes** les vues.
 *
 *  Mesuré le 2026-10-06 : l'ouverture d'un chapitre laissait l'écran inchangé
 *  pendant 1 à 3 s — le sélecteur de chapitre était simplement `disabled`, et
 *  au premier chapitre on retombait sur la liste sans le moindre retour. C'est
 *  exactement l'absence de signal qui fait appuyer deux fois sur le bouton,
 *  ouvrir deux fois le même chapitre. `readerLoading` tournait déjà, il
 *  n'avait juste personne pour l'afficher.
 */
function renderChargement() {
  if (!readerLoading) return null;
  return (
    <div className="chargement" role="status">
      <span className="roue" aria-hidden="true" />
      <span className="chargement-txt">{t('lecteur.chargement')}</span>
      {/* Le chrono dit ce que la roue ne dit pas : que ça travaille encore.
          Mesuré le 2026-11-02 : un chapitre jamais lu attend 11 299 ms de
          parsing (`pages`) — sans repère, l'utilisateur croit à un blocage. */}
      <span className="chargement-detail">
        {t('lecteur.chargement.detail', { s: chargementSecondes })}
      </span>
    </div>
  );
}

/**
 * Panneau de vérification d'une source, rendu **après la barre de navigation
 * dans toutes les vues**.
 *
 * Il était d'abord rendu seulement dans la vue Téléchargements. Mesuré le
 * 2026-10-04 : l'utilisateur était dans l'onglet Catalogues, donc
 * `panneauxH2: []` et `boutonsVisibles: []` — le bouton « C'est fait,
 * appliquer » n'existait nulle part, et le clic ne pouvait rien déclencher.
 * Un panneau d'action doit être visible là où l'action a été demandée, pas
 * dans la vue où l'on pense qu'elle restera.
 */
function renderVerif() {
  if (!verif) return null;
  return (
    <section className="panel resume">
      <h2>{t('telechargements.verification.titre', { source: verif.source })}</h2>
      <p className="muted">{t('telechargements.verification.note')}</p>
      <p className="muted">{verif.reason}</p>
      <div className="alert-actions">
        <button className="btn" disabled={challengeBusy} onClick={() => void applyVerif()}>
          {t('telechargements.verification.appliquer')}
        </button>
        <button className="btn btn-ghost" onClick={() => void cancelVerif()}>
          {t('telechargements.verification.fermer')}
        </button>
      </div>
    </section>
  );
}

/** Ouvre un chapitre téléchargé directement depuis la vue Téléchargements. */
async function openLocalChapter(item: LibraryItem, chapter: LibraryItem['chapters'][number]) {
  setReaderLoading(true);
  setError(null);
  try {
    const pages = await invoke<LocalPage[]>('local_file_pages', {
      dir: item.dir,
      name: chapter.file,
    });
    if (pages.length === 0) {
      setError(t('telechargements.lecture.VIDE', { chapitre: chapter.title }));
      return;
    }
    setPageJump('');
    // Les cinq mêmes remises à zéro que `openReaderAt` : un `.cbz` ouvert
    // après un chapitre en ligne ne doit pas hériter de ses dimensions (bande
    // décalée) ni de son quota `admis` (bande sans `src`).
    preparerLecture(pages.length, 0);
    setReader({
      chapter: { url: chapter.url, title: chapter.title, number: 0, uploadDate: 0 },
      pages: pages.map((p) => ({ index: p.index, url: '', token: p.token, largeur: p.width, hauteur: p.height })),
      index: 0,
      source: item.source,
      horsLigne: true,
      mangaTitre: item.title,
      mangaUrl: item.url,
      coverUrl: item.coverUrl ?? null,
    });
    // Un `.cbz` n'a pas de fiche ouverte : `chapters` portait donc encore la
    // liste du **webtoon précédent** (le sélecteur proposait les chapitres
    // d'une autre série, et cliquer l'un d'eux ouvrait un chapitre étranger
    // avec la source de celui-ci), ou rien du tout (aucun sélecteur). Le vider
    // est ce qui rend le changement exact ; si ce webtoon a déjà sa liste en
    // cache mémoire, elle est reposée dans le même tour de rendu.
    setChapters([]);
    assurerChapitresLecteur(item.source, item.url, item.title);
  } catch (e) {
    setError(t('erreur.lecture', { raison: String(e) }));
  } finally {
    setReaderLoading(false);
  }
}

/** Reprise de lecture : rouvre le dernier chapitre à la dernière page.
 *
 *  Point non évident : le moteur ne reconnaît un chapitre que si les chapitres
 *  de la fiche ont été listés PENDANT CETTE SESSION (son cache est en mémoire).
 *  Sans cet appel préalable, `pages` répond « unknown chapter url » et le
 *  lecteur ne s'ouvre pas — c'est exactement ce que renvoie l'enveloppe de
 *  539 octets observée dans les journaux.
 */
async function resumeReading(h: HistoryItem) {
  const manga = mangaDepuisHistorique(h);
  if (!h.chapter_url) {
    await loadChapters(manga);
    return;
  }
  setOpenManga(manga);
  // Le lecteur va s'ouvrir pour le chapitre repris : le pré-chargement de
  // fiche n'a rien à préparer pendant ce temps.
  setReprisePrete(false);
  setError(null);
  // Les deux appels partent ensemble : `details` sert au classement (incognito)
  // et à la couverture, `chapters` ré-enregistre les chapitres pour le moteur.
  const [ficheRes, chapitresRes] = await Promise.allSettled([
    invoke<{ manga: Manga }>('details', {
      source: h.source,
      mangaUrl: h.manga_url,
      mangaTitle: h.title,
    }),
    invoke<{ chapters: Chapter[]; cacheAt?: number }>('chapters', {
      source: h.source,
      mangaUrl: h.manga_url,
      mangaTitle: h.title,
    }),
  ]);
  if (ficheRes.status === 'fulfilled' && ficheRes.value.manga) {
    setInfo(ficheRes.value.manga);
    // Même règle qu'à l'ouverture d'une fiche : première valeur connue.
    const connu = [ficheRes.value.manga.contentRating, h.content_rating].find(
      (c) => c && c !== 'UNKNOWN',
    );
    if (connu) {
      void invoke('note_content_rating', {
        source: h.source,
        mangaUrl: h.manga_url,
        contentRating: connu,
      }).catch(() => {});
    }
  }
  if (chapitresRes.status === 'rejected') {
    setError(t('erreur.chapitres', { raison: String(chapitresRes.reason) }));
    return;
  }
  // Reprise : prioritaire sur la liste servie par le disque — si le chapitre
  // mémorisé n'y est pas (publié depuis), une seconde tentative au réseau, et
  // c'est elle qui peut le retrouver (cf. `chapitresAvecReprise`).
  const list: Chapter[] = await chapitresAvecReprise(manga, chapitresRes.value, h.chapter_url);
  setChapters(list);
  // Le chapitre mémorisé a pu disparaître (source modifiée) : on retombe sur
  // le même rang, sinon sur le premier disponible.
  const chapter =
    list.find((c) => c.url === h.chapter_url) ??
    list[h.chapter_index] ??
    list[0];
  if (!chapter) {
    setError(t('libelle.webtoon.sans.chapitre'));
    return;
  }
  await openReaderAt(chapter, h.page_index, h.source, h.title);
}

// Mémorise la position de lecture à chaque changement de chapitre ou de page.
// Un `INSERT ... ON CONFLICT` par page tournée, sans conséquence visible. Le
// classement vient de la FICHE (`details`) quand elle est connue : mesuré, la
// liste renvoie souvent `UNKNOWN` là où la fiche donne `ADULT`, et c'est
// cette valeur que l'incognito filtre.
useEffect(() => {
  // Mesuré : la garde `!openManga` faisait que **rien n'était enregistré**
  // quand on lisait depuis la vue Téléchargements — pas de fiche ouverte, donc
  // pas d'`openManga`. Le webtoon ne réapparaissait jamais dans « Continuer »
  // ni dans l'historique. Le lecteur porte désormais lui-même l'URL et le
  // titre du webtoon, donc il n'a plus besoin de la fiche.
  if (!reader) return;
  const mangaUrl = reader.mangaUrl ?? openManga?.url;
  if (!mangaUrl) return;
  const manga = info ?? openManga;
  const chapterIndex = chapters.findIndex((c) => c.url === reader.chapter.url);
  void invoke('save_progress', {
    source: reader.source,
    mangaUrl,
    title: reader.mangaTitre ?? openManga?.title ?? 'sans-titre',
    coverUrl: reader.coverUrl ?? openManga?.coverUrl ?? manga?.coverUrl ?? null,
    contentRating: manga?.contentRating ?? null,
    chapterUrl: reader.chapter.url,
    chapterTitle: chapterLabel(reader.chapter),
    chapterIndex,
    pageIndex: reader.index,
    pageCount: reader.pages.length,
  }).catch(() => {
    /* la reprise est un confort : une écriture ratée ne doit pas bruiter */
  });
}, [reader, openManga, info, chapters]);

function closeReader() {
  // Le panneau d'options appartient à la lecture : le rouvrir à la prochaine
  // sans que l'utilisateur l'ait demandé serait un état qui survit sans raison.
  setOptionsLecteur(false);
  // Sortir du plein écran AVANT de retirer le lecteur. Mesuré : le plein écran
  // porte sur `.reader`, et supprimer l'élément qui est en plein écran laisse
  // la fenêtre dans un état dégradé — signalé par l'utilisateur : « le plein
  // écran a un impact sur toute la fenêtre quand je sors de la lecture ». On
  // demande donc explicitement la sortie, et le retrait du lecteur a lieu au
  // tour d'après, le temps que le navigateur applique le changement.
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => {});
    setPleinEcran(false);
    setTimeout(() => {
      setReader(null);
      apresFermetureLecteur();
    }, 0);
    return;
  }
  setReader(null);
  apresFermetureLecteur();
}

/** Reprise depuis l'accueil : aucune source n'est sélectionnée, on rend donc
 *  l'accueil plutôt qu'une fiche de chapitre orpheline. */
function apresFermetureLecteur() {
  // Pas de source sélectionnée : on est arrivé depuis l'accueil, un favori,
  // un signet ou les téléchargements (hors ligne). On revient à l'onglet
  // depuis lequel le lecteur a été ouvert (le lecteur recouvre l'écran sans
  // changer `tab`), au lieu d'atterrir toujours sur Accueil — et la fonction
  // d'onglet le rafraîchit quand cet écran en a besoin (shelf et signets pour
  // l'accueil, liste pour les téléchargements) au lieu de la laisser périmée.
  if (!selected) {
    goTab(tab);
    setProgression(null);
    return;
  }
  if (!openManga) return;
  // **La reprise est relue au retour.** Mesuré le 2026-10-09 : elle n'était lue
  // que dans `loadChapters`, donc à l'**ouverture** du webtoon. Revenir du
  // lecteur ne relance pas ce chargement, et `progression` restait à sa valeur
  // d'avant la lecture — `null` au premier passage. Le marqueur et le bouton
  // « reprendre » n'apparaissaient donc jamais au moment précis où ils servent.
  //
  // L'échec est silencieux, comme au chargement : une base illisible ne doit pas
  // empêcher de revenir à la liste des chapitres.
  void invoke<Progression | null>('derniere_lecture', {
    source: selected.name,
    mangaUrl: openManga.url,
  })
    .then(setProgression)
    .catch(() => setProgression(null));
}

/** Quitte le lecteur et la fiche, puis rouvre la grille de la source du
 *  webtoon lu (« Retour à la source » du dock, demandé le 2026-12-19).
 *
 *  La navigation est différée d'un tour : en plein écran, `closeReader`
 *  programme lui-même la fermeture du lecteur (`setTimeout`) et
 *  `apresFermetureLecteur` pourrait reposer l'onglet précédent. Mon tour étant
 *  programmé après le sien, c'est la destination demandée qui reste. */
function retourSource() {
  closeReader();
  // `backToSource` rouvre la grille si elle n'appartient pas déjà à la source
  // de la fiche (cf. `grilleSource`) : plus de chargement en double ici.
  backToSource();
  window.setTimeout(() => goTab('catalog'), 0);
}

function changeZoom(next: number) {
  const value = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
  setZoom(value);
  window.localStorage.setItem(READER_ZOOM_KEY, String(value));
}

/** Rail d'aperçus : bascule d'affichage, souvenir dans `localStorage`.
 *
 *  Écrite ici comme `scrollToPage` : une fonction du composant, appelée du
 *  rendu du lecteur. L'écriture du souvenir suit la bascule — sans elle, un
 *  rail fermé reviendrait ouvert à chaque session, et la préférence mentirait.
 */
function basculerRail() {
  setRailOuvert((prec) => {
    const suivant = !prec;
    try {
      window.localStorage.setItem(RAIL_KEY, suivant ? '1' : '0');
    } catch {
      /* stockage indisponible : le rail revient affiché à la prochaine session */
    }
    return suivant;
  });
}

/** Auto-défilement : bascule marche/arrêt (le geste de l'utilisateur l'arrête). */
function basculerAuto() {
  setAutoActif((prec) => !prec);
}

/** Change la vitesse d'auto-défilement et la retient.
 *
 *  Une préférence d'affichage, donc `localStorage` (AGENTS.md §6) : la vitesse
 *  ne change aucune donnée lue par le cœur, seulement le confort de lecture.
 */
function changerVitesseAuto(v: number) {
  setVitesseAuto(v);
  try {
    window.localStorage.setItem(AUTO_VITESSE_KEY, String(v));
  } catch {
    /* stockage indisponible : la vitesse revient au défaut à la prochaine session */
  }
}

/** Change le mode de lecture et le retient (préférence d'affichage). */
function changerModeLecture(patch: Partial<ModeLecture>) {
  setModeLecture((prec) => {
    const suivant = { ...prec, ...patch };
    try {
      window.localStorage.setItem(MODE_LECTURE_KEY, ecrireModeLecture(suivant));
    } catch {
      /* stockage indisponible : le mode revient au défaut à la prochaine session */
    }
    return suivant;
  });
  // Revenir à la bande doit la placer sur la page courante : en mode pagé,
  // rien n'a fait défiler le conteneur, donc il repartirait de 0.
  if (patch.mode === 'webtoon' && reader) aPositionner.current = reader.index;
}

// Chapitre ouvert, réduit à la primitive : l'effet ne doit pas dépendre de
// l'objet `reader`, recréé à chaque rendu.
const chapitreOuvert = reader?.chapter.url ?? null;

// Défilement automatique de la bande : une image d'animation à la fois, et il
// s'arrête de lui-même à la fin. La position est relue sur l'élément à chaque
// image (l'utilisateur peut avoir défilé entre-temps), jamais dans un état
// intermédiaire.
useEffect(() => {
  if (!autoActif || !chapitreOuvert) return;
  const el = stripRef.current;
  if (!el) return;
  let raf = 0;
  let dernier = performance.now();
  // Position accumulée localement : `scrollTop` est quantifié au pixel par le
  // navigateur, donc relire sa valeur à chaque image perd la fraction (mesuré :
  // à 80 px/s, 1,33 px par image devenaient 1 px, soit 60 px/s effectifs).
  let y = el.scrollTop;
  const image = (maintenant: number) => {
    const dt = maintenant - dernier;
    dernier = maintenant;
    // Une navigation manuelle (bouton de page, saut) déplace la bande hors de
    // cette boucle : on repart de la position réelle au lieu de l'y ramener.
    if (Math.abs(el.scrollTop - y) > 2) y = el.scrollTop;
    const r = prochainDefilement(y, el.scrollHeight - el.clientHeight, vitesseAuto, dt);
    y = r.y;
    el.scrollTop = y;
    if (r.fini) {
      setAutoActif(false);
      return;
    }
    raf = window.requestAnimationFrame(image);
  };
  raf = window.requestAnimationFrame(image);
  // Un geste de l'utilisateur arrête : la molette et le toucher disent « je
  // veux lire à mon rythme », et se battre contre eux est pire que s'arrêter.
  // Écouteurs passifs : ils n'empêchent pas le défilement.
  const arreter = () => setAutoActif(false);
  el.addEventListener('wheel', arreter, { passive: true });
  el.addEventListener('touchstart', arreter, { passive: true });
  return () => {
    window.cancelAnimationFrame(raf);
    el.removeEventListener('wheel', arreter);
    el.removeEventListener('touchstart', arreter);
  };
  // `vitesseAuto` relance volontairement l'effet : la vitesse est lue dans la
  // fermeture de l'image, donc sans relance un changement ne prendrait effet
  // qu'à la prochaine activation.
}, [autoActif, vitesseAuto, chapitreOuvert]);

/** Défilement du rail : recalcule la fenêtre de tuiles montées.
 *
 *  Même discipline que `onScrollBande` : un **seuil** (60 px, moins d'une
 *  tuile de pas) évite un rendu par pixel, et `requestAnimationFrame` regroupe
 *  les événements d'une même frame. Sans seuil, défiler la bande ferait
 *  re-rendre le rail à chaque cran de molette — l'écran du lecteur fait déjà
 *  plusieurs milliers de lignes.
 */
function onScrollRail() {
  const rail = railRef.current;
  if (!rail) return;
  const y = rail.scrollTop;
  if (Math.abs(y - dernierRailScroll.current) < 60) return;
  dernierRailScroll.current = y;
  if (railEnAttente.current) return;
  railEnAttente.current = true;
  requestAnimationFrame(() => {
    railEnAttente.current = false;
    setRailTop(y);
  });
}

/** Tâche 0.14 : saute à la page demandée (1 → index 0).
 *
 *  En mode webtoon il faut aussi **défiler** : le mode pagé montre la page
 *  courante par construction, pas la bande.
 */
function jumpToPage(raw: string) {
  const n = Number(raw);
  setPageJump('');
  if (!reader || !Number.isFinite(n) || n < 1) return;
  const target = Math.min(reader.pages.length, Math.round(n)) - 1;
  scrollToPage(target);
}

/** Fait défiler la bande jusqu'à la page demandée (mode webtoon).
 *
 *  En mode virtualisé, l'image n'existe peut-être pas encore dans le DOM : on
 *  positionne alors le conteneur sur l'offset **calculé**, ce qui fonctionne
 *  dans les deux cas et évite de dépendre du rendu.
 */
function scrollToPage(i: number) {
  const root = stripRef.current;
  const cible = i >= 0 && i < pagesBande.length ? i : 0;
  // `offsets` n'est fiable **que** si la bande est virtualisable : il est bâti
  // par sommation des `hauteurs`, et une seule hauteur inconnue suffit à rendre
  // la bande non virtualisable — donc tous les offsets sont nuls.
  //
  // Mesuré le 2026-10-08 : le moteur n'émet aucune dimension (`MangaPage` du
  // parser ne porte que `url` et `preview`, `commands.rs::pages` n'ajoute que
  // `token`), donc `hauteurs` vaut zéro pour **tout** chapitre distant. La garde
  // d'en dessous était donc satisfaite (`haut === 0` est défini) et on
  // défilait vers `max(0, 0 - 8)`, c'est-à-dire nulle part : trois clics sur `→`
  // laissaient `scrollTop` à 0 et la page 1 affichée, tandis que le compteur
  // passait de 3 à 6. L'écran mentait.
  //
  // Hors virtualisation, c'est la **géométrie réelle du DOM** qui fait foi —
  // exactement ce que dit l'effet de positionnement (ligne ~3520). D'où le
  // repli sur `scrollIntoView`, qui était déjà écrit mais jamais atteint.
  const haut = bandeVirtualisable ? offsets[cible] : undefined;
  if (root && haut !== undefined) {
    root.scrollTo({ top: Math.max(0, haut - 8), behavior: 'smooth' });
    setReader((r) => (r ? { ...r, index: cible } : r));
    // **La page demandée entre dans le quota.** Mesuré le 2026-10-10 : sans
    // cette ligne, un saut de la page 3 à la page 48 n'affichait rien. La
    // fenêtre de montage se déplaçait sur la cible, mais `admis` ne contenait
    // que les premières pages — donc pas de `src`, donc pas de chargement,
    // donc pas de `onLoad`, donc plus aucune admission. La bande restait
    // vierge, et seule une remontée manuelle à la page 3 débloquait la
    // lecture. Même circularity que le changement de chapitre corrigé plus tôt.
    setAdmis((prec) => admettreCibleEtVoisins(prec, cible, pagesBande.length));
    // Second passage, **exact**. `offsets` est bâti sur des hauteurs encore
    // partielles (les pages après la fenêtre ne sont pas mesurées), donc
    // l'atterrissage ci-dessus peut être décalé d'une page — mesuré le
    // 2026-10-09 : saut vers la page 10, page 9 affichée. `aPositionner` fait
    // déjà le positionnement exact à l'ouverture ; on le réutilise pour que le
    // saut se cale sur la géométrie réelle dès qu'elle est connue.
    aPositionner.current = cible;
    return;
  }
  const el = stripImages.current[cible];
  if (el) {
    // setTimeout(fn, 0) : reporter après le paint pour que les offsetTop soient
    // stabilisés — utile quand `loading="eager"` provoque un reflux immédiat.
    // `?.` : évite un crash si la ref est libérée pendant la tâche (démontage).
    setTimeout(() => {
      stripImages.current[cible]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
    setReader((r) => (r ? { ...r, index: cible } : r));
    // Même raison qu'au-dessus : hors virtualisation, la page visée doit être
    // admise pour que son image arrive.
    setAdmis((prec) => admettreCibleEtVoisins(prec, cible, pagesBande.length));
  } else {
    // Fallback sans bande rendue : positionne l'état, la bande se replace
    // à son effet suivant via `bandeVirtualisable`.
    setReader((r) => (r ? { ...r, index: cible } : r));
    setAdmis((prec) => admettreCibleEtVoisins(prec, cible, pagesBande.length));
  }
}

// ---------- Plein écran du lecteur ----------
// Le plein écran porte sur l'élément `.reader`, pas sur `document` : la fenêtre
// de l'application reste visible si l'utilisateur en sort, et surtout les
// raccourcis et la barre de navigation de Tatami ne disparaissent pas
// définitivement. `:fullscreen` est une pseudo-classe CSS, donc l'état est
// lu depuis le DOM — c'est la seule source fiable, since `Échap` et le bouton
// du système peuvent sortir du plein écran sans passer par notre handler.
const [pleinEcran, setPleinEcran] = useState(false);
useEffect(() => {
  const surChangement = () => {
    setPleinEcran(!!document.querySelector('.reader:fullscreen'));
  };
  document.addEventListener('fullscreenchange', surChangement);
  return () => document.removeEventListener('fullscreenchange', surChangement);
}, []);

async function basculerPleinEcran() {
  try {
    const cible = document.querySelector('.reader') as HTMLElement | null;
    if (!cible) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await cible.requestFullscreen();
    }
  } catch (e) {
    // Refusé par la webview : on le dit plutôt que de ne rien faire, sinon le
    // bouton semble cassé (leçon AGENTS.md : une garde silencieuse est un piège).
    setError(t('lecteur.plein.ecran.erreur', { raison: String(e) }));
  }
}

// ---------- Bande webtoon virtualisée (tâche 1.9) ----------
// Rust renvoie la **taille réelle** de chaque page (lue dans l'en-tête de
// l'image). On en déduit la hauteur affichée, puis la position de chaque page.
// La hauteur de la bande est donc exacte dès le premier rendu : la barre de
// défilement est juste et une fenêtre glissante peut ne monter qu'une dizaine
// de nœuds au lieu de 303 (mesuré : Killer Peter, 303 pages dans un `.cbz`).
//
// Ces `useMemo` sont ici, **avant** les retours conditionnels de vue : les mettre
// dans le bloc du lecteur violerait l'ordre des hooks, puisque le composant
// retourne avant d'y arriver selon la vue affichée.
const pagesBande = reader?.pages ?? EMPTY_PAGES;
// Largeur **entière** d'une page, arrondie une seule fois ici et partagée par
// les offsets, le test de virtualisation et le style de l'image.
//
// Avant, chaque appelant recalculait sa largeur : les offsets recevaient
// `largeurBande * (zoom / 100)` — **non arrondi** — et le style
// `largeurImagePx(…)` — **arrondi**. Les deux valeurs divergent dès que le
// produit est fractionnaire (largeur 1 081 px à 50 % → 540,5 contre 541), et
// la divergence s'accumule sur toute la bande : la hauteur totale ne égalait
// plus la somme des hauteurs rendues. C'est le défaut « trait entre deux
// pages » que `bande-hauteurs.ts:278-280` dit avoir fermé en arrondissant
// « une fois » — l'arrondi avait été remis dans un seul des deux chemins.
const largeurImage = largeurImagePx(largeurBande, zoom);
// Logique déplacée dans `lib/bande-hauteurs.ts` le 2026-10-09 : elle était
  // ici, donc **aucune porte ne pouvait la vérifier** (les portes du front
  // lisent le JSX, pas le comportement). Le calcul change au passage : une page
  // sans dimensions reçoit une hauteur de repli au lieu de 0, parce que le
  // seuil de virtualisation est `h > 0` pour TOUTES les pages — une seule page
  // en échec désactivait donc toute la bande (mesuré dans l'app le 2026-10-09 :
  // ch.6, 12 images chargées à 967 px, bande pourtant non virtualisée).
  const hauteurs = useMemo(
    () => hauteursBande(pagesBande, largeurImage, dimsPages),
    [pagesBande, largeurImage, dimsPages],
  );

const offsets = useMemo(() => offsetsBande(hauteurs), [hauteurs]);

/** `true` quand **au moins une** page a une hauteur rendue connue.
 *
 *  Le seuil exact : virtualiser une bande dont aucune géométrie n'est connue
 *  positionnait les pages sur des hauteurs inventées (le repli 1600/900) pendant
 *  que les images se rendaient à leur ratio réel. Mesuré le 2026-10-09 sur un
 *  chapitre de 15 pages ouvert pour la première fois : bande de 13 461 px pour
 *  11 661 px rendus, et le saut vers la page 10 atterrissait sur la 9.
 *
 *  La règle et ses tests vivent dans `lib/bande-hauteurs.ts`
 *  (`bandeVirtualisableEst`) : `page.tsx` ne peut pas les porter, il retourne
 *  avant d'arriver aux hooks selon la vue affichée.
 */
const bandeVirtualisable = useMemo(() => {
  if (pagesBande.length === 0) return false;
  return bandeVirtualisableEst(
    pagesBande.map((p, i) => hauteurRendueMesuree(p, largeurImage, dimsPages[i])),
  );
}, [pagesBande, largeurImage, dimsPages]);


/** Les offsets du rendu precedent, pour mesurer ce que le recalcul a deplace. */
const offsetsAvantRef = useRef<readonly number[]>([]);

/** Recolle le defilement a la page que l'utilisateur regardait.
 *
 *  Les pages se mesurent au fil de l'eau (`onLoad` -> `noterDims`), donc
 *  `offsets` **change apres coup**. Mesure : la bande passe de 15 908 a
 *  14 570 px pendant la lecture, et la page lue sortait du cadre.
 *
 *  On decale donc `scrollTop` de ce que le recalcul a bouge la page situee sous
 *  le haut du cadre. La regle est dans `decalageAncrage`
 *  (`lib/bande-hauteurs.ts`), testee seule.
 *
 *  **Pourquoi un effet et pas un calcul pendant le rendu.** `scrollTop` est une
 *  propriete du DOM, pas un etat : l'ecrire pendant le rendu serait un effet de
 *  bord. Un `useEffect` qui court apres chaque changement d'`offsets` est le
 *  seul moment ou les anciens et les nouveaux offsets sont tous deux connus.
 */
useEffect(() => {
  const root = stripRef.current;
  // La référence se met à jour **même hors virtualisation** : sinon la
  // première correction après le basculement comparait les offsets du jour au
  // relevé d'avant le chapitre, et déplaçait la bande d'autant (le saut
  // signalé « quand on peut afficher les images »).
  const avant = offsetsAvantRef.current;
  offsetsAvantRef.current = offsets;
  if (!root || !bandeVirtualisable) return;
  if (avant.length === 0) return;
  const y = decalageAncrage(avant, offsets, root.scrollTop);
  if (y === null) return;
  // Le seuil evite une correction pour un decalage d'un pixel : un `scrollTo`
  // a chaque rendu ferait bouger la page en permanence.
  if (Math.abs(y - root.scrollTop) < 2) return;
  root.scrollTo({ top: y });
  dernierScroll.current = y;
  setScrollY(y);
}, [offsets, bandeVirtualisable]);
const bandeHauteur = useMemo(() => {
  if (!bandeVirtualisable) return 0;
  return hauteurs.reduce((n, h) => n + h, 0);
}, [hauteurs, bandeVirtualisable]);

const fenetre = useMemo(
  () => fenetreBande(pagesBande.length, offsets, hauteurs, scrollY),
  // `bandeVirtualisable` ne suffit pas : quand elle est fausse, la bande rend
  // toutes les pages en flux normal, et `fenetreBande` rend déjà tous les
  // indices — donc la même expression couvre les deux cas.
  [pagesBande.length, offsets, hauteurs, scrollY],
);

/** Toute la fenêtre montée a droit à son image, **en bande virtualisée**.
 *
 *  Mesuré le 2026-10-18 : l'admission se faisait **une page par `onLoad`**, et
 *  elle s'arrêtait net dès que les chargements prenaient du retard sur le
 *  défilement — 6 requêtes au total, puis plus rien : pages 6 à 14 montées,
 *  **0 décodée**, bande vide. La règle (et pourquoi elle ne vaut qu'en
 *  virtualisation) est dans `pagesAffichees`, avec ses tests.
 *
 *  C'est un **calcul de rendu**, pas un `setState` dans un effet : l'ensemble
 *  affiché est une fonction de `admis` et de la fenêtre, et un effet qui
 *  recopie la fenêtre dans l'état provoquerait des rendus en cascade (refusé
 *  par `react-hooks/set-state-in-effect`).
 */
const admisAffiches = useMemo(
  () => pagesAffichees(admis, fenetre, bandeVirtualisable),
  [admis, fenetre, bandeVirtualisable],
);

/** Préchargement des **octets** des pages devant la page courante.
 *
 *  Mesuré le 2026-11-02 : le lecteur ne demandait que ce qu'il admettait — 6
 *  pages à l'ouverture, puis la fenêtre montée — et **rien** n'était demandé
 *  d'avance (aucun `new Image()`, aucun préchargement côté Rust). Toute page
 *  hors fenêtre payait donc sa latence au moment du défilement : ~126 ms sur
 *  un chapitre local déjà monté, mais 606 ms par image sur une source
 *  personnalisée (ADR 0019), et davantage sur un site lent. Or le même octet,
 *  une fois demandé, sort du cache disque de Rust en quelques millisecondes.
 *
 *  On demande donc `PAGES_AVANCE` pages d'avance, jamais plus : la rafale
 *  reste bornée, et c'est le cache disque qui se remplit — l'image montée plus
 *  tard lira de là.
 *
 *  Une `Image()` et non `fetch` : la CSP du cœur autorise `img-src
 *  http://tatami.localhost` mais **pas** `connect-src` sur ce protocole, donc
 *  un `fetch` serait refusé. L'échec est silencieux : c'est un confort, pas
 *  une donnée dont l'écran dépend.
 */
const pagesPrechargees = useRef<Set<number>>(new Set());
useEffect(() => {
  pagesPrechargees.current = new Set();
}, [reader?.chapter?.url]);
useEffect(() => {
  if (!reader || pagesBande.length === 0) return;
  // On part de la **dernière page montée**, pas de la page courante : les
  // pages visibles ont déjà leur requête, et le navigateur ne laisse que
  // 6 connexions par hôte (`tatami.localhost`) — mesuré à 5,4 s par image sur
  // LELMANGA, donc les prendre pour du confort retarderait le premier écran.
  // Le délai laisse en plus la rafale visible partir **avant** : sans lui, les
  // préchargements entrent dans la file des 6 connexions au même tour.
  const minuteur = window.setTimeout(() => {
    if (!reader) return;
    const derniereMontee = fenetre.length > 0 ? fenetre[fenetre.length - 1] : reader.index;
    for (const i of pagesAPrecharger(
      derniereMontee,
      pagesBande.length,
      pagesPrechargees.current,
      PAGES_AVANCE_HORS_FENETRE,
    )) {
      const page = pagesBande[i];
      if (!page?.token) continue;
      pagesPrechargees.current.add(i);
      const image = new Image();
      image.decoding = 'async';
      image.src = pageSrc(page.token, reprisePages);
    }
  }, 1500);
  return () => window.clearTimeout(minuteur);
}, [reader, pagesBande, fenetre, reprisePages]);

/** Fenêtre de tuiles **montées** dans le rail d'aperçus.
 *
 *  Même mécanisme que `fenetreBande`, avec un point clé : la marge (−2 tuiles
 *  au-dessus, +4 en dessous) est **plus large que le seuil de 60 px** du
 *  gestionnaire de défilement. Si elle était plus étroite, un défilement
 *  inférieur au seuil laisserait `railTop` périmé et la tuile active, juste
 *  hors fenêtre, ne serait jamais montée — un vide blanc exactement là où
 *  l'utilisateur regarde.
 *
 *  `railTop` est borné par `n − 1` : au changement de chapitre, la hauteur du
 *  contenu rétrécit avant que l'état ne suive — une fenêtre calculée depuis un
 *  `railTop` périmé pourrait dépasser la dernière page et rendre un rail vide.
 */
const railFenetre = useMemo(() => {
  const n = pagesBande.length;
  if (!railOuvert || n === 0) return [];
  // En rangées de RAIL_COLONNES : la fenêtre se calcule en rangées puis se
  // convertit en indices. La marge (−2 rangées au-dessus, +6 en dessous) reste
  // plus large que le seuil de 60 px du gestionnaire de défilement.
  const rangee = Math.max(0, Math.floor(railTop / RAIL_PAS) - 2);
  const debut = Math.min(n - 1, rangee * RAIL_COLONNES);
  const rangees = Math.ceil(railHauteur / RAIL_PAS) + 6;
  const fin = Math.min(n, debut + Math.max(8, rangees * RAIL_COLONNES));
  const r: number[] = [];
  for (let i = debut; i < fin; i += 1) r.push(i);
  return r;
}, [pagesBande.length, railOuvert, railTop, railHauteur]);

/** Hauteur **visible** du rail, mesurée au ResizeObserver.
 *
 *  C'est la même mesure que `largeurBande` : une valeur supposée (fenêtre de
 *  l'app, plein écran) serait fausse dans un des deux cas. La mesure part de
 *  zéro : la première fenêtre de tuiles est petite, puis s'élargit d'elle-même.
 */
const nbPagesRail = pagesBande.length;
useEffect(() => {
  if (!railOuvert) return;
  const rail = railRef.current;
  if (!rail) return;
  const mesurer = () => setRailHauteur(rail.clientHeight);
  mesurer();
  const observateur = new ResizeObserver(mesurer);
  observateur.observe(rail);
  return () => observateur.disconnect();
}, [railOuvert, nbPagesRail]);

/** Le rail suit la page courante — sans jamais prendre la main sur la bande.
 *
 *  La géométrie vient du **calcul** (`index × pas`), pas du DOM : au changement
 *  de chapitre, la tuile active n'est peut-être pas encore montée (fenêtre à
 *  0), et un `scrollIntoView` sur un élément absent n'aurait rien fait — ou
 *  pire, aurait fait défiler **tous** les ancêtres scrollables. Écrire
 *  `rail.scrollTop` ne touche que le rail.
 *
 *  Pas de `setState` ici pour recaler `railTop` : ce serait un état dérivable
 *  recopié dans un effet, refusé par `react-hooks/set-state-in-effect`. Le
 *  déplacement déclenche l'événement `scroll` du rail, qui repasse par
 *  `onScrollRail` ; et pour un décalage plus petit que son seuil de 60 px, la
 *  marge de `railFenetre` (−2 / +4 tuiles) garantit que la tuile active reste
 *  montée malgré l'état légèrement périmé.
 *
 *  `indexLecture` est lu **avant** l'effet : dépendre de `reader` (l'objet)
 *  rejouerait l'effet à chaque remplacement de `reader`, alors que seul l'index
 *  compte — même convention que l'effet d'observation (`reader?.chapter.url`).
 */
const indexLecture = reader?.index;
useEffect(() => {
  if (!railOuvert || indexLecture === undefined) return;
  const rail = railRef.current;
  if (!rail) return;
  // La tuile active vit dans une rangée de RAIL_COLONNES : sa position
  // verticale est celle de sa rangée, pas de son index.
  const haut = Math.floor(indexLecture / RAIL_COLONNES) * RAIL_PAS;
  const bas = haut + RAIL_TUILE_H;
  if (haut < rail.scrollTop) {
    rail.scrollTop = Math.max(0, haut - RAIL_ECART);
  } else if (bas > rail.scrollTop + rail.clientHeight) {
    rail.scrollTop = bas - rail.clientHeight + RAIL_ECART;
  }
}, [railOuvert, indexLecture]);

/** Nombre de pages téléchargées **en même temps**. Mesuré : 6 avant que la
 *  file ne s-engloutisse derrière les suivantes. */
const FENETRE_TELECHARGEMENT = 6;

/** Admet **une** page de plus quand un crédit se libère.
 *
 *  Appelée depuis `onLoad` / `onError` — donc depuis un **événement**, pas
 *  depuis un effet : la version « un effet qui remplit le quota » appelait
 *  `setState` de façon synchrone, ce qui déclenche un rendu en cascade et que
 *  `react-hooks` refuse (erreur de lint, mesurée). Ici l'admission est la
 *  conséquence d'un événement, ce qui est exact.
 *
 *  Le crédit se libère au `onLoad` **et à l'`onError`** : une page que la
 *  source ne sert pas ne se décodera jamais, donc elle ne rendrait jamais sa
 *  place et le lecteur se viderait de plus en plus.
 *
 *  La règle vit dans `lib/quota-pages.ts` : ici, aucune porte ne pouvait la
 *  vérifier (même leçon que pour `bande-hauteurs.ts`).
 */

// La largeur du conteneur décide de la hauteur affichée : il faut la mesurer,
// sinon la première bande est dimensionnée sur une largeur nulle.
const nbPagesBande = pagesBande.length;
useEffect(() => {
  const root = stripRef.current;
  if (!root) return;
  const mesurer = () => setLargeurBande(root.clientWidth);
  mesurer();
  const observateur = new ResizeObserver(mesurer);
  observateur.observe(root);
  return () => observateur.disconnect();
}, [nbPagesBande]);

/** Défilement de la bande : recalcule la fenêtre de pages montées. */
function onScrollBande() {
  const root = stripRef.current;
  if (!root) return;
  const y = root.scrollTop;
  if (Math.abs(y - dernierScroll.current) < 40) return; // seuil : évite un rendu par pixel
  dernierScroll.current = y;
  // Un vrai défilement range les outils : ils reviennent au clic. Cela vaut
  // aussi pendant l'auto-défilement (demandé le 2026-12-19) : le rythme de
  // lecture ne doit pas être gêné par une barre permanente, et un clic dans la
  // zone de lecture la ramène le temps de mettre en pause.
  setDockLecteur(false);
  if (!enAttente.current) {
    enAttente.current = true;
    requestAnimationFrame(() => {
      enAttente.current = false;
      setScrollY(y);
    });
  }
  // Le compteur de pages suit la page réellement visible — mais seulement quand
  // `offsets` est calculable, c'est-à-dire quand la bande est virtualisable.
  //
  // Mesuré le 2026-07 : une source scriptée ne renvoie que `{id, url}`, donc
  // `hauteurs` est une suite de zéros, `offsets` aussi, et la boucle ci-dessous
  // retenait `offsets.length - 1` — soit « 73 / 73 » à chaque défilement, alors
  // que la page visible était la 3ᵉ. Même raison que pour le positionnement de
  // la bande (effet suivant) : en flux normal, c'est la géométrie réelle du DOM
  // qui fait foi, donc c'est l'observateur d'intersection qui suit la page.
  if (bandeVirtualisable) {
    let i = 0;
    for (let k = 0; k < offsets.length; k += 1) {
      if ((offsets[k] ?? 0) <= y + 8) i = k;
      else break;
    }
    if (reader && i !== reader.index) setReader((r) => (r ? { ...r, index: i } : r));
  }
}

/** Place la bande sur la page courante à l'ouverture d'un chapitre.
 *
 *  Mesuré le 2026-10-05 : la reprise affichait la **page 1** alors que
 *  `reader.index` valait 50. Rien ne positionnait la bande — ni à
 *  l'ouverture, ni au changement de mode. Le mode paginé n'en a pas besoin
 *  (la page courante est rendue), mais la bande est un conteneur de défilement :
 *  sans `scrollTop`, elle reste en haut quoi qu'on dise dans l'état.
 *
 *  On attend que les dimensions soient connues : `offsets` est calculé à partir
 *  de `largeurBande`, mesurée par un `ResizeObserver` qui n'a pas encore tourné
 *  au premier rendu. Défiler trop tôt reviendrait à 0 — c'est-à-dire exactement
 *  le bug. D'où `bandeVirtualisable` comme garde : c'est lui, et non « offset
 *  non nul » (offsets[0] vaut toujours 0), qui dit que les dimensions sont
 *  prêtes.
 *
 *  `aPositionner` est déclaré **avec les autres refs**, avant tout retour
 *  conditionnel : un `useRef` lu par une fonction (ligne de `openReaderAt`)
 *  doit exister avant elle, et les hooks doivent être tous au même niveau.
 */
useEffect(() => {
  if (!reader) return;
  const i = aPositionner.current;
  if (i === null) return;
  const root = stripRef.current;
  if (!root) return;
  // **La première page n'attend rien.** `bandeVirtualisable` ne devient vrai
  // qu'à la première image DÉCODÉE, et attendre cette image pour revenir en
  // haut est un circularity : mesuré le 2026-10-10, après « chapitre suivant »
  // le viewport restait à 12 000 px, hors du quota de téléchargement — donc
  // 1 seule image admise sur 10, 0 décodée en 90 s, donc jamais de
  // `bandeVirtualisable`, donc jamais de repli. Un offset nul n'a pas d'« état
  // pas prêt » : le haut est le haut, quelles que soient les hauteurs.
  if (i === 0) {
    aPositionner.current = null;
    root.scrollTo({ top: 0 });
    dernierScroll.current = 0;
    setScrollY(0);
    return;
  }
  // **La géométrie doit exister.** Mesuré le 2026-10-23 (reprise d'un webtoon,
  // page 19/19) : l'effet tournait au premier rendu avec `largeurBande` encore
  // à 0 — le repli dégénéré vaut alors ~2 px par page (`hauteurPage` divise par
  // la largeur), donc `offsets[18]` ≈ 34 px : le « saut » posait `scrollTop` à
  // ~26 px, consommait `aPositionner`, et l'observateur ramenait le compteur à
  // 1 — la reprise écrasait même la position mémorisée (`save_progress` suit
  // l'écran). Le `ResizeObserver` mesure `largeurBande` un rendu plus tard ;
  // les offsets réels arrivent avec lui, et l'effet rejoue (dépendance
  // `largeurBande`) avec une géométrie qui vaut quelque chose.
  if (largeurBande === 0) return;
  // On ne positionne QUE dans le bandeau virtualisé : c'est le seul cas où
  // l'offset calculé est juste. En flux normal, `offsetTop` d'une image dépend
  // de la hauteur réelle de celles qui la précèdent, connue seulement une fois
  // les images chargées — défiler avant donnerait 0 (mesuré).
  if (!bandeVirtualisable) return;
  const haut = offsets[i];
  if (haut === undefined) return;
  aPositionner.current = null;
  const y = Math.max(0, haut - 8);
  root.scrollTo({ top: y });
  dernierScroll.current = y;
  // `fenetre` se calcule à partir de `scrollY`, que seul `onScrollBande` met à
  // jour. Sans cette ligne, la bande était positionnée sur la bonne page mais
  // gardait les **images du début** montées : la page 100 était hors du DOM,
  // donc l'écran paraissait vide (mesuré : scrollTop 199576, images 0, 1, 2).
  setScrollY(y);
}, [reader, offsets, largeurBande, bandeVirtualisable]);

// En mode webtoon, le compteur suit la page réellement visible.
useEffect(() => {
  if (!reader) return;
  const root = stripRef.current;
  if (!root) return;
  const observer = new IntersectionObserver(
    (entries) => {
      // Parmi les entrées intersectées, on retient **la plus visible**, pas la
      // dernière du lot.
      //
      // Mesuré le 2026-10-07 : une source scriptée ne renvoie que `{id, url}`,
      // donc `hauteurs` est vide de zéros, `bandeVirtualisable` vaut `false` et
      // la bande s'affiche en flux normal. Au montage, les images n'ont pas
      // encore de taille : elles sont toutes empilées en haut, et le premier
      // rappel de l'observateur les déclare **toutes** intersectées. La boucle
      // gardait la dernière → le compteur affichait la dernière page alors que
      // la bande était au début. Les sources natives, elles, ont des
      // dimensions : une seule image dépasse le seuil, le symptôme n'existe pas.
      let meilleure: { i: number; visible: number } | null = null;
      const borne = root.getBoundingClientRect();
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const r = entry.boundingClientRect;
        // Pas encore mise en page : elle ne peut pas être « la page visible ».
        if (r.height <= 0) continue;
        const visible = Math.min(r.bottom, borne.bottom) - Math.max(r.top, borne.top);
        if (visible <= 0) continue;
        const i = stripImages.current.indexOf(entry.target as HTMLImageElement);
        if (i < 0) continue;
        if (!meilleure || visible > meilleure.visible) meilleure = { i, visible };
      }
      if (meilleure) {
        const { i } = meilleure;
        setReader((r) => (r && r.index !== i ? { ...r, index: i } : r));
      }
    },
    // `threshold: 0`, et non 0.6 : dans une fenêtre de 627 px, une page webtoon
    // de 913 px ne peut jamais être visible à 60 % — le seuil était donc
    // inatteignable et l'observateur ne déclenchait plus jamais (mesuré le
    // 2026-07 : le compteur restait figé à « 1 / 73 » pendant tout le
    // défilement). Comme c'est le callback qui choisit la page la plus
    // visible, un seuil bas ne fait qu'élargir le lot de candidats.
    { root, threshold: 0 },
  );
  observateurBande.current = observer;
  for (const el of stripImages.current) if (el) observer.observe(el);
  return () => {
    observer.disconnect();
    // Le `ref` ne doit plus inscrire dans un observateur mort : sans cette remise
    // à `null`, une image montée entre le nettoyage et le prochain effet serait
    // observée par un objet déconnecté, donc jamais signalée.
    if (observateurBande.current === observer) observateurBande.current = null;
  };
  // L'observateur dépend du chapitre, du mode et du nombre de pages — pas de
  // l'objet `reader` complet, qui est recréé à chaque changement de page et
  // rejouerait l'observation sans raison.
}, [reader?.chapter.url, reader?.pages.length]);

useEffect(() => {
  if (!reader) return;
  const onKey = (e: KeyboardEvent) => {
    const last = reader ? reader.pages.length - 1 : 0;
    if (e.key === 'Escape') {
      // Le panneau d'options est par-dessus le lecteur : Échap le ferme
      // d'abord, comme il sort du plein écran avant de fermer.
      if (optionsLecteur) {
        setOptionsLecteur(false);
        return;
      }
      // En plein écran, `Échap` doit d'abord sortir du plein écran : fermer le
      // lecteur d'un coup est exactement ce que l'utilisateur ne cherche pas,
      // et il perdrait sa page. Mesuré avant correction : un seul `Échap`
      // fermait les deux.
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
        return;
      }
      closeReader();
      return;
    }
    // **Flèches haut/bas = défilement, pas changement de page.** Mesuré le
    // 2026-10-09 : elles étaient rangées avec les flèches gauche/droite, donc un
    // appui valait une page entière — 18 629 px sur le chapitre mesuré. Dans une
    // bande continue c'est un saut de texte, et le premier appui ne déplaçait
    // même rien (`scrollTop` resté à 0 alors que le compteur passait de 1 à 2),
    // l'ancrage de page ne pouvant se satisfaire quand la page courante est plus
    // haute que le cadre. Signalé par l'utilisateur comme « des sauts au lieu de
    // défiler progressivement ».
    //
    // Gauche/droite restent la navigation par page : c'est un autre geste, et
    // c'est ce que les boutons `←`/`→` de la barre font aussi.
    const strip = stripRef.current;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      // En mode pagé il n'y a pas de bande à faire défiler : la touche reste
      // au navigateur plutôt que d'être avalée pour rien.
      if (!strip) return;
      e.preventDefault();
      const pas = pasDeDefilement(strip.clientHeight);
      strip.scrollBy({ top: e.key === 'ArrowDown' ? pas : -pas });
      return;
    }
    // En RTL, la flèche gauche AVANCE : c'est le sens de lecture du manga, et
    // les libellés des boutons du dock suivent la même règle.
    const rtl = modeLecture.mode === 'page' && modeLecture.sens === 'rtl';
    const pasPage = pasNavigation(modeLecture);
    const forward = rtl ? ['ArrowLeft', 'PageDown', ' '] : ['ArrowRight', 'PageDown', ' '];
    const back = rtl ? ['ArrowRight', 'PageUp'] : ['ArrowLeft', 'PageUp'];
    if (forward.includes(e.key)) {
      e.preventDefault();
      scrollToPage(Math.min(last, reader!.index + pasPage));
    } else if (back.includes(e.key)) {
      e.preventDefault();
      scrollToPage(Math.max(0, reader!.index - pasPage));
    } else if (e.key === 'Home') {
      e.preventDefault();
      scrollToPage(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      scrollToPage(last);
    } else if (e.key === 'n' || e.key === 'N') {
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT')) return;
      e.preventDefault();
      const idxSuivant = chapters.findIndex((c) => c.url === reader!.chapter.url);
      if (idxSuivant >= 0 && idxSuivant < chapters.length - 1) void openReader(chapters[idxSuivant + 1]);
    } else if (e.key === 'p' || e.key === 'P') {
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT')) return;
      e.preventDefault();
      const idxPrecedent = chapters.findIndex((c) => c.url === reader!.chapter.url);
      if (idxPrecedent > 0) void openReader(chapters[idxPrecedent - 1]);
    }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
  // `scrollToPage` est redéfinie à chaque rendu ; l'inclure rebouclerait
  // l'écouteur sur chaque changement d'état du lecteur. Les primitives du mode
  // de lecture, elles, doivent y être : le gestionnaire lit le sens et le pas.
}, [reader, modeLecture.mode, modeLecture.sens, modeLecture.double, optionsLecteur]);

  // ---------- Vue : Réglages ----------
  // Chaque vue s'affiche par un `return` conditionnel. Le lecteur doit donc
  // **gagner contre toutes** : sans ce `!reader`, `if (reader)` plus bas
  // n'est jamais atteint depuis une vue qui a déjà rendu son `return`, et le
  // clic « Lire » sur un webtoon téléchargé ne fait strictement rien
  // (mesuré : aucun message, aucune erreur, lecteur absent).
  //
  // Dérivés du panneau « Mises à jour » : une fonction pure, aucun état
  // intermédiaire à maintenir — la leçon du `setState` dans un effet pour
  // recopier une valeur dérivable (AGENTS.md §14).
  const majDispo = majApp?.disponible ?? null;
  const majPhase = phaseMaj({
    lue: majLue,
    occupe: majOccupe,
    disponible: majDispo !== null,
    progression: majProgression !== null,
    erreur: majErreur !== null,
  });
  const majPourcent = majProgression
    ? pourcentRecu(majProgression.recu, majProgression.total)
    : null;
  if (tab === 'settings' && !reader) {
    // Chips du panneau « Découverte de l'accueil » : filtrées par nom lisible
    // puis plafonnées, comme le catalogue. Le plafond porte sur l'affichage,
    // jamais sur la donnée (leçon du 2026-10-17 sur les genres tronqués à la
    // source : un bouton qui change de libellé sans changer de contenu ment).
    const filtreAccueil = filtreSourceAccueil.trim().toLowerCase();
    const sourcesAccueilTriees =
      filtreAccueil === ''
        ? sources
        : sources.filter((s) => (s.displayName ?? s.name).toLowerCase().includes(filtreAccueil));
    const sourcesAccueilAffichees = sourcesAccueilTriees.slice(0, 200);
    // Sommaire filtré par la recherche : le titre ET la ligne d'information
    // comptent, parce que « themes » ne doit pas dépendre de la langue du titre.
    const recherche = rechercheReglage.trim().toLowerCase();
    const sectionsReglagesFiltrees =
      recherche === ''
        ? SECTIONS_PARAMETRES
        : SECTIONS_PARAMETRES.filter((s) =>
            `${t(s.cleTitre)} ${t(s.cleInfo)}`.toLowerCase().includes(recherche),
          );
    return (
      <main>
        <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}

        {/* Mesuré : un échec déclenché depuis cet écran (catégorie en double,
            par exemple) était totalement invisible, l'utilisateur cliquait et
            rien ne se passait. Les autres vues affichent déjà cette erreur. */}
        {error && <p className="error">{error}</p>}

        {/* Sommaire latéral (2026-12-18) : chaque lien pointe vers le panneau
            porteur de l'ancre (`ancreSection`). La liste, sa ligne
            d'information par rubrique et l'ordre vivent dans
            `lib/parametres-sections.ts`. */}
        <div className="settings-layout">
          {/* Barre latérale de la maquette du 2026-12-19 : grand titre,
              recherche, rubriques (une seule affichée à droite) et note de
              pied. La note dit où vivent les réglages, pas qu'ils se
              synchronisent entre appareils : ce serait faux ici. */}
          <aside className="settings-nav">
            <h1 className="settings-titre">{t('nav.parametres')}</h1>
            <input
              className="search settings-recherche"
              type="search"
              aria-label={t('reglages.sidebar.chercher')}
              placeholder={t('reglages.sidebar.chercher')}
              value={rechercheReglage}
              onChange={(e) => setRechercheReglage(e.target.value)}
            />
            <nav className="settings-liens" aria-label={t('reglages.sidebar.titre')}>
              {sectionsReglagesFiltrees.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-section={s.id}
                  className="settings-lien"
                  aria-current={sectionActive === s.id ? 'true' : undefined}
                  onClick={() => setSectionActive(s.id)}
                >
                  <span className="settings-lien-titre">{t(s.cleTitre)}</span>
                  <span className="settings-lien-info">{t(s.cleInfo)}</span>
                </button>
              ))}
            </nav>
            {sectionsReglagesFiltrees.length === 0 && (
              <p className="muted settings-nav-vide">{t('reglages.sidebar.aucune')}</p>
            )}
            <p className="settings-nav-note">{t('reglages.sidebar.note')}</p>
          </aside>
          <div className="settings-panneaux">
        <section className="panel" id={ancreSection('contenu')} hidden={sectionActive !== 'contenu'}>
          <h2>{t('reglages.contenu')}</h2>
          <label className="field">
            {t('reglages.contenu.affiche')}
            <select
              value={rating}
              onChange={(e) => {
                setRating(e.target.value);
                window.localStorage.setItem(SAFE_KEY, e.target.value);
              }}
              aria-label={t('reglages.contenu.affiche')}
            >
              {RATINGS.map((r) => (
                <option key={r.value} value={r.value}>
                  {t(r.cle)}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">{t('reglages.contenu.note')}</p>
        </section>

        <section className="panel" id={ancreSection('categories')} hidden={sectionActive !== 'categories'}>
          <h2>{t('reglages.categories')}</h2>
          <p className="muted">{t('reglages.categories.note')}</p>

          {categories.length === 0 ? (
            <p className="muted">{t('reglages.categories.vide')}</p>
          ) : (
            <ul className="cat-list">
              {categories.map((c, i) => (
                <li className="cat-row" key={c.id}>
                  <span
                    className="cat-dot"
                    style={{ background: couleurCategorie(c.color) }}
                    aria-hidden="true"
                  />
                  <input
                    className="cat-name"
                    defaultValue={c.name}
                    aria-label={t('reglages.categories.nom', { nom: c.name })}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== c.name) void renommerCategorie(c.id, v, c.color);
                      else e.target.value = c.name;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                  <div className="chips" role="group" aria-label={t('reglages.categories.couleur', { nom: c.name })}>
                    {CATEGORY_COLORS.map((col, k) => (
                      <button
                        key={col}
                        className={`cat-swatch${c.color === k + 1 ? ' on' : ''}`}
                        style={{ background: col }}
                        aria-pressed={c.color === k + 1}
                        aria-label={t('reglages.categories.couleur', { nom: c.name })}
                        onClick={() => void renommerCategorie(c.id, c.name, k + 1)}
                      />
                    ))}
                  </div>
                  <span
                    className="cat-count muted"
                    title={t('reglages.categories.favoris', {
                      n: favorites.filter((f) => f.category_id === c.id).length,
                    })}
                  >
                    {favorites.filter((f) => f.category_id === c.id).length}
                  </span>
                  <button
                    className="btn btn-ghost"
                    aria-label={t('reglages.categories.monter', { nom: c.name })}
                    title={t('reglages.categories.monter', { nom: c.name })}
                    disabled={i === 0}
                    onClick={() => void deplacerCategorie(c.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    className="btn btn-ghost"
                    aria-label={t('reglages.categories.descendre', { nom: c.name })}
                    title={t('reglages.categories.descendre', { nom: c.name })}
                    disabled={i === categories.length - 1}
                    onClick={() => void deplacerCategorie(c.id, 1)}
                  >
                    ↓
                  </button>
                  <button
                    className="btn btn-ghost"
                    aria-label={t('reglages.categories.supprimer')}
                    onClick={() => void supprimerCategorie(c.id)}
                  >
                    {t('reglages.categories.supprimer')}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="cat-add">
            <input
              className="cat-name"
              placeholder={t('reglages.categories.nouvelle')}
              aria-label={t('reglages.categories.nouvelle')}
              value={nouvelleCategorie}
              onChange={(e) => setNouvelleCategorie(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void validerNouvelleCategorie();
              }}
            />
            <button
              className="btn btn-primary"
              disabled={nouvelleCategorie.trim().length === 0}
              onClick={() => void validerNouvelleCategorie()}
            >
              {t('reglages.categories.ajouter')}
            </button>
          </div>
        </section>

        <section className="panel" id={ancreSection('apparence')} hidden={sectionActive !== 'apparence'}>
          <h2>{t('reglages.apparence')}</h2>
          <label className="field">
            {t('reglages.apparence')}
            <select
              value={apparence}
              onChange={(e) => setApparence(e.target.value === 'clair' ? 'clair' : 'sombre')}
              aria-label={t('reglages.apparence')}
            >
              <option value="sombre">{t('reglages.apparence.sombre')}</option>
              <option value="clair">{t('reglages.apparence.clair')}</option>
            </select>
          </label>
          <p className="muted">{t('reglages.apparence.note')}</p>
        </section>

        <section className="panel" id={ancreSection('langue')} hidden={sectionActive !== 'langue'}>
          <h2>{t('reglages.langue')}</h2>
          <label className="field">
            {t('reglages.langue')}
            <select
              value={langue}
              onChange={(e) => setLangue(e.target.value === 'en' ? 'en' : 'fr')}
              aria-label={t('reglages.langue')}
            >
              <option value="fr">{t('reglages.langue.fr')}</option>
              <option value="en">{t('reglages.langue.en')}</option>
            </select>
          </label>
          <p className="muted">{t('reglages.langue.note')}</p>
        </section>

        <section className="panel" id={ancreSection('dossier')} hidden={sectionActive !== 'dossier'}>
          <h2>{t('telechargements.dossier')}</h2>
          {/* Le chemin est affiché ICI, dans le panneau qui le change : mesuré le
              2026-10-05, il n'était montré que dans un autre panneau (« Download »)
              alors que la note d'ici prévient « les téléchargements existants
              restent où ils sont ». Sans le chemin sous les yeux, on ne peut ni voir
              où sont ses 20 Mo, ni vérifier que le changement a pris effet. */}
          <p className="muted">
            {t('telechargements.dossier.ligne')}
            <code className="path">{cheminLisible(dossierTelechargements.chemin)}</code>
          </p>
          <p className="muted">{t('telechargements.dossier.note')}</p>
          <div className="row-actions">
            <button className="btn btn-primary" onClick={parcourirDossier}>
              {t('telechargements.dossier.parcourir')}
            </button>
            {!dossierTelechargements.parDefaut && (
              <button className="btn btn-ghost" onClick={restaurerDossier}>
                {t('telechargements.dossier.defaut')}
              </button>
            )}
          </div>
        </section>

        {/* Sauvegarde de la bibliothèque : exporter une copie, importer pour
            récupérer. La fusion est non destructive (`Store::restaurer` ne
            supprime jamais rien) et le panneau le dit : la première peur de
            quelqu'un qui restaure est d'écraser ses données actuelles. */}
        <section className="panel" id={ancreSection('sauvegarde')} hidden={sectionActive !== 'sauvegarde'}>
          <h2>{t('sauvegarde.titre')}</h2>
          <p className="muted">{t('sauvegarde.note')}</p>
          <div className="row-actions">
            <button className="btn btn-primary" onClick={() => void exporterSauvegarde()}>
              {t('sauvegarde.exporter')}
            </button>
            <button className="btn btn-ghost" onClick={() => void importerSauvegarde()}>
              {t('sauvegarde.importer')}
            </button>
          </div>
          <p className="muted">{t('sauvegarde.fusion')}</p>
        </section>

        <section className="panel" id={ancreSection('reseau')} hidden={sectionActive !== 'reseau'}>
          <h2>{t('reglages.reseau')}</h2>
          <label className="field">
            {t('reglages.reseau.delai')}
            <select
              value={listTimeout}
              onChange={(e) => {
                const v = Number(e.target.value);
                setListTimeout(v);
                window.localStorage.setItem(TIMEOUT_KEY, String(v));
              }}
              aria-label={t('reglages.reseau.delai')}
            >
              {TIMEOUTS.map((secondes) => (
                <option key={secondes} value={secondes}>
                  {t('reglages.reseau.secondes', { n: secondes })}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">{t('reglages.reseau.note')}</p>
        </section>

        {/* Tâche 3.5 — réglages du planificateur (3.1).
         *
         *  Les bornes affichées viennent de la **commande**, pas d'une constante
         *  écrite ici : `ReglagesVue` les tire de `Reglages::bornes()`, seul
         *  endroit qui les connaît. Les recopier ici ferait diverger l'écran du
         *  moteur au premier réglage modifié.
         *
         *  `dernier_pass` est affiché parce que « actif » ne prouve rien : une
         *  veille active qui n'a pas tourné depuis trois jours semble active.
         */}
        <section className="panel" id={ancreSection('planificateur')} hidden={sectionActive !== 'planificateur'}>
          <h2>{t('plan.titre')}</h2>
          {plan === null ? (
            <p className="muted">{t('plan.chargement')}</p>
          ) : (
            <>
              <label className="switch-row">
                <input
                  type="checkbox"
                  role="switch"
                  checked={plan.actif}
                  onChange={(e) => void majPlan({ actif: e.target.checked })}
                />
                <span>{t('plan.actif')}</span>
              </label>
              <p className="muted">
                {plan.dernier_pass > 0
                  ? t('plan.dernier', { quand: depuis(t, plan.dernier_pass) })
                  : t('plan.jamais')}
              </p>

              <label className="field">
                {t('plan.periode')}
                <select
                  value={plan.periode_s}
                  onChange={(e) => void majPlan({ periodeS: Number(e.target.value) })}
                  aria-label={t('plan.periode')}
                >
                  {PERIODES.map((s) => (
                    <option key={s} value={s}>
                      {s === 3600
                        ? t('plan.periode.heure1')
                        : t('plan.periode.valeur', { duree: dureeFr(t, s) })}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                {t('plan.delai.source')}
                <select
                  value={plan.delai_source_s}
                  onChange={(e) => void majPlan({ delaiSourceS: Number(e.target.value) })}
                  aria-label={t('plan.delai.source')}
                >
                  {DELAIS.map((s) => (
                    <option key={s} value={s}>
                      {t('plan.delai.valeur', { n: s })}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                {t('plan.max.passe')}
                <input
                  type="number"
                  min={1}
                  max={plan.max_par_passe_max}
                  value={plan.max_par_passe}
                  onChange={(e) => void majPlan({ maxParPasse: Number(e.target.value) })}
                  aria-label={t('plan.max.passe')}
                />
              </label>

              <label className="field">
                {t('plan.max.sources')}
                <input
                  type="number"
                  min={1}
                  max={plan.max_sources_max}
                  value={plan.max_sources_par_passe}
                  onChange={(e) => void majPlan({ maxSourcesParPasse: Number(e.target.value) })}
                  aria-label={t('plan.max.sources')}
                />
              </label>

              <label className="switch-row">
                <input
                  type="checkbox"
                  role="switch"
                  checked={plan.auto_download}
                  onChange={(e) => void majPlan({ autoDownload: e.target.checked })}
                />
                <span>{t('plan.auto.telecharger')}</span>
              </label>
              <p className="muted">{t('plan.auto.note')}</p>

              {planErreur && <p className="error">{planErreur}</p>}
              <p className="muted">{t('plan.note')}</p>
            </>
          )}
        </section>

        {/* Tâche 3.3 — notifications système.
         *
         *  Panneau **séparé** et non une ligne de plus dans celui du
         *  planificateur : les deux réglages ne sont pas le même sujet. « Chercher
         *  les nouveaux chapitres » décide s'il y a du neuf à trouver ;
         *  « prévenir » décide si on interrompt l'utilisateur. Un seul interrupteur
         *  pour les deux rendrait impossible « chercher sans déranger », qui est
         *  le réglage que les gens servent.
         *
         *  Le réglage est **local** (`localStorage`) : c'est l'interface qui
         *  envoie, donc le cœur n'a rien à appliquer. L'éteindre n'arrête pas la
         *  veille, seulement l'alerte.
         */}
        <section className="panel" id={ancreSection('notifications')} hidden={sectionActive !== 'notifications'}>
          <h2>{t('notif.titre.panneau')}</h2>
          <label className="switch-row">
            <input
              type="checkbox"
              role="switch"
              checked={notif}
              onChange={(e) => {
                const v = e.target.checked;
                setNotifActive(v);
                setNotif(v);
              }}
            />
            <span>{t('notif.reglage')}</span>
          </label>
          <p className="muted">{t('notif.reglage.note')}</p>
          <p className="muted">{t('notif.reglage.note2')}</p>
        </section>

        <section className="panel" id={ancreSection('guide')} hidden={sectionActive !== 'guide'}>
          <h2>{t('guide.reglages.titre')}</h2>
          <label className="switch-row">
            <input
              type="checkbox"
              role="switch"
              checked={guideActif}
              onChange={(e) => {
                const actif = e.target.checked;
                setGuideActif(actif);
                window.localStorage.setItem(GUIDE_ACTIF_KEY, actif ? '1' : '0');
                if (!actif) setGuideOuvert(false);
              }}
            />
            <span>{t('guide.reglages.activer')}</span>
          </label>
          <p className="muted">{t('guide.reglages.activer.note')}</p>
          <label className="switch-row">
            <input
              type="checkbox"
              role="switch"
              checked={guideBouton}
              onChange={(e) => {
                const actif = e.target.checked;
                setGuideBouton(actif);
                window.localStorage.setItem(GUIDE_BOUTON_KEY, actif ? '1' : '0');
              }}
            />
            <span>{t('guide.reglages.bouton')}</span>
          </label>
          <p className="muted">{t('guide.reglages.bouton.note')}</p>
          <button className="btn" type="button" onClick={() => setGuideOuvert(true)}>
            {t('guide.ouvrir')}
          </button>
        </section>

        {/* Tâche 3.4 — démarrage automatique.
         *
         *  L'état affiché est celui que le **système** rapporte, relu après
         *  chaque écriture. Optimistement cocher l'interrupteur donnerait un
         *  écran qui ment : sous Linux sans gestionnaire de bureau, ou quand
         *  une politique bloque le dossier d'auto-démarrage, l'appel échoue.
         */}
        <section className="panel" id={ancreSection('demarrage')} hidden={sectionActive !== 'demarrage'}>
          <h2>{t('demarrage.titre')}</h2>
          <label className="switch-row">
            <input
              type="checkbox"
              role="switch"
              checked={demarrage === 'actif'}
              disabled={demarrage === 'inconnu' || demarrage === 'indisponible'}
              onChange={(e) => void basculerDemarrage(e.target.checked)}
            />
            <span>{t('demarrage.reglage')}</span>
          </label>
          {demarrage === 'indisponible' && <p className="error">{t('demarrage.indisponible')}</p>}
          {demarrage === 'inconnu' && <p className="muted">{t('demarrage.lecture')}</p>}
          <p className="muted">{t('demarrage.note')}</p>
        </section>

        {/* Mise à jour **de l'application** (ADR 0020), à ne pas confondre avec
         *  les nouveaux chapitres, qui ont leur propre panneau.
         *
         *  Trois informations sont volontairement visibles : la version
         *  installée, la date du dernier contrôle (sinon « à jour » ne dit pas
         *  si on a cherché aujourd'hui ou il y a trois mois), et la raison d'un
         *  bouton désactivé — un bouton grisé sans explication se lit comme une
         *  panne. Le restant est **dérivé** par `phaseMaj`, jamais maintenu à la
         *  main.
         *
         *  Le remplacement d'un chapitre en cours de téléchargement n'est pas
         *  lancé : l'installeur ferme l'application, donc la file serait perdue.
         *  `downloading` et `queueCount` sont l'état existant, il n'y a pas de
         *  second compteur.
         */}
        <section className="panel" id={ancreSection('maj')} hidden={sectionActive !== 'maj'}>
          <h2>{t('maj.titre')}</h2>
          <label className="switch-row">
            <input
              type="checkbox"
              role="switch"
              checked={majAuto}
              onChange={(e) => {
                const v = e.target.checked;
                setMajAuto(v);
                window.localStorage.setItem(MAJ_AUTO_KEY, v ? '1' : '0');
              }}
            />
            <span>{t('maj.auto')}</span>
          </label>
          <p className="muted">{t('maj.auto.note')}</p>
          <p className="muted">
            {t('maj.version', { version: majApp?.versionCourante ?? '…' })}
          </p>
          {majDernier !== null && (
            <p className="muted">
              {t('maj.dernier', { date: new Date(majDernier).toLocaleString(langue) })}
            </p>
          )}

          <div className="chips">
            <button
              className="btn"
              disabled={majOccupe !== null}
              onClick={() => void lancerVerificationMaj()}
            >
              {majOccupe === 'verification' ? t('maj.verification') : t('maj.verifier')}
            </button>
            {majDispo && (
              <button
                className="btn btn-primary"
                disabled={majOccupe !== null || downloading || queueCount > 0}
                onClick={() => void lancerInstallationMaj(majDispo.version)}
              >
                {t('maj.installer', { version: majDispo.version })}
              </button>
            )}
          </div>
          {(downloading || queueCount > 0) && majDispo && (
            <p className="muted">{t('maj.file.active')}</p>
          )}

          {majPhase === 'disponible' && majDispo && (
            <>
              <p className="note-ok">
                {t('maj.disponible', { version: majDispo.version })}
              </p>
              {majDispo.notes && <p className="muted">{majDispo.notes}</p>}
            </>
          )}
          {majPhase === 'a_jour' && <p className="muted">{t('maj.a.jour')}</p>}
          {majPhase === 'telechargement' &&
            (majPourcent === null ? (
              <p className="muted" aria-live="polite">
                {t('maj.telechargement')}
              </p>
            ) : (
              <>
                <div
                  className="progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={majPourcent}
                  aria-label={t('maj.telechargement')}
                >
                  <div className="progress-bar" style={{ width: `${majPourcent}%` }} />
                </div>
                <p className="muted" aria-live="polite">
                  {t('maj.progression', { p: majPourcent })}
                </p>
              </>
            ))}
          {majErreur && (
            <p className="error" role="status">
              {t(MAJ_ERREUR_CLE[majErreur])}
            </p>
          )}
        </section>

        {/* Tâche 5.5 — journaux de diagnostic.
         *
         *  Le **résumé** est composé ici (elle seule connaît l'état de santé des
         *  sources, qui vit dans son `localStorage`) et écrit par Rust, qui
         *  applique la rédaction en dernier.
         *
         *  Le retour affiché est le **résultat réel** : le chemin écrit par le
         *  cœur, et le nombre de fichiers réellement supprimés. Afficher « fait »
         *  sans relire serait exactement le défaut que la purge compte pour
         *  éviter.
         */}
        <section className="panel" id={ancreSection('journal')} hidden={sectionActive !== 'journal'}>
          <h2>{t('journal.titre')}</h2>
          <p className="muted">{t('journal.mention')}</p>
          <div className="row-actions">
            <button
              type="button"
              disabled={journalOccupe !== null}
              onClick={() => void lancerExport()}
            >
              {t('journal.exporter')}
            </button>
            <button type="button" onClick={() => void lancerPurge()}>
              {t('journal.purger')}
            </button>
          </div>
          <p className="muted">{t('journal.exporter.note')}</p>
          <p className="muted">{t('journal.purger.note')}</p>
          {journalOccupe === 'export' && <p className="muted">{t('demarrage.lecture')}</p>}
          {journalOccupe === null && journalMessage && <p className="note-ok">{journalMessage}</p>}
          {journalOccupe === null && journalErreur && <p className="error">{journalErreur}</p>}
        </section>

        <section className="panel" id={ancreSection('lecture')} hidden={sectionActive !== 'lecture'}>
          <h2>{t('reglages.telechargement')}</h2>
          <label className="field">
            {t('reglages.par.page')}
            <select
              value={pageSize}
              onChange={(e) => savePageSize(Number(e.target.value))}
              aria-label={t('reglages.par.page')}
            >
              {[12, 24, 48, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">
            {t('telechargements.dossier.ligne')}
            <code className="path">{cheminLisible(dossierTelechargements.chemin)}</code>
          </p>
        </section>

        {/* Tâche 5.4 — écran « état des sources ».
         *
         *  Ce qui existait : un compteur « N sources signalées hors service » et
         *  un bouton « Tout réessayer ». Aucune liste, aucune date, aucun message
         *  d'erreur — donc impossible de savoir *quelle* source casse ni
         *  *depuis quand*, alors que c'est précisément ce que la tâche demande
         *  (« pour repérer ce qui est cassé »).
         *
         *  La donnée est déjà là : `noteHealth` enregistre `{ code, message, at }`
         *  par source et le persiste. Il n'y avait qu'à l'afficher.
         *
         *  Les chiffres sont regroupés par code d'erreur : 1 200 sources en
         *  `CHALLENGE_REQUIRED` sont un problème de Cloudflare, pas 1 200
         *  pannes distinctes à pursue une par une.
         */}
        <section className="panel" id={ancreSection('etat')} hidden={sectionActive !== 'etat'}>
          <h2>{t('etat.titre')}</h2>
          <p className="muted">{t('etat.mention')}</p>
          {(() => {
            const noms = Object.keys(health);
            if (noms.length === 0) {
              return <p className="muted">{t('etat.tout.va')}</p>;
            }
            // Tri : plus récent d'abord — c'est la panne à regarder en premier.
            const lignes = noms
              .map((nom) => ({ nom, ...health[nom] }))
              .sort((a, b) => b.at - a.at);
            const parCode = new Map<string, number>();
            for (const l of lignes) parCode.set(l.code, (parCode.get(l.code) ?? 0) + 1);
            return (
              <>
                <p className="muted">
                  {lignes.length === 1 ? t('etat.resume1') : t('etat.resume', { n: lignes.length })}
                </p>
                <ul className="code-list">
                  {[...parCode.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([code, n]) => (
                      <li key={code}>
                        <code>{code}</code>
                        <span className="muted">
                          {n === 1 ? t('etat.sources1') : t('etat.sources', { n })}
                        </span>
                      </li>
                    ))}
                </ul>
                <table className="etat-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('etat.source')}</th>
                      <th scope="col">{t('etat.code')}</th>
                      <th scope="col">{t('etat.dernier')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((l) => (
                      <tr key={l.nom}>
                        <td>
                          <b>{l.nom}</b>
                          {l.message ? <span className="muted">{l.message}</span> : null}
                        </td>
                        <td>
                          <code>{l.code}</code>
                        </td>
                        <td>
                          <time dateTime={new Date(l.at).toISOString()}>
                            {depuis(t, l.at)}
                          </time>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="row-actions">
                  <button
                    className="btn btn-ghost"
                    onClick={() => {
                      window.localStorage.removeItem(HEALTH_KEY);
                      setHealth({});
                    }}
                  >
                    {t('etat.reessayer')}
                  </button>
                </div>
              </>
            );
          })()}
        </section>

        <section className="panel" id={ancreSection('catalogues')} hidden={sectionActive !== 'catalogues'}>
          <h2>{t('reglages.catalogues')}</h2>
          <div className="setting-bar">
            <button
              className="btn"
              onClick={() => {
                const all = sources.map((s) => s.name);
                const next = enabled === null || enabled.length === all.length ? [] : all;
                setEnabled(next);
                window.localStorage.setItem(SOURCES_KEY, JSON.stringify(next));
              }}
            >
              {enabled === null || enabled.length === sources.length
                        ? t('sources.tout.desactiver')
                        : t('sources.tout.activer')}
            </button>
            <span className="muted">
              {t('catalogue.compte.titres', {
                visibles: visibleSources.length,
                total: sources.length,
              })}
            </span>
          </div>
          <div className="chip-wrap">
            {sources.slice(0, 200).map((s) => {
              // Tant que l'utilisateur n'a rien touché (enabled === null), tout est
              // affiché : on ne peint les chips en « actif » que sur une sélection explicite.
              const on = enabled !== null && enabled.includes(s.name);
              return (
                <button
                  key={s.name}
                  className="chip"
                  aria-pressed={on}
                  onClick={() => toggleSourceEnabled(s.name)}
                >
                  {s.displayName ?? s.name}
                </button>
              );
            })}
          </div>
          {sources.length > 200 && (
            <p className="muted">{t('catalogue.tronque', { n: sources.length })}</p>
          )}
        </section>

        {/* S2.1 — sources personnalisées. La confirmation de suppression est
            en deux temps dans la ligne : la capability ne vaut que
            `dialog:allow-open`, un dialogue natif exigerait de l'élargir. */}
        <section className="panel" id={ancreSection('sources-perso')} hidden={sectionActive !== 'sources-perso'}>
          <h2>{t('sources.perso.titre')}</h2>
          <p className="muted">{t('sources.perso.note')}</p>
          <div className="setting-bar">
            <button
              className="btn"
              disabled={importPersoEnCours}
              onClick={() => void importerSourcePerso()}
            >
              {importPersoEnCours ? t('sources.perso.en.cours') : t('sources.perso.importer')}
            </button>
            {/* L'exemple s'enregistre où l'utilisateur veut : il peut le lire,
                le modifier, ou le donner à une IA pour en écrire un autre. */}
            <button
              className="btn btn-ghost"
              onClick={() => {
                void invoke<string | null>('enregistrer_exemple_source')
                  .then((chemin) => {
                    if (chemin) setNotice(t('sources.perso.exemple.ok', { chemin: cheminLisible(chemin) }));
                  })
                  .catch((e) => setError(String(e)));
              }}
            >
              {t('sources.perso.exemple')}
            </button>
          </div>
          {sourcesPerso.length === 0 ? (
            <p className="muted">{t('sources.perso.vide')}</p>
          ) : (
            <ul className="custom-list">
              {sourcesPerso.map((cs) => {
                // Le moteur nomme le fichier par son nom de fichier, l'import
                // enregistre le nom sans extension : on tente les deux, sinon un
                // refus passerait inaperçu — exactement le défaut corrigé ici.
                const refus =
                  refusParFichier.get(`${cs.name}.js`) ?? refusParFichier.get(cs.name);
                return (
                <li className="custom-row" key={cs.id}>
                  <span className="custom-row-name">{cs.name}</span>
                  <span className="muted">
                    {new Date(cs.installed_at).toLocaleDateString(langue)}
                  </span>
                  {/* Un refus n'est pas une hypothèse : c'est la parole du
                      moteur, sur son canal stderr. Sans raison lisible, un
                      fichier cassé ressemble à un fichier chargé. */}
                  {refus ? (
                    <span className="custom-row-refus" role="status">
                      {t('sources.perso.refuse', { raison: refus })}
                    </span>
                  ) : null}
                  {aSupprimerPerso === cs.id ? (
                    <>
                      <button
                        className="btn"
                        aria-label={t('sources.perso.confirmer', { nom: cs.name })}
                        onClick={() => void supprimerSourcePerso(cs)}
                      >
                        {t('sources.perso.confirmer', { nom: cs.name })}
                      </button>
                      <button
                        className="btn btn-ghost"
                        onClick={() => setASupprimerPerso(null)}
                      >
                        {t('sources.perso.annuler')}
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn btn-ghost"
                      aria-label={t('sources.perso.supprimer', { nom: cs.name })}
                      title={t('sources.perso.supprimer', { nom: cs.name })}
                      onClick={() => setASupprimerPerso(cs.id)}
                    >
                      ✕
                    </button>
                  )}
                </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Découverte de l'accueil (2026-12-18) : les chips écrivent
            `ACCUEIL_SOURCES_KEY`. `null` = aucune sélection = toutes les
            sources, même convention que la liste blanche du catalogue
            (`enabled`). Le plafond d'affichage et la note de troncature
            reprennent ceux du panneau Catalogues. */}
        <section className="panel" id={ancreSection('accueil')} hidden={sectionActive !== 'accueil'}>
          <h2>{t('accueil.reglages.titre')}</h2>
          <p className="muted">{t('accueil.reglages.note')}</p>
          <label className="switch-row">
            <input
              type="checkbox"
              checked={persoAccueil}
              onChange={(e) => {
                const v = e.target.checked;
                setPersoAccueil(v);
                try {
                  window.localStorage.setItem(ACCUEIL_PERSO_KEY, v ? '1' : '0');
                } catch {}
              }}
            />
            <span>{t('accueil.reglages.perso')}</span>
          </label>
          {/* Deux actions explicites en plus des chips : tout couper (la
              découverte reste alors vide, avec son message) et tout remettre
              (`null`, la clé est retirée). Une sélection vide est une valeur
              voulue, pas une absence : `lireSourcesAccueil("[]")` rend `[]`. */}
          <div className="setting-bar">
            <button
              className="btn"
              onClick={desactiverToutesSourcesAccueil}
              disabled={sourcesAccueil !== null && sourcesAccueil.length === 0}
            >
              {t('accueil.reglages.desactiver')}
            </button>
            <button
              className="btn"
              onClick={reinitialiserSourcesAccueil}
              disabled={sourcesAccueil === null}
            >
              {t('accueil.reglages.reinitialiser')}
            </button>
            <span className="muted">
              {t('accueil.reglages.compte', {
                actives:
                  sourcesAccueil === null
                    ? sources.length
                    : sourcesAccueil.filter((nom) => sources.some((s) => s.name === nom)).length,
                total: sources.length,
              })}
            </span>
          </div>
          <input
            className="search"
            type="search"
            aria-label={t('accueil.reglages.filtrer')}
            placeholder={t('accueil.reglages.filtrer')}
            value={filtreSourceAccueil}
            onChange={(e) => setFiltreSourceAccueil(e.target.value)}
          />
          <div className="chip-wrap">
            {sourcesAccueilAffichees.map((s) => {
              // Tant que l'utilisateur n'a rien touché (`null`), tout est actif :
              // on ne peint la chip qu'à partir d'une sélection explicite.
              const on = sourcesAccueil === null || sourcesAccueil.includes(s.name);
              return (
                <button
                  key={s.name}
                  className="chip"
                  aria-pressed={on}
                  onClick={() => basculerSourceAccueil(s.name)}
                >
                  {s.displayName ?? s.name}
                </button>
              );
            })}
          </div>
          {sourcesAccueilTriees.length === 0 && (
            <p className="muted">{t('accueil.reglages.aucune')}</p>
          )}
          {sourcesAccueilTriees.length > 200 && (
            <p className="muted">{t('catalogue.tronque', { n: sourcesAccueilTriees.length })}</p>
          )}
        </section>
          </div>
        </div>
      </main>
    );
  }

  // ---------- Vue : Ma collection (favoris, historique, signets) ----------
  // Trois listes de l'utilisateur sous une seule entrée : « Bibliothèque » et
  // « Mes Lectures » montraient la même carte et se lisaient comme deux fois
  // le même écran (constaté le 2026-12-19).
  if (tab === 'lectures' && !reader && !openManga) {
    // Terme de recherche de la collection, et prédicat partagé par les trois
    // sous-vues : un seul champ, un seul comportement.
    const q = collectionQuery.trim().toLowerCase();
    const correspond = (...champs: (string | null | undefined)[]) =>
      q === '' || champs.some((c) => (c ?? '').toLowerCase().includes(q));
    // Favoris de la sous-vue, filtrés par catégorie et recherche puis triés.
    const favorisAffiches = favorites
      .filter(
        (f) =>
          (biblioCat === 'all'
            ? true
            : biblioCat === 'none'
              ? f.category_id === null
              : f.category_id === biblioCat) &&
          correspond(
            f.title,
            nomSourceParNom(f.source),
            categories.find((c) => c.id === f.category_id)?.name,
          ),
      )
      .sort((a, b) =>
        biblioTri === 'az'
          ? a.title.localeCompare(b.title)
          : biblioTri === 'za'
            ? b.title.localeCompare(a.title)
            : b.added_at - a.added_at,
      );
    const historiqueAffiche = recent.filter((h) =>
      correspond(h.title, h.source, h.chapter_title),
    );
    const signetsAffiches = signets.filter((b) =>
      correspond(b.title, b.source, b.chapter_title),
    );
    return (
      <main>
        <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}
        <header className="page-head">
          <h1>{t('nav.collection')}</h1>
          <span className="sub">{t('lectures.sous.titre')}</span>
        </header>

        {error && <p className="error">{error}</p>}

        <div className="band">
          <div className="seg" role="group" aria-label={t('collection.vues')}>
            <button
              className="seg-btn"
              aria-pressed={sousVueCollection === 'favoris'}
              onClick={() => setSousVueCollection('favoris')}
            >
              {t('collection.favoris')} · {favorites.length}
            </button>
            <button
              className="seg-btn"
              aria-pressed={sousVueCollection === 'historique'}
              onClick={() => setSousVueCollection('historique')}
            >
              {t('collection.historique')} · {recent.length}
            </button>
            <button
              className="seg-btn"
              aria-pressed={sousVueCollection === 'signets'}
              onClick={() => setSousVueCollection('signets')}
            >
              {t('collection.signets')} · {signets.length}
            </button>
          </div>
          <input
            className="search"
            type="search"
            aria-label={t('collection.rechercher')}
            placeholder={t('collection.rechercher')}
            value={collectionQuery}
            onChange={(e) => setCollectionQuery(e.target.value)}
          />
          <label className="recent-toggle" data-guide="home-incognito" title={t('accueil.incognito.note')}>
            <input
              type="checkbox"
              checked={incognito}
              onChange={(e) => {
                const hide = e.target.checked;
                setIncognito(hide);
                window.localStorage.setItem(INCOGNITO_KEY, hide ? '1' : '0');
                void refreshShelf(hide);
                // Même rechargement des signets que sur l'accueil : sans lui,
                // l'interrupteur ne les touchait pas (mesuré le 2026-10-18).
                void refreshSignets(undefined, hide);
              }}
            />
            <span>{t('accueil.incognito')}</span>
          </label>
          {/* Vider l'historique suit l'historique, qui a sa sous-vue. */}
          {sousVueCollection === 'historique' && recent.length > 0 && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                void invoke('clear_history')
                  .then(() => refreshShelf())
                  .catch((e) => setError(t('erreur.purge', { raison: String(e) })));
              }}
            >
              {t('accueil.vider.historique')}
            </button>
          )}
        </div>

        {sousVueCollection === 'favoris' && (
          <>
            <div className="chips" role="group" aria-label={t('biblio.filtre')}>
              <button
                className="chip"
                aria-pressed={biblioCat === 'all'}
                onClick={() => setBiblioCat('all')}
              >
                {t('biblio.toutes')}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  className="chip"
                  aria-pressed={biblioCat === c.id}
                  onClick={() => setBiblioCat(c.id)}
                >
                  <span
                    className="cat-dot"
                    style={{ background: couleurCategorie(c.color) }}
                    aria-hidden="true"
                  />
                  {c.name}
                </button>
              ))}
              <button
                className="chip"
                aria-pressed={biblioCat === 'none'}
                onClick={() => setBiblioCat('none')}
              >
                {t('fiche.sans.categorie')}
              </button>
            </div>

            <div className="select-bar">
              <label className="muted" htmlFor="biblio-tri">
                {t('tri.titre')}
              </label>
              <select
                id="biblio-tri"
                value={biblioTri}
                onChange={(e) => setBiblioTri(e.target.value as 'recent' | 'az' | 'za')}
              >
                <option value="recent">{t('tri.recent')}</option>
                <option value="az">{t('tri.az')}</option>
                <option value="za">{t('tri.za')}</option>
              </select>
            </div>

            {shelfCharge ? (
              <div className="manga-grid" aria-busy="true" aria-label={t('accueil.chargement')}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div className="manga squelette-carte" key={i} aria-hidden="true">
                    <div className="manga-open">
                      <span className="cover">
                        <span className="thumb" />
                      </span>
                      <span className="label" />
                    </div>
                  </div>
                ))}
              </div>
            ) : favorisAffiches.length === 0 && q !== '' ? (
              <p className="muted">
                {t('collection.recherche.vide', { q: collectionQuery.trim() })}
              </p>
            ) : favorisAffiches.length === 0 ? (
              <div className="empty">
                <p className="empty-title">
                  {favorites.length === 0 ? t('biblio.vide.titre') : t('biblio.vide.filtre')}
                </p>
                <p className="muted">
                  {favorites.length === 0 ? t('biblio.vide.note') : t('biblio.vide.filtre.note')}
                </p>
                <button className="btn btn-primary" onClick={() => goTab('catalog')}>
                  {t('biblio.explorer')}
                </button>
              </div>
            ) : (
              <div className="dl-grid" data-guide="lectures-list">
                {favorisAffiches.map((f) => {
                  const m = mangaDepuisFavori(f);
                  // Reprise : le favori n'a pas d'historique à lui, mais
                  // `list_recent` en garde un par série. S'il existe et qu'il a
                  // un chapitre, « Reprendre » rouvre exactement là où on
                  // s'était arrêté ; sinon la carte ouvre la fiche.
                  const reprise = recent.find(
                    (h) => h.source === f.source && h.manga_url === f.manga_url,
                  );
                  const categorie = categories.find((c) => c.id === f.category_id);
                  return (
                    <article className="dl-card ouvrable" key={`${f.source}|${f.manga_url}`}>
                      <Vignette jeton={f.cover_token} titre={f.title} />
                      <div className="dl-body">
                        <h3 className="dl-title">{f.title}</h3>
                        <span className="muted dl-meta">
                          {nomSourceParNom(f.source)}
                          {categorie ? ` · ${categorie.name}` : ''}
                        </span>
                        {f.chapters_total > 0 && (
                          <span className="muted dl-meta">
                            {t('biblio.avancement', {
                              n: f.chapters_read,
                              total: f.chapters_total,
                            })}
                          </span>
                        )}
                        <div className="dl-actions">
                          {reprise?.chapter_url ? (
                            <button
                              className="btn btn-primary"
                              disabled={readerLoading}
                              onClick={() => void resumeReading(reprise)}
                            >
                              {readerLoading ? t('accueil.ouverture') : t('accueil.reprendre')}
                            </button>
                          ) : (
                            <button
                              className="btn btn-primary"
                              disabled={readerLoading}
                              onClick={() => void loadChapters(m)}
                            >
                              {t('biblio.chapitres')}
                            </button>
                          )}
                          <button
                            className="btn btn-ghost"
                            aria-label={t('biblio.retirer.titre', { titre: f.title })}
                            title={t('biblio.retirer.titre', { titre: f.title })}
                            onClick={() => void toggleFavorite(m)}
                          >
                            {t('accueil.retirer')}
                          </button>
                        </div>
                      </div>
                      <button
                        className="dl-open"
                        aria-label={t('accueil.fiche.titre', { titre: f.title })}
                        title={t('accueil.fiche.titre', { titre: f.title })}
                        onClick={() => void loadChapters(m)}
                      />
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {sousVueCollection === 'historique' && (shelfCharge ? (
          <div className="manga-grid" aria-busy="true" aria-label={t('accueil.chargement')}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="manga squelette-carte" key={i} aria-hidden="true">
                <div className="manga-open">
                  <span className="cover">
                    <span className="thumb" />
                  </span>
                  <span className="label" />
                </div>
              </div>
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="empty">
            <p className="empty-title">{t('lectures.vide.titre')}</p>
            <p className="muted">{t('lectures.vide.note')}</p>
            <button className="btn btn-primary" onClick={() => goTab('catalog')}>
              {t('lectures.explorer')}
            </button>
          </div>
        ) : historiqueAffiche.length === 0 ? (
          <p className="muted">
            {t('collection.recherche.vide', { q: collectionQuery.trim() })}
          </p>
        ) : (
          <div className="dl-grid" data-guide="downloads-list">
            {historiqueAffiche.map((h) => (
              <article className="dl-card ouvrable" key={`${h.source}|${h.manga_url}`}>
                <Vignette jeton={h.cover_token} titre={h.title} />
                <div className="dl-body">
                  <h3 className="dl-title">{h.title}</h3>
                  <span className="muted dl-meta">
                    {h.source}
                    {h.chapter_title ? ` · ${h.chapter_title}` : ''}
                  </span>
                  <span className="muted dl-meta">
                    {t('accueil.page.sur', {
                      p: h.page_index + 1,
                      n: h.page_count || '?',
                      quand: depuis(t, h.read_at),
                    })}
                  </span>
                  <div className="dl-actions">
                    <button
                      className="btn btn-primary"
                      disabled={readerLoading}
                      onClick={() => void resumeReading(h)}
                    >
                      {readerLoading ? t('accueil.ouverture') : t('accueil.reprendre')}
                    </button>
                    <button
                      className="btn btn-ghost"
                      aria-label={t('accueil.oublier.titre', { titre: h.title })}
                      title={t('accueil.oublier.titre', { titre: h.title })}
                      onClick={() => {
                        void invoke('forget_history', {
                          source: h.source,
                          mangaUrl: h.manga_url,
                        })
                          .then(() => refreshShelf())
                          .catch((e) => setError(t('erreur.purge', { raison: String(e) })));
                      }}
                    >
                      {t('accueil.oublier')}
                    </button>
                  </div>
                </div>
                <button
                  className="dl-open"
                  aria-label={t('accueil.fiche.titre', { titre: h.title })}
                  title={t('accueil.fiche.titre', { titre: h.title })}
                  onClick={() => void loadChapters(mangaDepuisHistorique(h))}
                />
              </article>
            ))}
          </div>
        ))}

        {sousVueCollection === 'signets' && (
          <>
            {signets.length === 0 ? (
              <div className="empty">
                <p className="empty-title">{t('collection.signets.vide')}</p>
                <p className="muted">{t('collection.signets.vide.note')}</p>
              </div>
            ) : signetsAffiches.length === 0 ? (
              <p className="muted">
                {t('collection.recherche.vide', { q: collectionQuery.trim() })}
              </p>
            ) : (
            <div className="bm-list" data-guide="lectures-bookmarks">
              {signetsAffiches.map((b) => (
                <div
                  className="bm"
                  key={`${b.source}|${b.manga_url}|${b.chapter_url}|${b.page_index}`}
                >
                  <span className="bm-cover">
                    <Vignette jeton={b.cover_token} titre={b.title} />
                  </span>
                  <span className="bm-text">
                    <b>{b.title}</b>
                    <span className="muted">
                      {b.source}
                      {b.chapter_title ? ` · ${b.chapter_title}` : ''} ·{' '}
                      {t('accueil.page.sur', {
                        p: b.page_index + 1,
                        n: b.page_count,
                        quand: depuis(t, b.created_at),
                      })}
                    </span>
                  </span>
                  <button className="btn" onClick={() => void ouvrirSignet(b)}>
                    {t('accueil.rouvrir')}
                  </button>
                  <button
                    className="btn btn-ghost"
                    onClick={() => {
                      const avant = signets;
                      setSignets(avant.filter((x) => !memeSignet(x, b)));
                      void invoke('remove_bookmark', {
                        source: b.source,
                        mangaUrl: b.manga_url,
                        chapterUrl: b.chapter_url,
                        pageIndex: b.page_index,
                      })
                        .then(() => refreshSignets())
                        .catch((e) => {
                          setSignets(avant);
                          setError(t('erreur.signet', { raison: String(e) }));
                        });
                    }}
                  >
                    {t('accueil.retirer')}
                  </button>
                </div>
              ))}
            </div>
            )}
          </>
        )}
      </main>
    );
  }


  // ---------- Vue : Téléchargements ----------
  if (tab === 'downloads' && !reader) {
    const savedQueue = loadSavedQueue();
    const totalChapters = library.reduce((n, i) => n + i.downloaded, 0);
    const totalBytes = library.reduce((n, i) => n + i.sizeBytes, 0);
    const partiels = library.filter((i) => !i.complete).length;
    return (
      <main>
        <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}
        <header className="page-head">
          <h1>{t('nav.telechargements')}</h1>
        </header>

        {error && <p className="error">{error}</p>}

        {/* Tâche 2.4 — import d'un dossier de webtoon.
         *
         *  Le bouton est **avant** la liste : l'écran « aucun webtoon » est
         *  précisément celui où l'utilisateur a le plus besoin d'importer, et
         *  un bouton sous un texte de vide serait invisible. */}
        <section className="panel import" data-guide="downloads-import">
          <h2>{t('import.titre')}</h2>
          <p className="muted">{t('import.note')}</p>
          <div className="row-actions">
            <button
              className="btn btn-primary"
              onClick={() => void importerDossier()}
              disabled={importEnCours}
            >
              {importEnCours ? t('import.en.cours') : t('import.dossier.choisir')}
            </button>
            {importRapport && (
              <button className="btn btn-ghost" onClick={() => setImportRapport(null)}>
                {t('import.rapport.fermer')}
              </button>
            )}
          </div>

          {importRapport && (
            <div className="import-rapport">
              <p>
                {importRapport.importes > 1
                  ? t('import.rapport.ok', {
                      n: importRapport.importes,
                      titre: importRapport.titre,
                    })
                  : t('import.rapport.ok1', { titre: importRapport.titre })}
              </p>
              {importRapport.refuses.length > 0 && (
                <>
                  <p className="muted">
                    {importRapport.refuses.length > 1
                      ? t('import.rapport.refuses', { n: importRapport.refuses.length })
                      : t('import.rapport.refuse1')}
                  </p>
                  <ul className="refus-list">
                    {importRapport.refuses.map(([nom, refus]) => (
                      <li key={nom}>
                        <code>{nom}</code>
                        <span className="refus-motif">{motifRefus(t, refus)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {/* Le chemin de destination est annoncé : l'import a copié les
                  fichiers, donc l'utilisateur doit savoir où — et c'est aussi
                  *comment* il vérifie que rien n'a été écrit ailleurs. */}
              <p className="muted import-dir">
                <code>{cheminLisible(importRapport.dir)}</code>
              </p>
            </div>
          )}
        </section>

        {chapitresVisibles && (
          <DialogueModal
            className="confirm"
            labelledBy="chapitres-titre"
            onClose={() => setChapitresVisibles(null)}
          >
            <h2 id="chapitres-titre">{chapitresVisibles.title}</h2>
            {chapitresVisibles.chapters.length === 0 ? (
              <p className="muted">{t('telechargements.chapitres.aucun')}</p>
            ) : (
              <div className="chap-list">
                {chapitresVisibles.chapters.map((c) => (
                  <button
                    key={c.file}
                    className="btn"
                    onClick={() => {
                      const cible = chapitresVisibles;
                      setChapitresVisibles(null);
                      void openLocalChapter(cible, c);
                    }}
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            )}
            <div className="alert-actions">
              <button className="btn btn-ghost" onClick={() => setChapitresVisibles(null)}>
                {t('telechargements.verification.fermer')}
              </button>
            </div>
          </DialogueModal>
        )}

        {savedQueue && savedQueue.items.length > 0 && !queueRunning && (
          <section className="panel resume">
            <h2>{t('telechargements.file.interrompue')}</h2>
            <p className="muted">
              {t('telechargements.file.interrompue.note', {
                n: savedQueue.items.length,
                s: savedQueue.items.length > 1 ? 's' : '',
              })}
            </p>
            {/* Les noms des webtoons en attente : sans eux, « Reprendre la
                file » engage un travail dont on ne sait rien. Mesuré le
                2026-11-02 : le panneau annonçait « 4 webtoons » sans en
                nommer un seul. */}
            <ul className="queue-noms">
              {savedQueue.items.map((m) => (
                <li key={`${m.source}|${m.url}`}>{m.title}</li>
              ))}
            </ul>
            <div className="alert-actions">
              <button className="btn btn-primary" onClick={resumeQueue}>
                {t('telechargements.file.reprendre')}
              </button>
              <button className="btn btn-ghost" onClick={forgetQueue}>
                {t('telechargements.file.abandonner')}
              </button>
            </div>
          </section>
        )}

        {queue.length > 0 && (
          <section className="panel queue">
            <h2>{t('telechargements.file')}</h2>
            {queueRunning ? (
              <button className="btn" onClick={cancelQueueNow} title={t('telechargements.pause.note')}>
                {t('telechargements.pause')}
              </button>
            ) : (
              <button className="btn btn-ghost" onClick={() => setQueue([])}>
                {t('telechargements.effacer.file')}
              </button>
            )}
            <div className="queue-list">
              {queue.map((q) => {
                // La barre avance AUSSI dans le chapitre courant : sans sa
                // fraction de pages, elle saute d'un cran par chapitre et
                // semble figée pendant des minutes sur un gros volume.
                const enCours = progressParSource.get(q.source);
                const fraction = enCours && enCours.total > 0 ? enCours.page / enCours.total : 0;
                const pct =
                  q.total > 0
                    ? Math.min(100, Math.round(((q.done + q.skipped + fraction) / q.total) * 100))
                    : 0;
                return (
                  <div className="queue-row" key={q.key}>
                    <div className="queue-head">
                      <span className="queue-title">{q.title}</span>
                      <span className={`badge state-${q.state.replace('é', 'e')}`}>
                        {q.state === 'pause'
                          ? t('telechargements.pause.etat')
                          : q.state}
                      </span>
                    </div>
                    <div className="progress">
                      <div className="progress-bar" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="queue-detail">
                      {q.total > 0
                        ? `${t(
                            q.done + q.skipped === 1 && q.total === 1
                              ? 'telechargements.chapitres.compte1'
                              : 'telechargements.chapitres.compte',
                            { n: q.done + q.skipped, total: q.total },
                          )}${q.skipped > 0 ? ` (${q.skipped} ${t('telechargements.deja.la')})` : ''}${q.failed > 0 ? ` · ${q.failed} ${t('telechargements.en.echec')}` : ''}`
                        : q.current
                          ? q.current
                          : t('telechargements.preparation')}
                      {/* Le compteur de chapitres dit ce qui est **fini** ; le
                          nom du chapitre en cours dit seulement sur quoi la
                          file travaille. Les pages ne sont plus affichées ici :
                          mesuré le 2026-10-18, elles apparaissaient deux fois
                          (ligne de file + paragraphe en dessous) et ne disent
                          rien sur l'avancement d'un lot de 45 chapitres. */}
                      {q.state === 'téléchargement'
                        ? enCours?.chapter
                          ? ` · ${enCours.chapter}${
                              enCours.total > 0
                                ? ` · ${t('telechargements.pages.compte', {
                                    n: enCours.page,
                                    total: enCours.total,
                                  })}`
                                : ''
                            }`
                          : ''
                        : q.current
                          ? ` · ${q.current}`
                          : ''}
                      {/* La cause de l'échec, quand il y en a une. Mesuré le
                          2026-10-09 : elle était calculée puis **jetée**, donc
                          un téléchargement de 40 chapitres échouant au 37ᵉ
                          n'affichait que « 37/40 chapitres · 1 en échec » —
                          sans dire lequel ni pourquoi. */}
                      {q.raison ? (
                        <span className="queue-raison">{q.raison}</span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {bibliothequeCharge ? (
          // `.dl-grid`, et non `dl-list` : mesuré le 2026-10-09, la classe
          // n'était **définie nulle part**. Le squelette ne suivait donc aucune
          // géométrie, et `.dl-card` à l'intérieur n'était pas mis en grille —
          // les trois cartes s'empilaient au lieu de s'aligner sur la vraie
          // liste. Même famille que `note-ok` : une classe utilisée et jamais
          // définie est invisible, parce qu'une classe inconnue ne casse rien.
          // La porte `pnpm styles:check` le cherche désormais.
          <div className="dl-grid" aria-busy="true" aria-label={t('telechargements.chargement')}>
            {Array.from({ length: 3 }).map((_, i) => (
              <div className="dl-card squelette-ligne" key={i} aria-hidden="true" />
            ))}
          </div>
        ) : library.length === 0 ? (
          <div className="empty">
            <p className="empty-title">{t('telechargements.vide.titre')}</p>
            <p className="muted">{t('telechargements.vide.note')}</p>
            <button className="btn btn-primary" onClick={() => goTab('catalog')}>
              {t('lectures.explorer')}
            </button>
          </div>
        ) : (
          <>
            <section className="dl-stats" aria-label={t('telechargements.recap')}>
              <div className="dl-stat">
                <b>{library.length}</b>
                <span>
                  {t('telechargements.stat.webtoons', {
                    s: library.length > 1 ? 's' : '',
                  })}
                </span>
              </div>
              <div className="dl-stat">
                <b>{totalChapters}</b>
                <span>{t('telechargements.stat.chapitres')}</span>
              </div>
              <div className="dl-stat">
                <b>{formatTaille(totalBytes)}</b>
                <span>{t('telechargements.stat.disque')}</span>
              </div>
              <div className="dl-stat">
                <b>{partiels}</b>
                <span>{t('telechargements.stat.a.completer')}</span>
              </div>
            </section>

            <div className="band">
              <span>{t('telechargements.vos.webtoons')}</span>
              <button
                className="btn btn-ghost band-action"
                disabled={queueRunning || viderEnCours}
                title={queueRunning ? t('telechargements.vider.file') : undefined}
                onClick={() => setViderConfirme(true)}
              >
                {t('telechargements.vider')}
              </button>
            </div>

            <div className="dl-grid">
              {library.map((item) => {
                const pct =
                  item.totalChapters > 0
                    ? Math.round((item.downloaded / item.totalChapters) * 100)
                    : 100;
                return (
                  <article className="dl-card" key={item.dir}>
                    {/* Pas de couverture enregistrée (téléchargements
                        antérieurs à la colonne `coverUrl` de meta.json) : une
                        pastille d'initiale vaut mieux qu'un rectangle vide, qui
                        se lit comme une image cassée. */}
                    <Vignette jeton={item.coverToken} titre={item.title} />
                    <div className="dl-body">
                      <h3 className="dl-title">{item.title}</h3>
                      <span className="muted dl-meta">
                        {item.source} ·{' '}
                        {item.totalChapters > 0
                          ? // `1/1 chapitre` et non `1/1 chapitres` : le
                            // singulier ne vaut que si **les deux** compteurs
                            // valent 1. `1/3 chapitres` est correct en
                            // français — mesuré : l'import d'un dossier d'un
                            // seul chapitre affichait « 1/1 chapitres », parce
                            // qu'une clé unique ne peut pas porter le pluriel.
                            item.downloaded === 1 && item.totalChapters === 1
                            ? t('telechargements.chapitres.compte1', {
                                n: item.downloaded,
                                total: item.totalChapters,
                              })
                            : t('telechargements.chapitres.compte', {
                                n: item.downloaded,
                                total: item.totalChapters,
                              })
                          : item.downloaded > 1
                            ? t('telechargements.chapitres.sans.total', { n: item.downloaded })
                            : t('telechargements.chapitres.sans.total1')}{' '}
                        · {formatTaille(item.sizeBytes)}
                      </span>
                      <div className="progress">
                        <div className="progress-bar" style={{ width: `${pct}%` }} />
                      </div>
                      <span className={`badge ${item.complete ? 'state-termine' : 'state-attente'}`}>
                        {item.complete ? t('telechargements.etat.termine') : t('telechargements.etat.partiel')}
                      </span>
                      <div className="dl-actions">
                        {/* Tâche 2.3 : un `.cbz` téléchargé doit se lire DANS
                            l'application. Avant, il fallait l'ouvrir dans un autre
                            logiciel — le lecteur passait toujours par le moteur. */}
                        {item.chapters.length > 0 && (
                          <>
                            <button
                              className="btn btn-primary"
                              onClick={() => void openLocalChapter(item, item.chapters[0])}
                            >
                              {t('telechargements.lecture.lancer')}
                            </button>
                            {item.chapters.length > 1 && (
                              <button
                                className="btn"
                                onClick={() => setChapitresVisibles(item)}
                                aria-label={t('telechargements.chapitres.ouvrir')}
                              >
                                {t('telechargements.chapitres.ouvrir')} ({item.chapters.length})
                              </button>
                            )}
                            {/* Suppression **étroite** : seul le chapitre lu
                                jusqu'à la dernière page peut partir (règle
                                testée dans `lib/nettoyage-telechargements`).
                                Un `.cbz` supprimé ne revient pas. */}
                            <button className="btn" onClick={() => void preparerNettoyage(item)}>
                              {t('telechargements.nettoyage.bouton')}
                            </button>
                          </>
                        )}
                        {!item.complete && item.downloaded > 0 && (
                          <button
                            className="btn"
                            disabled={queueRunning}
                            onClick={() => void resumeManga(item)}
                          >
                            {t('telechargements.file.reprendre')}
                          </button>
                        )}
                        <button className="btn btn-ghost" onClick={() => setDeleteTarget(item)}>
                          {t('libelle.supprimer')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {deleteTarget && (
          <DialogueModal
            className="confirm"
            labelledBy="confirm-titre"
            onClose={() => setDeleteTarget(null)}
          >
            <h3 id="confirm-titre">
              {t('telechargements.supprimer.titre', { nom: deleteTarget.title })}
            </h3>
            <p className="muted">
              {t('telechargements.supprimer.note', {
                n: deleteTarget.downloaded,
                poids: formatTaille(deleteTarget.sizeBytes),
              })}
            </p>
            <div className="alert-actions">
              <button
                className="btn btn-danger"
                onClick={() => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  void removeDownload(target);
                }}
              >
                {t('telechargements.supprimer.definitif')}
              </button>
              <button className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
                {t('telechargements.annuler')}
              </button>
            </div>
          </DialogueModal>
        )}

        {nettoyage && (
          <DialogueModal
            className="confirm"
            labelledBy="nettoyage-titre"
            onClose={() => setNettoyage(null)}
          >
            <h3 id="nettoyage-titre">{t('telechargements.nettoyage.titre')}</h3>
            <p className="muted">
              {t('telechargements.nettoyage.note', { chapitre: nettoyage.chapitre })}
            </p>
            <div className="alert-actions">
              <button className="btn btn-danger" onClick={() => void confirmerNettoyage()}>
                {t('telechargements.nettoyage.confirmer')}
              </button>
              <button className="btn btn-ghost" onClick={() => setNettoyage(null)}>
                {t('telechargements.annuler')}
              </button>
            </div>
          </DialogueModal>
        )}

        {viderConfirme && (
          <DialogueModal
            className="confirm"
            labelledBy="confirm-vider-titre"
            onClose={() => setViderConfirme(false)}
          >
            <h3 id="confirm-vider-titre">{t('telechargements.vider.titre')}</h3>
            <p className="muted">
              {t('telechargements.vider.note', {
                n: library.length,
                s: library.length > 1 ? 's' : '',
                chapitres: totalChapters,
                poids: formatTaille(totalBytes),
              })}
            </p>
            <div className="alert-actions">
              <button
                className="btn btn-danger"
                onClick={() => {
                  setViderConfirme(false);
                  void removeAllDownloads();
                }}
              >
                {t('telechargements.vider.definitif')}
              </button>
              <button className="btn btn-ghost" onClick={() => setViderConfirme(false)}>
                {t('telechargements.annuler')}
              </button>
            </div>
          </DialogueModal>
        )}
      </main>
    );
  }

  // ---------- Vue : lecteur ----------
if (reader) {
    const { pages, index, chapter } = reader;
    // Signet présent sur la page affichée : l'état du bouton du lecteur.
    const marque = pageMarquee();
    // Voisins dans l'ordre de `chapters` : exactement la borne des raccourcis
    // N (suivant = index + 1) et P (précédent = index - 1), pour que les
    // flèches du dock et le clavier ne puissent pas diverger.
    const indexChapitre = chapters.findIndex((c) => c.url === chapter.url);
    const chapitrePrecedent = indexChapitre > 0 ? chapters[indexChapitre - 1] : null;
    const chapitreSuivant =
      indexChapitre >= 0 && indexChapitre < chapters.length - 1
        ? chapters[indexChapitre + 1]
        : null;
    // Position 1-based dans la série (0 = inconnue) : c'est ce que l'utilisateur
    // veut lire, « chapitre 3 sur 12 », pas seulement le titre du sélecteur.
    const positionChapitre = indexChapitre + 1;
    // Pages montrées en mode pagé (une, ou deux en double page).
    const afficheesPage = pagesAfficheesMode(index, pages.length, modeLecture);
    const pasPage = pasNavigation(modeLecture);
    return (
      <main
        className="reader pleine-largeur"
        // Un clic n'importe où dans la zone de lecture ramène le dock rangé
        // par le défilement (demandé le 2026-12-19).
        onClick={() => setDockLecteur(true)}
      >
        {/* `renderSuperpositions()` n'est rendu qu'après l'AppBar, pas ici — le
            chargeur de chapitre, lui, est aussi utile dans le lecteur (changement
            de chapitre via le sélecteur). */}
        {renderChargement()}
        {guideBouton && (
          <button
            className="guide-bouton guide-bouton-lecteur"
            type="button"
            onClick={ouvrirGuideManuel}
            aria-label={t('guide.ouvrir')}
            title={t('guide.ouvrir')}
          >
            {'?'}
          </button>
        )}
        {guideOuvert && (
          <GuideOverlay
            onClose={() => setGuideOuvert(false)}
            onNavigate={naviguerDepuisGuide}
          />
        )}
        <LecteurBarre
          dockVisible={dockLecteur}
          titre={reader.mangaTitre || openManga?.title}
          horsLigne={reader.horsLigne ?? false}
          chapter={chapter}
          chapters={chapters}
          chapitrePrecedent={chapitrePrecedent}
          chapitreSuivant={chapitreSuivant}
          positionChapitre={positionChapitre}
          modeLecture={modeLecture}
          changerModeLecture={changerModeLecture}
          pasPage={pasPage}
          optionsOuvertes={optionsLecteur}
          basculerOptions={() => setOptionsLecteur((v) => !v)}
          autoActif={autoActif}
          basculerAuto={basculerAuto}
          vitesseAuto={vitesseAuto}
          changerVitesseAuto={changerVitesseAuto}
          chapterLabel={chapterLabel}
          index={index}
          totalPages={pages.length}
          pagesEnErreur={pagesEnErreur.size}
          marque={marque}
          pleinEcran={pleinEcran}
          railOuvert={railOuvert}
          zoom={zoom}
          pageJump={pageJump}
          readerLoading={readerLoading}
          setPageJump={setPageJump}
          closeReader={closeReader}
          retourSource={retourSource}
          basculerSignet={basculerSignet}
          scrollToPage={scrollToPage}
          basculerPleinEcran={basculerPleinEcran}
          basculerRail={basculerRail}
          changeZoom={changeZoom}
          jumpToPage={jumpToPage}
          openReader={openReader}
          t={t}
        />

        <div
          className="reader-progress"
          role="progressbar"
          aria-valuenow={index + 1}
          aria-valuemin={1}
          aria-valuemax={pages.length}
          aria-label={t('lecteur.page.sur', { n: index + 1, total: pages.length })}
        >
          <div
            className="reader-progress-fill"
            style={{ width: `${((index + 1) / Math.max(1, pages.length)) * 100}%` }}
          />
        </div>

        {modeLecture.mode === 'webtoon' ? (
          <LecteurBande
            pages={pages}
            largeurImage={largeurImage}
            hauteurs={hauteurs}
            offsets={offsets}
            dimsPages={dimsPages}
            bandeVirtualisable={bandeVirtualisable}
            bandeHauteur={bandeHauteur}
            fenetre={fenetre}
            admisAffiches={admisAffiches}
            pagesDecodees={pagesDecodees}
            pagesEnErreur={pagesEnErreur}
            index={index}
            reprisePages={reprisePages}
            railOuvert={railOuvert}
            railFenetre={railFenetre}
            stripRef={stripRef}
            railRef={railRef}
            stripImages={stripImages}
            observateurBande={observateurBande}
            setPagesEnErreur={noterPagesEnErreur}
            setPagesDecodees={setPagesDecodees}
            setAdmis={setAdmis}
            noterDims={noterDims}
            pageSrc={pageSrc}
            changeZoom={changeZoom}
            zoom={zoom}
            scrollToPage={scrollToPage}
            onScrollBande={onScrollBande}
            onScrollRail={onScrollRail}
            chapitreSuivant={chapitreSuivant}
            ouvrirChapitre={openReader}
            chapterLabel={chapterLabel}
            readerLoading={readerLoading}
            t={t}
          />
        ) : (
          <LecteurPage
            pages={pages}
            affichees={afficheesPage}
            ajustement={modeLecture.ajustement}
            sens={modeLecture.sens}
            reprisePages={reprisePages}
            pageSrc={pageSrc}
            pagesEnErreur={pagesEnErreur}
            setPagesEnErreur={noterPagesEnErreur}
            t={t}
          />
        )}
      </main>
    );
  }

  // ---------- Vue : chapitres ----------
  if (openManga) {
    // Un téléchargement peut être actif sur ce webtoon : l'afficher. Le reste
    // du monde (présuppression de la file, file active) vit ailleurs.
    const progress = progressParSource.get(openManga.source) ?? null;
    const pct = progress && progress.total > 0 ? Math.round((progress.page / progress.total) * 100) : 0;
    // Lot lancé depuis cette fiche : il se compte en chapitres, pas en pages.
    const lotIci =
      lotChapitres && lotChapitres.url === openManga.url && lotChapitres.source === openManga.source
        ? lotChapitres
        : null;
    // Compteur « lus » de la fiche : on ne compte que les chapitres présents
    // dans la liste actuelle, sinon un chapitre retiré de la source laisserait
    // un lu fantôme (le Rust borne déjà, ici on veut le même chiffre affiché).
    const chapitresLus = chapters.reduce((n, c) => (lus.has(c.url) ? n + 1 : n), 0);
    // La barre du lot avance aussi DANS le chapitre courant : le compteur de
    // chapitres seul saute d'un cran toutes les minutes et semble figé.
    const fractionChapitre = progress && progress.total > 0 ? progress.page / progress.total : 0;
    const largeur = lotIci
      ? lotIci.total > 0
        ? Math.min(100, Math.round(((lotIci.done + fractionChapitre) / lotIci.total) * 100))
        : 0
      : progress?.done
        ? 100
        : pct;
    // `info` peut être en retard sur les chapitres : on affiche ce qu'on a.
    const fiche = info ?? openManga;
    const rows = infoRows(info, t);
    const summary = plainText(info?.description);
    // Détails chargés mais rien d'exploitable, sur une source scriptée : le
    // dire. Mesuré le 2026-12-19 sur `custom:rimuscan` (site déménagé) :
    // description vide, 0 genre, aucune couverture → la fiche n'affichait
    // rien du tout, ce qui se lit « l'app perd les détails » alors que c'est
    // la source qui n'en donne plus.
    const sourcePerso =
      openManga.source.startsWith('custom:') ||
      (sources.find((s) => s.name === openManga.source)?.custom ?? false);
    const sansDetails = !!info && !summary && rows.length === 0 && sourcePerso;
    return (
      <main>
        <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}
        <button className="crumb" onClick={backToSource}>
          {'←'} {nomSourceParNom(openManga.source)}
        </button>
        <header className="page-head">
          <h1>{openManga.title}</h1>
          <span className="sub">{nomSourceParNom(openManga.source)}</span>
          <button
            className={`btn fav-toggle${isFavorite(fiche) ? ' on' : ''}`}
            aria-pressed={isFavorite(fiche)}
            onClick={() => void toggleFavorite(fiche)}
          >
            {isFavorite(fiche) ? t('fiche.dans.favoris') : t('fiche.ajouter.favori')}
          </button>
        </header>

        {/* **La reprise, sur la fiche.** Mesuré le 2026-10-09 : revenir sur un
            webtoon déjà lu ne montrait rien — ni le dernier chapitre, ni un
            moyen d'y retourner. Le lecteur écrivait pourtant sa position dans
            l'historique, et rien ne la relisait ici.

            C'est un bouton, pas un texte : l'information seule obligerait à
            chercher le chapitre dans une liste de 200. Un clic y va.

            Chapitre absent de la liste affichée : elle peut venir du cache
            disque d'une session précédente, écrit avant la publication de ce
            chapitre (chantier perf 2026-10-19). On repose donc la question au
            réseau une fois, avant de dire « introuvable » — un clic muet est
            le pire résultat pour une reprise (l'ancien garde-fou sortait en
            silence, sans même un message). */}
        {repriseUtile(progression) && chapters.length > 0 && (
          <button
            className="btn btn-primary reprendre"
            onClick={() => {
              // `repriseUtile` garantit un `chapter_url` non vide à l'exécution,
              // mais le type de la charge utile reste `string | null`.
              const cibleUrl = progression.chapter_url;
              if (!cibleUrl) return;
              // **La page mémorisée fait partie de la reprise.** Mesuré le
              // 2026-10-23 : ce bouton appelait `openReader(c)`, soit
              // `openReaderAt(c, 0)` — le bon chapitre, toujours à la page 1,
              // alors que la carte de l'accueil (`resumeReading`) reprenait
              // bien à `h.page_index`. L'utilisateur relisait depuis le début
              // en croyant « reprendre ». Le pli (`Math.min` dans
              // `openReaderAt`) borne déjà un index qui dépasserait.
              const ciblePage = progression.page_index;
              const c = chapters.find((x) => x.url === cibleUrl);
              if (c) {
                void openReaderAt(c, ciblePage);
                return;
              }
              void (async () => {
                const retrouve = await chapitreParUrlFrais(fiche, cibleUrl);
                if (retrouve) void openReaderAt(retrouve, ciblePage);
                else setError(t('erreur.reprise.introuvable'));
              })();
            }}
          >
            {progression.chapter_title
              ? t('fiche.reprendre.chapitre', { chapitre: progression.chapter_title })
              : t('fiche.reprendre')}
          </button>
        )}

        {/* La catégorie n'a de sens que si le titre est déjà favori : on ne
            propose pas de classer ce qu'on n'a pas choisi de garder. */}
        {isFavorite(fiche) && (
          <div className="cat-pick">
            <label className="field" htmlFor="fiche-categorie">
              {t('fiche.categorie')}
              <select
                id="fiche-categorie"
                value={favoriDe(fiche)?.category_id ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  void choisirCategorie(fiche, v === '' ? null : Number(v));
                }}
              >
                <option value="">{t('fiche.sans.categorie')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {categories.length === 0 && (
              <p className="muted">
                {t('libelle.categories.vides')}
              </p>
            )}
          </div>
        )}

        {/* Mesuré le 2026-10-18 : pour une source perso sans résumé ni
            métadonnées, la carte mesurait 1210×268 — une ligne « Source » à
            `<dd>` vide et ~900 px de blanc. La ligne vide part avec le filtre
            de `infoRows`, et `coverUrl` seul ne déclenche plus la carte : une
            fiche sans contenu ne rend plus un encart quasi vide. */}
        {(summary || rows.length > 0) && (
          <section className="sheet">
            {/* Le jeton de la carte d'origine sert de repli : mesuré le
                2026-12-19 (LELMANGA, ouverte depuis la découverte), `details`
                ne renvoie pas toujours de couverture, donc la fiche n'en
                affichait aucune alors que la carte juste cliquée en avait une.
                `info` prime quand il la fournit ; sinon on garde celle qu'on
                avait déjà sous les yeux. */}
            {(fiche.coverToken ?? openManga.coverToken) && (
              <Vignette
                jeton={fiche.coverToken ?? openManga.coverToken}
                titre={fiche.title}
                classe="sheet-cover"
              />
            )}
            <div className="sheet-body">
              {summary && <p className="sheet-desc">{summary}</p>}
              {rows.length > 0 && (
                <dl className="info-table">
                  {rows.map((r) => (
                    <div className="info-row" key={r.label}>
                      <dt>{r.label}</dt>
                      <dd>{r.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </section>
        )}

        {sansDetails && <p className="muted">{t('fiche.sans.details')}</p>}

        {error && <p className="error">{error}</p>}

        {chapters.length > 0 && (
          <p className="count">
            {/* Le pluriel se construit dans le dictionnaire, pas ici : le
                français et l'anglais n'ont pas la même règle (« 1 chapitre »
                mais « 1 chapter » s'écrit pareil, « 2 chapitres » ne s'écrit
                pas comme « 2 chapters »… et surtout `{n > 1 ? 's' : ''}`
                ment dans une des deux langues). Clés séparées, conformément à la
                convention déjà appliquée aux notifications. */}
            {checked.size === 0
              ? chapters.length === 1
                ? t('chapitres.compte1', { n: chapters.length, k: checked.size })
                : t('chapitres.compte', { n: chapters.length, k: checked.size })
              : checked.size === 1
                ? t('chapitres.compte.selection1', { n: chapters.length, k: checked.size })
                : t('chapitres.compte.selection', { n: chapters.length, k: checked.size })}
            {' · '}
            {t('chapitres.lus', { n: chapitresLus, total: chapters.length })}
          </p>
        )}

        <div className="dl-bar">
          <button
            className="btn btn-primary"
            disabled={downloading || checked.size === 0}
            onClick={downloadSelected}
          >
            {downloading ? t('dl.en.cours') : t('dl.selection', { n: checked.size })}
          </button>
          <div className="pick-bar" role="group" aria-label={t('lia.selection.rapide')}>
            <span className="pick-label">
              {chapterQuery
                ? t('chapitres.selection.scope.filtre')
                : t('chapitres.selection.scope.tous')}
            </span>
            <input
              type="number"
              min={1}
              max={Math.max(1, filteredChapters.length)}
              value={pickCount}
              onChange={(e) => setPickCount(Number(e.target.value))}
              aria-label={t('libelle.selection.nb', { n: pickCount })}
            />
            <button className="btn btn-ghost" onClick={() => pickChapters('last')}>
              {t('chapitre.pick.derniers', { n: pickCount })}
            </button>
            <button className="btn btn-ghost" onClick={() => pickChapters('first')}>
              {t('chapitre.pick.premiers', { n: pickCount })}
            </button>
            <button className="btn btn-ghost" onClick={() => pickChapters('all')}>
              {t('libelle.tout')}
            </button>
            <button className="btn btn-ghost" onClick={() => pickChapters('none')}>
              {t('libelle.aucun')}
            </button>
          </div>
          <div className="pick-bar" role="group" aria-label={t('lia.lecture.rapide')}>
            <button
              className="btn btn-ghost"
              disabled={chapitresLus === chapters.length}
              onClick={() => void marquerToutLu(true)}
            >
              {t('chapitres.tout.lu')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={chapitresLus === 0}
              onClick={() => void marquerToutLu(false)}
            >
              {t('chapitres.tout.non.lu')}
            </button>
          </div>
          <input
            className="search chapter-search"
            type="search"
            aria-label={t('lia.filtrer')}
            placeholder={t('lia.filtrer.court')}
            value={chapterQuery}
            onChange={(e) => setChapterQuery(e.target.value)}
          />
        </div>

        {lotIci || progress ? (
          <div className="progress" role="status">
            <div className="progress-bar" style={{ width: `${largeur}%` }} />
            <span>
              {lotIci
                ? `${t(
                    lotIci.done === 1 && lotIci.total === 1
                      ? 'telechargements.chapitres.compte1'
                      : 'telechargements.chapitres.compte',
                    { n: lotIci.done, total: lotIci.total },
                  )}${progress && !progress.done ? ` · ${progress.chapter}${progress.total > 0 ? ` · ${t('telechargements.pages.compte', { n: progress.page, total: progress.total })}` : ''}` : ''}${
                    lotIci.failed > 0
                      ? ` · ${lotIci.failed} ${t('telechargements.en.echec')}`
                      : ''
                  }`
                : progress
                  ? progress.done
                  ? t('telechargements.etat.termine')
                    : progress.total > 0
                      ? `${progress.chapter} — page ${progress.page}/${progress.total} (${pct}%)`
                      : `${progress.chapter} — préparation…`
                  : ''}
            </span>
          </div>
        ) : null}

        {loading && chapters.length === 0 ? (
          /* Même principe que le catalogue, mesuré le 2026-10-06 : le
           * squelette de chapitre faisait 193 × **44** px et la vraie ligne
           * 193 × **62** px, sans enfant des deux côtés. 18 px d'écart sur
           * chaque ligne, donc la liste se décalait d'un cran à l'arrivée.
           * Ici la ligne reproduit les **trois enfants** réels (case, numéro,
           * bouton de téléchargement) avec la même structure.
           */
          <div
            className="chapter-grid"
            aria-busy="true"
            aria-label={t('chapitres.chargement')}
          >
            {Array.from({ length: CHAPITRES_SQUELETTE }).map((_, i) => (
              <div className="chapter-cell squelette-ligne" key={i} aria-hidden="true">
                <label className="chapter-check">
                  <input type="checkbox" checked={false} readOnly tabIndex={-1} />
                </label>
                {/* Les **deux** lignes de la vraie ligne : `.chapter-open`
                    empile `chapter-num` et `chapter-sub`. Avec une seule, la
                    ligne faisait 46 px au lieu de 62 — mesuré. */}
                <span className="chapter-open">
                  {/* Le contenu insécable est nécessaire : un `<span>` **vide**
                      dans un conteneur flex se réduit à 0 px (mesuré : ligne de
                      46 px au lieu de 62), donc il n'héritait d'aucune boîte de
                      ligne. Le texte est invisible via `color: transparent`. */}
                  <span className="chapter-num squelette-bloc">{' '}</span>
                  <span className="chapter-sub squelette-bloc">{' '}</span>
                </span>
                <span className="chapter-dl squelette-bloc" />
              </div>
            ))}
          </div>
        ) : (
          <div className="chapter-grid">
            {filteredChapters.slice(0, chapterLimit).map((c) => {
              const date = chapterDate(c);
              const on = checked.has(c.url);
              const lu = lus.has(c.url);
              // **Le chapitre courant est marqué.** Mesuré le 2026-10-09 :
              // aucun marqueur n'existait — ni classe, ni attribut — donc
              // relire la liste ne disait pas où on en était. L'utilisateur
              // devait se souvenir, ou compter.
              //
              // `data-courant` plutôt qu'une classe seule : un attribut se lit
              // dans le DOM (une sonde peut le vérifier), et `aria-current`
              // le rend annonçable par un lecteur d'écran. La classe, elle,
              // ne sert qu'au style.
              const courant = !!progression?.chapter_url && c.url === progression.chapter_url;
              return (
                <div
                  className={`chapter-cell${on ? ' on' : ''}${courant ? ' courant' : ''}${lu ? ' lu' : ''}`}
                  key={c.url}
                  data-courant={courant ? '' : undefined}
                  // Un survol est un signal d'intention : précharger `pages`
                  // pendant ce temps masque une partie des 11 299 ms mesurés
                  // sur un chapitre jamais lu (cf. `prechargerSurvol`).
                  onMouseEnter={() => programmerSurvol(c)}
                  onMouseLeave={annulerSurvol}
                  onFocus={() => programmerSurvol(c)}
                  onBlur={annulerSurvol}
                >
                  <label className="chapter-check">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleChapter(c.url)}
                      aria-label={t('libelle.selection.un', { chapitre: chapterLabel(c) })}
                    />
                  </label>
                  <button
                    className="chapter-open"
                    disabled={readerLoading}
                    onClick={() => void openReader(c)}
                    aria-label={
                      courant
                        ? t('libelle.chapitre.courant', { chapitre: chapterLabel(c) })
                        : `Lire ${chapterLabel(c)}`
                    }
                    // `aria-current="true"` et non `aria-selected` : ce n'est pas
                    // un onglet, c'est l'élément **actif** d'une liste. Confondu
                    // avec `aria-selected`, un lecteur d'écran annonce
                    // « sélectionné », ce qui décrit la case à cocher juste à
                    // côté et non la position de lecture.
                    aria-current={courant ? 'true' : undefined}
                  >
                    <span className="chapter-num">{chapterShort(c)}</span>
                    <span className="chapter-sub">
                      {date ?? chapterLabel(c)}
                      {/* La mention « vous êtes ici ». Sans elle, le seul
                          signe est une couleur — invisible pour qui ne la
                          distingue pas, et absent pour un lecteur d'écran.
                          Le nombre de pages lues est inclu : il dit où
                          reprendre, pas seulement quel chapitre. */}
                      {c.premium && (
                        // Mention **textuelle**, comme « vous êtes ici » :
                        // une couleur seule serait invisible pour qui ne la
                        // distingue pas. Mesuré le 2026-10-13 : l'API des
                        // images répond 403 « Accès non autorisé » sur un
                        // chapitre premium, et 200 sur un chapitre gratuit —
                        // sans distinction liée au compte. Le dire ici évite
                        // d'ouvrir un chapitre qui ne se lira pas.
                        <span className="chapter-premium">
                          {t('libelle.chapitre.premium')}
                        </span>
                      )}
                      {courant && (
                        <span className="chapter-ici">
                          {progression && repriseUtile(progression) && progression.page_count > 0
                            ? t('libelle.chapitre.en.cours', {
                                page: progression.page_index + 1,
                                total: progression.page_count,
                              })
                            : t('libelle.chapitre.ici')}
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    className={`chapter-lu${lu ? ' on' : ''}`}
                    onClick={() => void toggleLu(c.url)}
                    aria-pressed={lu}
                    aria-label={
                      lu
                        ? t('libelle.marquer.non.lu', { chapitre: chapterLabel(c) })
                        : t('libelle.marquer.lu', { chapitre: chapterLabel(c) })
                    }
                    title={lu ? t('libelle.non.lu') : t('libelle.lu')}
                  >
                    {lu ? '✓' : '○'}
                  </button>
                  <button
                    className="chapter-dl"
                    onClick={() => void downloadChapter(c)}
                    aria-label={t('libelle.telecharger.un', { chapitre: chapterLabel(c) })}
                    title={t('libelle.telecharger')}
                  >
                    ↓
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {!loading && chapters.length > 0 && filteredChapters.length === 0 && (
          <p className="muted">{t('libelle.chapitre.introuvable', { q: chapterQuery })}</p>
        )}

        {!loading && chapters.length === 0 && !error && (
          <p className="muted">{t('fiche.chapitres.vide')}</p>
        )}

        {filteredChapters.length > chapterLimit && (
          <button
            className="btn btn-more"
            onClick={() => setChapterLimit((n) => n + CHAPTER_STEP)}
          >
            {t('chapitre.afficher.plus', {
              n: filteredChapters.length - chapterLimit,
            })}
          </button>
        )}
      </main>
    );
  }

  // ---------- Vue : webtoons d'une source ----------
  if (selected) {
    return (
      <main>
        <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}
        <button className="crumb" onClick={backToCatalog}>
          {'←'} {t('nav.catalogues')}
        </button>
        <header className="page-head">
          <h1>{nomSource(selected)}</h1>
          <span className="sub">{selected.lang.toUpperCase()}</span>
        </header>

        <div className="source-search">
          <input
            className="search"
            type="search"
            aria-label={t('libelle.recherche.aria')}
            placeholder={t('libelle.recherche.placeholder')}
            value={mangaQuery}
            onChange={(e) => setMangaQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void searchInSource();
            }}
          />
          <button className="btn" onClick={searchInSource} disabled={loading}>
            {t('libelle.rechercher')}
          </button>
        </div>

        {tags.length > 0 && (
          <div className="chips" role="group" aria-label={t('fiche.genres')}>
            {(tagsExpanded ? tags : tags.slice(0, TAGS_SHOWN)).map((t) => (
              <button
                key={t.key}
                className="chip"
                aria-pressed={activeTags.includes(t.key)}
                onClick={() => toggleTag(t.key)}
              >
                {t.title}
              </button>
            ))}
            {activeTags.length > 0 && (
              <button className="chip chip-clear" onClick={clearTags}>
                {t('filtre.effacer', { n: activeTags.length })}
              </button>
            )}
            {tagsTotal > TAGS_SHOWN && (
              <>
                <span className="muted chips-note">
                  {t('filtre.genres.total', { n: tagsTotal })}
                </span>
                {tagsExpanded ? (
                  <button className="chip chip-more" onClick={() => setTagsExpanded(false)}>
                    {t('filtre.genres.reduire')}
                  </button>
                ) : (
                  <button className="chip chip-more" onClick={() => setTagsExpanded(true)}>
                    {t('filtre.genres.voir.reste', { n: tagsTotal - TAGS_SHOWN })}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <div className="select-bar">
          {selectMode ? (
            <>
              <span className="muted">
                {picked.size === 1
                  ? t('selection.webtoon1', { n: picked.size })
                  : t('selection.webtoon', { n: picked.size })}
              </span>
              <div className="select-actions">
                <button
                  className="btn btn-ghost"
                  onClick={() => setPicked(new Set(latest.map(mangaKey)))}
                >
                  {t('libelle.tout')}
                </button>
                <button className="btn btn-ghost" onClick={leaveSelectMode}>
                  {t('libelle.annuler')}
                </button>
                <button
                  className="btn btn-primary"
                  disabled={picked.size === 0}
                  onClick={startQueue}
                >
                  {/* Une file vivante n'interdit plus de cocher : le bouton
                      enfile la demande au bout de la file (mesuré : avant, le
                      label « Téléchargement. » cachait un clic muet). */}
                  {queueRunning
                    ? t('dl.ajouter.file', { n: picked.size })
                    : t('dl.compter', { n: picked.size })}
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="muted">{t('source.chapitres.vide')}</span>
              <div className="select-actions">
                <label className="recent-toggle">
                  <input
                    type="checkbox"
                    checked={showRecent}
                    onChange={(e) => setShowRecent(e.target.checked)}
                  />
                  <span>{t('source.chapitres.nombre')}</span>
                  {/* Le compteur « n/taille du catalogue » a disparu avec la
                      borne du 2026-10-17 : la marche ne vise plus toutes les
                      cartes, donc ce rapport annonçait un progrès qui n'arrive
                      jamais. Reste l'état utile : combien de requêtes en vol. */}
                  {recentBusy > 0 && (
                    <span className="muted">{t('recent.en.cours', { n: recentBusy })}</span>
                  )}
                </label>
                <button className="btn" onClick={() => setSelectMode(true)} disabled={latest.length === 0}>
                  {t('libelle.selectionner')}
                </button>
              </div>
            </>
          )}
        </div>

        {queueRunning &&
          queue
            .filter((q) => q.state === 'téléchargement')
            .map((q) => (
              <div key={q.key} className="progress" role="status">
                <div
                  className="progress-bar"
                  style={{
                    width: `${
                      q.total > 0 ? Math.round(((q.done + q.skipped) / q.total) * 100) : 15
                    }%`,
                  }}
                />
                <span>
                  {q.title}
                  {q.total > 0
                    ? ` — ${t(
                        q.done + q.skipped === 1 && q.total === 1
                          ? 'telechargements.chapitres.compte1'
                          : 'telechargements.chapitres.compte',
                        { n: q.done + q.skipped, total: q.total },
                      )}`
                    : ''}
                </span>
              </div>
            ))}

        {/* Le bandeau ne s'affiche que pour un **challenge** : il porte les
            boutons d'action (« Résoudre », « C'est fait, réessayer »,
            « Annuler »), ce n'est pas une notification. Toute erreur simple
            part en toast en bas — demande du 2026-10-11, après un bandeau
            d'erreur resté en haut jusqu'au changement de source suivant. */}
        {/* Le bandeau est indexé sur `challenge` seul, pas sur `error` : sa
            durée de vie EST la durée du challenge. Mesuré le 2026-10-11 :
            indexé sur `error`, le bandeau disparaissait dès que le bouton
            « Résoudre » remettait l'erreur à zéro — et emportait avec lui le
            bouton de secours. Le message retombe sur le libellé du challenge
            si `error` a été effacé entre-temps. */}
        {selected && challenge && (
          <div className="alert">
            <p>
              {error
                ? describeError(error, selected.name, t)
                : t('erreur.verification', { source: nomSource(selected) })}
            </p>
            <p className="muted">{t('libelle.verification.note')}</p>
            <div className="alert-actions">
              <button
                className="btn btn-primary"
                disabled={challengeBusy}
                onClick={() => void startChallenge()}
              >
                {t('libelle.verification.resoudre')}
              </button>
              <button
                className="btn"
                disabled={challengeBusy}
                onClick={() => void applyChallenge()}
              >
                {t('libelle.verification.applique')}
              </button>
              <button className="btn btn-ghost" onClick={() => void cancelChallenge()}>
                {t('libelle.annuler')}
              </button>
            </div>
          </div>
        )}
          {latest.length > 0 && (
          <div className="list-bar">
            <p className="count">
              {latest.length === 1
                ? t('catalogue.webtoon1', { n: latest.length })
                : t('catalogue.webtoon', { n: latest.length })}
              {loading ? ' — chargement…' : ''}
            </p>
            <div className="chips" role="group" aria-label={t('tri.titre')}>
              {TRIS.map((option) => (
                <button
                  key={option.value}
                  className="chip"
                  aria-pressed={tri === option.value}
                  onClick={() => setTri(option.value)}
                >
                  {t(option.cle)}
                </button>
              ))}
            </div>
          </div>
        )}

        {loading && latest.length === 0 ? (
          /* Squelette **de la même forme que la carte réelle**.
           *
           * Mesuré le 2026-10-06 : le catalogue met 2,3 s à se remplir, et
           * l'ancien squelette (un simple rectangle `.skeleton` dans un `.grid`)
           * mesurait 234 × 351 px alors que la vraie carte mesurait 188 × 328 :
           * **46 px d'écart en largeur**, 0 enfant contre 2. Au moment où les
           * séries arrivaient, toute la grille se réorganisait — c'est pire
           * qu'un écran vide, parce que l'œil suit un contenu qui bouge.
           *
           * Donc on réutilise les **mêmes classes** que la carte réelle, avec
           * des blocs vides à la place du contenu. La géométrie vient alors du
           * même CSS, donc elle ne peut pas diverger : `.cover` + `.thumb` (ratio
           * 2:3) et `.label` (2 lignes réservées) sont exactement ceux du
           * contenu.
           *
           * Le nombre suit aussi la grille : `minmax(170px, 1fr)` donne 3
           * colonnes sur un écran étroit, donc 6 cartes — pas 8, qui forçaient
           * une ligne supplémentaire à remplir puis à disparaître.
           */
          <>
          <div className="manga-grid" aria-busy="true" aria-label={t('catalogue.chargement')}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="manga squelette-carte" key={i} aria-hidden="true">
                <div className="manga-open">
                  <span className="cover">
                    <span className="thumb" />
                  </span>
                  <span className="label" />
                </div>
              </div>
            ))}
          </div>
          {/* Un chargement qui dure doit dire ce qu'il attend, et ce que
              l'utilisateur peut faire. Sans ceci, la grille reste vide sans
              explication pendant qu'une fenêtre de vérification Cloudflare est
              ouverte à côté — mesuré le 2026-10-16 : 60 s, 0 bandeau, 0
              notification. Le seuil est mesuré, pas choisi au jugé : voir
              `lib/chargement-long.ts`. */}
          {attenteDepasseLeSeuil(attenteMs) && (
            <p className="muted note" role="status">
              {t('source.chargement.long')}
            </p>
          )}
          </>
        ) : (
          <div className="manga-grid">
            {latestTrie.map((m) => {
              const key = mangaKey(m);
              const isPicked = picked.has(key);
              return (
                <div
                  key={key}
                  data-manga-key={key}
                  className={`manga${selectMode ? ' pickable' : ''}${isPicked ? ' picked' : ''}`}
                  onClick={fermerInfobulle}
                  onMouseEnter={(e) => entrerSurvol(m, e.currentTarget)}
                  onMouseLeave={fermerInfobulle}
                  onFocus={(e) => entrerSurvol(m, e.currentTarget)}
                  onBlur={(e) => {
                    if (
                      !(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))
                    ) {
                      fermerInfobulle();
                    }
                  }}
                >
                  {/* La carte est un `div` et non un `button` : le bouton favori
                      est un frère, pas un enfant (un bouton dans un bouton est
                      du HTML invalide et casse l'hydratation). */}
                  <button
                    className="manga-open"
                    aria-pressed={selectMode ? isPicked : undefined}
                    onClick={() => (selectMode ? togglePick(m) : loadChapters(m))}
                  >
                    <span className="cover">
                      <Vignette jeton={m.coverToken} titre={m.title} />
                      {m.contentRating === 'ADULT' && (
                        <span className="card-adult" title={t('carte.adulte.titre')}>
                          {t('carte.adulte')}
                        </span>
                      )}
                      {cardTotal[key] > 0 && (
                        // Une clé, UN seul nombre. Mesuré le 2026-10-09 :
                        // `t('…compte', { n, total })` recevait **le même**
                        // nombre deux fois, donc l'infobulle affichait
                        // « 7/7 chapitres » — une fraction qui n'en est pas une.
                        // Le badge porte déjà le compte ; l'infobulle doit dire
                        // ce que ce compte veut dire, pas le répéter en fraction.
                        <span
                          className="card-count"
                          title={t('telechargements.chapitres.nouveaux', { n: cardTotal[key] })}
                        >
                          {t('carte.chapitres', { n: cardTotal[key] })}
                        </span>
                      )}
                    </span>
                    <span className="label">{m.title}</span>
                  </button>
                  <button
                    className={`fav-btn${isFavorite(m) ? ' on' : ''}`}
                    aria-pressed={isFavorite(m)}
                    aria-label={
                      isFavorite(m)
                        ? `Retirer ${m.title} des favoris`
                        : `Ajouter ${m.title} aux favoris`
                    }
                    title={isFavorite(m) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    onClick={() => void toggleFavorite(m)}
                  >
                    ♥
                  </button>
                  {selectMode && (
                    <span className="pick" aria-hidden="true">
                      {isPicked ? '✓' : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {latest.length === 0 && !loading && !error && (
          <p className="muted">{t('source.vide')}</p>
        )}

        {hasMore && (
          <button
            className="btn btn-more"
            onClick={() => loadSource(selected, latestOffset, { tags: activeTags, query: mangaQuery })}
            disabled={loading}
          >
            {loading ? (
              <span className="loader-inline">
                <span className="roue" aria-hidden="true" />
                {t('recherche.chargement')}
              </span>
            ) : (
              <>{t('recherche.voir.plus', { n: latest.length })}</>
            )}
          </button>
        )}
      </main>
    );
  }

// ---------- Vue : accueil ----------
  // Reprise de lecture, favoris, mode incognito.
  if (tab === 'home' && !reader) {
    // Nom lisible d'une source : les sources personnalisées portent un
    // `displayName` distinct de leur identifiant (leçon du 2026-10-07 —
    // « le nom qu'une source porte n'est pas son identifiant »).
    const nomAfficheSource = (nom: string) =>
      sources.find((s) => s.name === nom)?.displayName ?? nom;
    return (
      <main>
        <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}
        <header className="page-head">
          <h1>{t('nav.accueil')}</h1>
        </header>

        {error && <p className="error">{error}</p>}

        {/* Découverte de l'accueil (2026-12-18) : « À la une » puis la grille.
         *  Tout vient d'un même tirage (`chargerDecouverte`) : les premières
         *  cartes sont « À la une », la grande carte est celle choisie par le
         *  clic sur une petite, la suite alimente la grille bornée. Le message
         *  de chargement ne s'affiche que tant qu'aucune carte n'est arrivée :
         *  un nouveau tirage par-dessus l'ancien garde l'écran rempli.
         *  Le survol réutilise l'infobulle commune (`entrerSurvol`), comme les
         *  favoris — une carte de découverte n'a ni résumé ni genres, donc le
         *  `details` de complétion part au premier survol. */}
        {cartesDecouverte.length === 0 ? (
          // Le bandeau reste visible même à vide : sans lui, un tirage qui ne
          // rend rien (toutes les sources tirées mortes) se lisait comme
          // « l'accueil n'a pas changé » — mesuré le 2026-12-19.
          <>
            <div className="band">{t('accueil.decouverte.titre')}</div>
            <p className="muted">
              {decouverteCharge
                ? t('accueil.decouverte.chargement')
                : t('accueil.decouverte.vide')}
            </p>
          </>
        ) : (
          <>
            <section className="une" aria-label={t('accueil.une.titre')}>
              <div className="band">
                {t('accueil.une.titre')}
                <span className="muted">{t('accueil.une.choisir')}</span>
              </div>
              {/* Grande carte et sélecteur côte à côte : la carte prend la
                  place restante, les miniatures forment une colonne de deux
                  à sa droite (sous elle en fenêtre étroite). */}
              <div className="une-corps">
              {uneCourante && (
                <article
                  className="une-carte"
                  onClick={fermerInfobulle}
                  onMouseEnter={(e) => entrerSurvol(uneCourante, e.currentTarget)}
                  onMouseLeave={fermerInfobulle}
                  onFocus={(e) => entrerSurvol(uneCourante, e.currentTarget)}
                  onBlur={(e) => {
                    if (
                      !(
                        e.relatedTarget instanceof Node &&
                        e.currentTarget.contains(e.relatedTarget)
                      )
                    ) {
                      fermerInfobulle();
                    }
                  }}
                >
                  <span className="une-couverture">
                    <Vignette jeton={uneCourante.coverToken} titre={uneCourante.title} />
                  </span>
                  {/* La clé remonte le bloc quand la sélection change : c'est ce
                      qui rejoue l'animation d'apparition, sinon React le garde
                      en place et seul le texte change. */}
                  <div className="une-info" key={uneCle ?? 'une'}>
                    <h3 className="une-titre">{uneCourante.title}</h3>
                    <span className="une-src muted">{nomAfficheSource(uneCourante.source)}</span>
                    {/* Statut, auteur, genres, note : les mêmes lignes que la
                        fiche (`infoRows`), sans la source déjà écrite
                        au-dessus. */}
                    {uneDetails && (
                      <div className="une-meta">
                        {infoRows(uneDetails, t)
                          .filter((r) => r.label !== t('fiche.source'))
                          .slice(0, 4)
                          .map((r) => (
                            <span className="une-meta-ligne" key={r.label}>
                              <b>{r.label}</b> {r.value}
                            </span>
                          ))}
                      </div>
                    )}
                    {plainText(uneDetails?.description).length > 0 && (
                      <p className="une-desc">{plainText(uneDetails?.description)}</p>
                    )}
                  </div>
                  {/* La carte entière ouvre la fiche : le bouton est un frère du
                      contenu, en surimpression (cf. `.dl-open`) — un bouton dans
                      un bouton serait du HTML invalide. */}
                  <button
                    className="une-open"
                    aria-label={t('accueil.une.ouvrir', { titre: uneCourante.title })}
                    title={t('accueil.une.ouvrir', { titre: uneCourante.title })}
                    onClick={() => void loadChapters(uneCourante)}
                  />
                  {/* Nombre de chapitres, même pastille que les cartes du
                      catalogue : un nombre nu sur la couverture, dans les deux
                      langues (pas de pluriel à accorder). */}
                  {comptesDecouverte[`${uneCourante.source}|${uneCourante.url}`] !== undefined && (
                    <span className="card-count">
                      {comptesDecouverte[`${uneCourante.source}|${uneCourante.url}`]}
                    </span>
                  )}
                </article>
              )}
              <div className="une-selector" role="group" aria-label={t('accueil.une.choisir')}>
                {cartesUne.map((m, i) => (
                  <button
                    key={mangaKey(m)}
                    className={`une-mini${i === uneIndexEffectif ? ' on' : ''}`}
                    aria-pressed={i === uneIndexEffectif}
                    aria-label={t('accueil.une.selection', { titre: m.title })}
                    title={t('accueil.une.selection', { titre: m.title })}
                    onClick={() => setUneIndex(i)}
                  >
                    <Vignette jeton={m.coverToken} titre={m.title} />
                  </button>
                ))}
              </div>
              </div>
            </section>

            <section aria-label={t('accueil.decouverte.titre')}>
              <div className="band">
                {t('accueil.decouverte.titre')}
                <span className="muted">{t('accueil.decouverte.sous.titre')}</span>
              </div>
              <div className="dec-grid" data-guide="home-discovery">
                {cartesGrille.map((m, i) => (
                  <div
                    key={mangaKey(m)}
                    className={`manga dec-${taillesGrille[i]}`}
                    // Clé stable pour la fenêtre visible, jamais l'index.
                    data-manga-key={mangaKey(m)}
                    // Entrée en cascade : bornée aux premières cartes, sinon les
                    // dernières attendraient plusieurs secondes.
                    style={{ animationDelay: `${Math.min(i, 12) * DELAI_CASCADE_MS}ms` }}
                    onClick={fermerInfobulle}
                    onMouseEnter={(e) => entrerSurvol(m, e.currentTarget)}
                    onMouseLeave={fermerInfobulle}
                    onFocus={(e) => entrerSurvol(m, e.currentTarget)}
                    onBlur={(e) => {
                      if (
                        !(
                          e.relatedTarget instanceof Node &&
                          e.currentTarget.contains(e.relatedTarget)
                        )
                      ) {
                        fermerInfobulle();
                      }
                    }}
                  >
                    <button
                      className="manga-open"
                      aria-label={t('accueil.fiche.titre', { titre: m.title })}
                      onClick={() => void loadChapters(m)}
                    >
                      <span className="cover">
                        <Vignette jeton={m.coverToken} titre={m.title} />
                      </span>
                      <span className="label">{m.title}</span>
                      <span className="recent-line fav-src">{nomAfficheSource(m.source)}</span>
                    </button>
                    {comptesDecouverte[`${m.source}|${m.url}`] !== undefined && (
                      <span className="card-count">
                        {comptesDecouverte[`${m.source}|${m.url}`]}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {/* « Charger plus » : une passe de plus s'ajoute à la grille.
                  Désactivé pendant la passe, pour ne pas empiler deux tirages. */}
              <button
                className="btn btn-ghost dec-plus"
                disabled={decouvertePlusEnCours}
                onClick={() => void chargerPlusDecouverte()}
              >
                {decouvertePlusEnCours
                  ? t('accueil.decouverte.chargement')
                  : t('accueil.decouverte.plus')}
              </button>
            </section>
          </>
        )}

      </main>
    );
  }

  // Une recherche globale en cours, avec des résultats, ou terminée avec un
  // résumé : dans les trois cas le catalogue montre les résultats, pas les
  // tuiles de langue.
  const rechActif = rechBusy || rechResultats.length > 0 || rechResume !== null;

  // ---------- Vue : catalogue ----------
  // Le squelette ne s'affiche que si aucune source n'est encore arrivée : les
  // relances de fond (1,5 s / 4 s) remettent le drapeau à vrai sans rien
  // montrer, la liste étant déjà là.
  const chargementCatalogue = sourcesChargement && sources.length === 0;
  return (
    <main>
      <AppBar tab={tab} onTab={goTab} />{renderSuperpositions()}

      <header className="page-head">
        <h1>{t('nav.catalogues')}</h1>
        <span className="sub">
          {chargementCatalogue
            ? t('catalogue.chargement.sources')
            : t('catalogue.sources.disponibles', { n: visibleSources.length })}
          {!chargementCatalogue && sourcesOff.length > 0
            ? ` · ${t('catalogue.sources.desactivees', {
                n: sourcesOff.length,
                // `{s}` porte le pluriel, comme les deux autres appels de la même
                // famille. Sans lui, l'en-tête affichait « 8 désactivée{s} »
                // (mesuré le 2026-10-08) : le gabarit a un `{s}`, l'appel ne le
                // fournissait pas.
                s: sourcesOff.length > 1 ? 's' : '',
              })}`
            : ''}
        </span>
      </header>

      {/* Recherche globale — AU-DESSUS du filtre de sources, parce que c'est
          l'action que le mot « catalogue » suggère : y chercher un webtoon. Le
          filtre par nom reste en dessous pour parcourir les 1370 sources.
          Longueur minimale de 2 caractères, alignée sur `LONGUEUR_MIN` côté
          Rust : la porte réelle est là, ceci n'est qu'une affordance.

          **Étiquette visible, obligatoire ici.** Les deux champs sont des
          `type="search"` côte à côte, et un placeholder disparaît dès la
          première frappe : l'ambiguïté revient (audit du 2026-10-15, F4). Le
          libellé reste donc dans le DOM au lieu d'être une simple
          `aria-label`. Le nom accessible vient de l'association, donc
          l'`aria-label` est retiré — deux noms pour un champ est le même
          défaut que deux champs pour un nom. */}
      <section className="recherche-globale">
        <label className="recherche-libelle" htmlFor="recherche-globale-champ">
          {t('catalogue.recherche.libelle')}
        </label>
        <div className="row-actions">
        <input
          id="recherche-globale-champ"
          className="search"
          type="search"
          placeholder={t('catalogue.recherche.placeholder')}
          value={rechQuery}
          onChange={(e) => setRechQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && rechQuery.trim().length >= 2) {
              void lancerRechercheGlobale();
            }
          }}
        />
        <button
          className="btn"
          onClick={() => void lancerRechercheGlobale()}
          disabled={rechBusy || rechQuery.trim().length < 2}
        >
          {rechBusy ? (
            <span className="loader-inline">
              <span className="roue" aria-hidden="true" />
              {t('catalogue.recherche.attente')}
            </span>
          ) : (
            t('catalogue.recherche.lancer')
          )}
        </button>
        {/* Langue des sources interrogées : le filtre se fait sur la liste
            réellement active, et Rust garde l'intersection. */}
        <select
          aria-label={t('catalogue.recherche.langue')}
          title={t('catalogue.recherche.langue')}
          value={rechLang}
          onChange={(e) => setRechLang(e.target.value)}
        >
          <option value="all">{t('catalogue.recherche.toutes.langues')}</option>
          {/* `langs` commence par « all » (il sert aussi aux puces du
              catalogue) : le retenter ici affichait deux fois la même option. */}
          {langs
            .filter((code) => code !== 'all')
            .map((code) => (
              <option key={code} value={code}>
                {code.toUpperCase()}
              </option>
            ))}
        </select>
        {rechActif && (
          <button className="btn btn-ghost" onClick={effacerRecherche}>
            {t('catalogue.recherche.effacer')}
          </button>
        )}
        </div>
        {rechRecents.length > 0 && (
          <div className="chips" role="group" aria-label={t('catalogue.recherche.recents')}>
            {rechRecents.map((terme) => (
              <button key={terme} className="chip" onClick={() => setRechQuery(terme)}>
                {terme}
              </button>
            ))}
          </div>
        )}
      </section>

      {rechActif ? (
        <section className="recherche-resultats">
          <p className="count">
            {t('catalogue.recherche.pour', { q: rechQuery })}
            {' · '}
            {rechResultats.length === 1
              ? t('catalogue.recherche.resultats1', { n: rechResultats.length })
              : t('catalogue.recherche.resultats', { n: rechResultats.length })}
          </p>

          {rechResultats.length === 0 && (
            <p className="muted">
              {rechBusy ? (
                <span className="loader-inline">
                  <span className="roue" aria-hidden="true" />
                  {t('catalogue.recherche.attente')}
                </span>
              ) : (
                t('catalogue.recherche.vide')
              )}
            </p>
          )}

          {rechResultats.length > 0 && (
            <>
              <div className="manga-grid">
                {rechResultats.slice(0, rechAffiches).map((m) => {
                  const key = mangaKey(m);
                  return (
                    <div
                      key={key}
                      className="manga"
                      data-manga-key={key}
                      onClick={fermerInfobulle}
                      onMouseEnter={(e) => entrerSurvol(m, e.currentTarget)}
                      onMouseLeave={fermerInfobulle}
                      onFocus={(e) => entrerSurvol(m, e.currentTarget)}
                      onBlur={(e) => {
                        if (
                          !(
                            e.relatedTarget instanceof Node &&
                            e.currentTarget.contains(e.relatedTarget)
                          )
                        ) {
                          fermerInfobulle();
                        }
                      }}
                    >
                      {/* Même structure que la grille du catalogue
                          (`.manga` > `.manga-open` > `.cover` + `.label`) : la
                          géométrie vient du même CSS, donc elle ne peut pas
                          diverger — cf. la leçon du squelette en §14. */}
                      <button className="manga-open" onClick={() => ouvrirResultat(m)}>
                        <span className="cover">
                          <Vignette jeton={m.coverToken} titre={m.title} />
                          {m.contentRating === 'ADULT' && (
                            <span className="card-adult" title={t('carte.adulte.titre')}>
                              {t('carte.adulte')}
                            </span>
                          )}
                        </span>
                        <span className="label">{m.title}</span>
                        {/* Le nom de la source est OBLIGATOIRE ici : un même
                            webtoon existe sur plusieurs sources, et sans lui
                            l'utilisateur ne saurait pas sur laquelle il va
                            tomber. */}
                        <span className="recent-line">{nomSourceParNom(m.source)}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {rechAffiches < rechResultats.length && (
                <button
                  className="btn btn-more"
                  onClick={() => setRechAffiches((n) => n + RECHERCHE_PAGE)}
                >
                  {t('catalogue.recherche.voir.plus')}
                </button>
              )}
            </>
          )}

          {rechResume && (
            <p className="muted note">
              {rechResume.sources_interrogees === 1
                ? t('catalogue.recherche.interrogees1', {
                    n: rechResume.sources_interrogees,
                  })
                : t('catalogue.recherche.interrogees', {
                    n: rechResume.sources_interrogees,
                  })}
              {' · '}
              {rechResume.sources_en_echec === 1
                ? t('catalogue.recherche.echec1', { n: rechResume.sources_en_echec })
                : t('catalogue.recherche.echec', { n: rechResume.sources_en_echec })}
              {rechResume.partielle ? ` · ${t('catalogue.recherche.partielle')}` : ''}
            </p>
          )}
        </section>
      ) : (
        <>

      <input
        className="search"
        type="search"
        aria-label={t('catalogue.rechercher')}
        placeholder={t('catalogue.rechercher')}
        value={nameFilter}
        onChange={(e) => {
          setNameFilter(e.target.value);
          setShownSources(48);
        }}
      />

      <div className="chips" data-guide="catalog-options" role="group" aria-label={t('reglages.langue')}>
        {langs.map((code) => (
          <button
            key={code}
            className="chip"
            onClick={() => {
              setLang(code);
              setShownSources(48);
            }}
            aria-pressed={code === lang}
          >
            {code === 'all' ? t('catalogue.langue.toutes') : code.toUpperCase()}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}

      {sourcesOff.length > 0 && (
        <div className="row-actions">
          <label
            className="recent-toggle"
            title={t('catalogue.desactivees.note')}
          >
            <input
              type="checkbox"
              checked={voirDesactives}
              onChange={(e) => {
                setVoirDesactives(e.target.checked);
                setShownSources(48);
              }}
            />
            <span>
              {t('catalogue.desactivees.afficher', {
                n: sourcesOff.length,
                s: sourcesOff.length > 1 ? 's' : '',
              })}
            </span>
          </label>
          <button className="btn btn-ghost" onClick={() => void reactiverToutes()}>
            {t('catalogue.reactiver.tout')}
          </button>
        </div>
      )}

      {enTiles ? (
        <>
          <p className="count">
            {chargementCatalogue
              ? t('catalogue.chargement.sources')
              : t('catalogue.compte.langues', {
                  n: visibleSources.length,
                  langs: langCounts.length,
                })}
          </p>

          {/* S2.3 — card « Sources importées », AVANT les tuiles de langues.
              Mesuré le 2026-07 : placée après la grille, elle tombait sous la
              ligne de flottaison (19 tuiles de langues, 4 rangées) et son
              existence ne se voyait pas — c'est le retour utilisateur qui l'a
              révélé, la sonde DOM la trouvait sans la voir.

              C'est un <section> et non une tuile <button> : elle contient des
              boutons (ouvrir une source, importer), et deux <button> imbriqués
              seraient du HTML invalide — cf. AGENTS.md §14. */}
          {epingleesTiles.length > 0 && (
            <>
              <div className="band">
                {t('catalogue.epinglees')}
                <span className="muted">{epingleesTiles.length}</span>
              </div>
              <div className="grid" data-guide="catalog-sources">
                {epingleesTiles.map(renderSourceSlot)}
              </div>
            </>
          )}
          <div className="lang-grid" data-guide="catalog-custom" aria-busy={chargementCatalogue || undefined}>
            <button
              className="lang-tile import-card"
              data-card-perso=""
              onClick={() => {
                setVueSourcesPerso(true);
                setLang('perso');
              }}
            >
              <b>{t('sources.perso.titre')}</b>
              <span className="lang-nom">{t('sources.perso.note')}</span>
              <span className="muted">
                {t('catalogue.import.compte', {
                  n: sourcesImportees.length,
                  s: sourcesImportees.length > 1 ? 's' : '',
                })}
              </span>
            </button>

            {chargementCatalogue
              ? // Squelettes : 19 tuiles, le compte mesuré (19 langues + la card
                // perso ci-dessus). Mêmes classes que la tuile réelle — la
                // géométrie vient du même CSS et ne peut pas diverger (leçon
                // AGENTS.md §14 sur le squelette).
                Array.from({ length: 19 }, (_, i) => (
                  <div key={`sq-${i}`} className="lang-tile squelette" aria-hidden="true">
                    <span className="skeleton-row" />
                    <span className="skeleton-row demi" />
                    <span className="skeleton-row fin" />
                  </div>
                ))
              : langCounts.map(([code, n]) => (
              <button
                key={code}
                className="lang-tile"
                data-lang={code}
                onClick={() => {
                  setLang(code);
                  setShownSources(48);
                }}
              >
                <b>{code.toUpperCase()}</b>
                <span className="lang-nom">{NOMS_LANGUE[code] ?? code.toUpperCase()}</span>
                <span className="muted">
                  {n === 1 ? t('catalogue.source1', { n }) : t('catalogue.source', { n })}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="count">
            {chargementCatalogue ? (
              t('catalogue.chargement.sources')
            ) : (
              <>
                {filtered.length === 1
                  ? t('catalogue.source1', { n: filtered.length })
                  : t('catalogue.source', { n: filtered.length })}
                {nameFilter ? ` pour « ${nameFilter} »` : ''}
                {lang === 'perso' ? ` · ${t('sources.perso.titre')}` : ''}
                {lang !== 'all' && lang !== 'perso' ? ` · langue ${lang.toUpperCase()}` : ''}
              </>
            )}
          </p>

          {/* Vue des sources personnalisées : le bouton « importer » vit ici,
              pas dans la tuile (choix humain du 2026-09). Deux boutons dans la
              tuile l'imbriqué seraient du HTML invalide — AGENTS.md §14. */}
          {lang === 'perso' && (
            <div className="setting-bar">
              <button
                className="btn"
                disabled={importPersoEnCours}
                onClick={() => void importerSourcePerso()}
              >
                {importPersoEnCours ? t('sources.perso.en.cours') : t('sources.perso.importer')}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setLang('all');
                  setVueSourcesPerso(false);
                }}
              >
                {t('catalogue.bandeau.langues')}
              </button>
            </div>
          )}

          {chargementCatalogue ? (
            <div className="grid" aria-busy="true" aria-label={t('catalogue.chargement')}>
              {Array.from({ length: 48 }, (_, i) => (
                <div key={`sq-${i}`} className="slot" aria-hidden="true">
                  <span className="card squelette">
                    <span className="skeleton-row" />
                  </span>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty">
              <p className="empty-title">{t('catalogue.vide.titre')}</p>
              <p className="muted">
                {nameFilter
                  ? t('catalogue.vide.texte', { nom: nameFilter })
                  : t('catalogue.vide.langue')}{' '}
                {sourcesOff.length > 0 && (
                  <button
                    className="btn btn-ghost"
                    onClick={() => {
                      setVoirDesactives(true);
                      setShownSources(48);
                    }}
                  >
                    {t('catalogue.desactivees.afficher', {
                      n: sourcesOff.length,
                      s: sourcesOff.length > 1 ? 's' : '',
                    })}
                  </button>
                )}
              </p>
            </div>
          ) : (
            <>
              {filteredEpinglees.length > 0 && (
                <>
                  <div className="band">
                    {t('catalogue.epinglees')}
                    <span className="muted">{filteredEpinglees.length}</span>
                  </div>
                  <div className="grid">
                    {filteredEpinglees.map(renderSourceSlot)}
                  </div>
                </>
              )}
              <div className="band">
                {lang === 'all'
                  ? t('catalogue.bandeau.langues')
                  : `${lang.toUpperCase()} — ${NOMS_LANGUE[lang] ?? ''}`}
                <span className="muted">{filtered.length}</span>
              </div>

              <div className="grid">
                {filteredAutres.slice(0, shownSources).map(renderSourceSlot)}
              </div>

              {filtered.length > shownSources && (
                <button className="btn btn-more" onClick={() => setShownSources((n) => n + 48)}>
                  {t('sources.voir.plus', { n: filtered.length - shownSources })}
                </button>
              )}
            </>
          )}
        </>
      )}
        </>
      )}
    </main>
  );
}
