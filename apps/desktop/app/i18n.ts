"use client";

// i18n minimal, sans dépendance.
//
// Trois garanties, et c'est tout le but de ce fichier :
//  1. **Exhaustivité vérifiée par le compilateur.** `EN` est typé
//     `Record<CleFr, string>` : si une clé française n'a pas de traduction
//     anglaise, `pnpm typecheck` échoue. Impossible d'oublier une clé en
//     prod, contrairement à un dictionnaire `JSON` que rien ne vérifie.
//  2. **Aucune clé morte.** Une clé que rien n'affiche est un mensonge : elle
//     compte dans ledictionnaire, ne se voit nulle part, et donne l'impression
//     que l'écran est traduit. `pnpm i18n:check` échoue si une clé n'est
//     référencée par aucun `t()` dans `page.tsx`. Le type des arguments de `t()`
//     est volontairement `string` : une clé absente devient un **erreur de
//     compilation**, pas un repli silencieux sur une chaîne vide.
//  3. **Conversion possible par écrans.** `t()` retombe sur le français quand
//     une clé manque dans la langue active, donc convertir l'interface écran
//     par écran ne casse jamais l'application : le reste reste en français.
//
// La langue est une simple préférence d'affichage : elle vit dans
// `localStorage` (AGENTS.md §6, qui réserve SQLite aux données métier).

import { useSyncExternalStore } from "react";

export type Lang = "fr" | "en";

const LANG_KEY = "tatami.lang";

const FR = {
  // --- Navigation
  "nav.accueil": "Accueil",
  "nav.catalogues": "Catalogues",
  "nav.telechargements": "Téléchargements",
  "nav.parametres": "Paramètres",
  "app.nom": "Tatami",

  // --- Tri des titres d'une source
  "tri.source": "Ordre du site",
  "tri.az": "A → Z",
  "tri.za": "Z → A",
  "tri.titre": "Tri des titres",

  // --- Réglages : contenu
  "reglages.telechargement": "Téléchargement",
  "reglages.par.page": "Nombre de webtoons par page",
  "reglages.catalogues": "Catalogues affichés",
  "reglages.rating.suggestive": "Suggestive — défaut, exclut le contenu adulte",
  "reglages.rating.safe":
    "Safe — plusieurs sources renvoient alors zéro résultat",
  "reglages.rating.all": "Toutes — aucun filtre",
  "reglages.contenu": "Contenu",
  "reglages.contenu.affiche": "Contenu affiché",
  "reglages.contenu.note":
    "Une seule classification à la fois : les sources n’en acceptent pas plusieurs. Les sources qui n’exposent pas de classification ne sont pas filtrées.",

  // --- Réglages : catégories
  "reglages.categories": "Catégories de favoris",
  "reglages.categories.note":
    "Un favori appartient à une seule catégorie. Supprimer une catégorie ne supprime pas ses favoris : ils reviennent en « sans catégorie ».",
  "reglages.categories.vide": "Aucune catégorie pour l’instant.",
  "reglages.categories.nouvelle": "Nouvelle catégorie…",
  "reglages.categories.ajouter": "Ajouter",
  "reglages.categories.supprimer": "Supprimer",
  "reglages.categories.monter": "Monter la catégorie {nom}",
  "reglages.categories.descendre": "Descendre la catégorie {nom}",
  "reglages.categories.nom": "Nom de la catégorie {nom}",
  "reglages.categories.couleur": "Couleur de {nom}",
  "reglages.categories.favoris": "Favoris dans cette catégorie : {n}",

  // --- Réglages : réseau
  "reglages.reseau": "Réseau",
  "reglages.reseau.delai": "Délai avant abandon",
  "reglages.reseau.secondes": "{n} secondes",
  "reglages.reseau.note":
    "Certaines sources scannent tout leur catalogue avant de répondre (EXHENTA : 36 s). Au-delà du délai, la source est signalée hors service plutôt que de faire attendre.",

  // --- Notifications système (tâche 3.3) ---
  //
  // Les pluriels sont des **clés séparées**, jamais une clé unique : le français
  // et l'anglais n'ont pas la même règle, et « dans 1 séries » se voit.
  // Le corps est composé de fragments traduits séparément (`notif.c*` puis
  // `notif.s*`) plutôt que d'une phrase à deux accolades, parce qu'un pluriel
  // imbriqué dans une seule clé finit toujours par mentir sur l'une des deux
  // langues.
  "notif.titre": "Nouveaux chapitres",
  "notif.titre.panneau": "Notifications système",
  "notif.c1": "1 nouveau chapitre",
  "notif.cn": "{n} nouveaux chapitres",
  "notif.c1p": "1 nouveau chapitre ou plus",
  "notif.cnp": "{n} nouveaux chapitres ou plus",
  "notif.s1": "1 série",
  "notif.sn": "{s} séries",
  "notif.reglage": "Prévenir quand un passage en trouve",
  "notif.reglage.note":
    "Une seule alerte par passage, jamais une par chapitre. Couper cette option n’arrête pas la veille.",
  "notif.reglage.note2":
    "Tant que la fenêtre a le focus, l’alerte reste muette : le flux « mises à jour » de l’accueil montre déjà la même chose.",

  // --- Journaux de diagnostic (tâche 5.5) ---
  //
  // Les notes expliquent ce qui est conservé et ce qui est remplacé : une
  // promesse de confidentialité qu'on n'explique pas est une promesse qu'on ne
  // peut pas vérifier.
  "journal.titre": "Journaux de diagnostic",
  "journal.exporter": "Exporter un rapport",
  "journal.exporter.note":
    "Écrit un fichier texte dans vos Téléchargements, à joindre à un rapport de bug.",
  "journal.purger": "Supprimer les journaux",
  "journal.purger.note":
    "Supprime les journaux écrits sur le disque. Sans effet sur votre bibliothèque.",
  "journal.fait": "Rapport écrit : {chemin}",
  "journal.purge.ok": "{n} fichier(s) supprimé(s).",
  "journal.purge.rien": "Aucun journal à supprimer.",
  "journal.mention":
    "Le rapport contient vos comptes et vos identifiants de source, utiles au diagnostic. Vos URL de manga y sont remplacées par une empreinte.",
  "journal.echec": "Échec : {raison}",

  // --- Démarrage automatique (tâche 3.4) ---
  "demarrage.titre": "Démarrage automatique",
  "demarrage.reglage": "Lancer Tatami à l’ouverture de ma session",
  "demarrage.lecture": "Lecture de l’état du système…",
  "demarrage.indisponible":
    "Le système refuse d’enregistrer un démarrage automatique ; l’option reste indisponible.",
  "demarrage.note":
    "Indépendant de « fermer met dans la zone » : les deux réglages n’ont pas la même conséquence.",

  // --- Mise à jour de l'application (ADR 0020) ---
  "maj.titre": "Mises à jour",
  "maj.auto": "Rechercher les mises à jour au démarrage",
  "maj.auto.note":
    "Au plus une vérification toutes les 24 heures. La requête interroge la page des versions publiées sur GitHub, qui voit votre adresse IP ; rien d’autre n’est transmis.",
  "maj.version": "Version installée : {version}",
  "maj.dernier": "Dernière recherche : {date}",
  "maj.verifier": "Rechercher des mises à jour",
  "maj.verification": "Recherche en cours…",
  "maj.disponible": "La version {version} est disponible.",
  "maj.a.jour": "Tatami est à jour.",
  "maj.installer": "Télécharger et installer {version}",
  "maj.confirmer":
    "Tatami va se fermer, installer la version {version}, puis redémarrer. Continuer ?",
  "maj.telechargement": "Téléchargement de la mise à jour…",
  "maj.progression": "Téléchargement : {p} %",
  "maj.toast": "Mise à jour {version} disponible dans les Paramètres.",
  "maj.file.active":
    "Un téléchargement de chapitre est en cours : terminez-le avant d’installer une mise à jour, sinon la file serait perdue.",
  "maj.erreur.reseau":
    "La page des versions est injoignable. Vérifiez la connexion, puis réessayez.",
  "maj.erreur.signature":
    "La mise à jour n’a pas pu être vérifiée (signature absente ou invalide). Rien n’a été installé.",
  "maj.erreur.espace": "Il n’y a pas assez d’espace disque pour télécharger l’installeur.",
  "maj.erreur.droits":
    "Windows a refusé l’écriture du fichier téléchargé. Vérifiez les droits du dossier de téléchargement.",
  "maj.erreur.non.configure":
    "Cette version n'a pas de canal de mise à jour (configuration absente) : elle n'interroge pas le réseau.",
  "maj.erreur.inconnu": "La vérification a échoué. Réessayez plus tard.",

  // --- Zone de notification (tâche 3.4) ---
  //
  // Ces libellés sont **appliqués par Rust** via `set_libelles` : le menu est
  // créé par le cœur (pour qu'il existe même si la webview échoue), donc ses
  // textes viennent d'ici.
  "zone.ouvrir": "Ouvrir Tatami",
  "zone.quitter": "Quitter",

  // --- Durées (partagées par les réglages du planificateur) ---
  "duree.min": "{n} min",
  "duree.heure1": "1 h",
  "duree.heure": "{n} h",
  "duree.jour1": "1 jour",
  "duree.jour": "{n} jours",

  // --- Réglages du planificateur (tâche 3.5) ---
  "plan.titre": "Veille des nouveautés",
  "plan.chargement": "Lecture des réglages…",
  "plan.actif": "Chercher les nouveaux chapitres",
  "plan.dernier": "Dernière vérification : {quand}.",
  "plan.jamais":
    "Aucune vérification enregistrée depuis le lancement de la veille.",
  "plan.periode": "Fréquence",
  "plan.periode.valeur": "toutes les {duree}",
  // Accord en genre : « mise » est féminin, donc « 1 heure », pas « 1 h ».
  "plan.periode.heure1": "toutes les 1 heure",
  "plan.delai.source": "Délai entre deux requêtes à la même source",
  "plan.delai.valeur": "{n} s",
  "plan.max.passe": "Favoris vérifiés par passage",
  "plan.max.sources": "Sources interrogées par passage",
  "plan.auto.telecharger": "Télécharger automatiquement les nouveaux chapitres des favoris",
  "plan.auto.note":
    "Les chapitres détectés par la veille sont téléchargés un par un, en tâche de fond : deux téléchargements au plus à la fois, un par source.",
  "plan.note":
    "Les favoris écartés par un plafond ne sont pas perdus : ils passent en tête du passage suivant.",
  "plan.erreur": "Réglage illisible : {detail}",

  // --- Écran « état des sources » (tâche 5.4) ---
  // --- Flux « mises à jour » (tâche 3.2) ---
  // Le compte vient toujours de `total`, jamais de `chapitres.length` : le moteur
  // plafonne la liste, donc la longueur annoncerait un nombre faux.
  // Le nombre seul, sans libellé, ne disait pas ce qu'il comptait. On nomme ce
  // qui a déjà été vu : c'est l'information utile (« 3, dont 1 déjà vue »).
  // Deux clés, pas une avec « (s) » — et accord en genre : « mise à jour » est
  // féminin, donc « vue », pas « vu ».

  "etat.titre": "État des sources",
  "etat.tout.va":
    "Aucune source en échec. Les pannes mémorisées sont effacées dès qu’une visite réussit.",
  // Pluriel et singulier séparés : mesuré le 2026-10-05, l'écran affichait
  // « 1 source(s) » et « 1 months ago » — l'anglais ne prend pas le pluriel
  // comme le français, une seule clé ne peut pas servir les deux.
  "etat.resume1": "1 source en échec lors d’une visite.",
  "etat.resume": "{n} sources en échec lors des visites.",
  "etat.sources1": "1 source",
  "etat.sources": "{n} sources",
  "etat.source": "Source",
  "etat.code": "Erreur",
  "etat.dernier": "Signalée",
  "etat.mention": "Chaque ligne montre le dernier échec observé, son motif et son heure. Une réponse réussie efface l’échec, même sans résultat.",
  "etat.reessayer": "Tout réessayer",

  // --- Ancienneté traduite. Elle était en français en dur (`sinceFr`),
  //     contrairement à AGENTS.md §7 : mesuré le 2026-10-05, l’interface en
  //     anglais affichait « 3 mois » pour la date d’une panne. ---
  "temps.aujourdhui": "aujourd’hui",
  "temps.instance": "à l’instant",
  "temps.min": "il y a {n} min",
  "temps.heure": "il y a {n} h",
  "temps.jour": "il y a {n} j",
  "temps.mois1": "il y a 1 mois",
  "temps.mois": "il y a {n} mois",
  "temps.an": "il y a 1 an",
  "temps.ans": "il y a {n} ans",

  // --- Réglages : langue
  "reglages.apparence": "Apparence",
  "reglages.apparence.sombre": "Sombre",
  "reglages.apparence.clair": "Clair",
  "reglages.apparence.note":
    "Le lecteur reste sombre dans les deux thèmes : les pages sont majoritairement blanches, un fond clair ferait disparaître leurs bords.",
  "reglages.langue": "Langue",
  "reglages.langue.fr": "Français",
  "reglages.langue.en": "English",
  "reglages.langue.note":
    "Change la langue de toute l’interface. Les titres restent dans leur langue d’origine.",

  // --- Catalogue
  "catalogue.sources.disponibles": "{n} sources disponibles",
  "catalogue.sources.desactivees": "{n} désactivée{s}",
  "catalogue.rechercher": "Rechercher un catalogue…",
  "catalogue.langue.toutes": "Toutes",
  "catalogue.desactivees.afficher": "Afficher les {n} source{s} désactivée{s}",
  "catalogue.reactiver.tout": "Tout réactiver",
  "catalogue.hors.service": "hors service",
  "catalogue.desactivees.note":
    "Les sources désactivées restent enregistrées, elles sont juste masquées.",
  "catalogue.vide.titre": "Aucune source à afficher",
  "catalogue.vide.texte": "Aucune source ne correspond à « {nom} ».",
  "catalogue.ouvrir": "Ouvrir la source {nom}",
  "catalogue.desactiver": "Désactiver la source {nom}",
  "catalogue.reactiver": "Réactiver la source {nom}",
  "catalogue.epingler": "Épingler la source {nom}",
  "catalogue.desespingler": "Ne plus épingler la source {nom}",
  "catalogue.epinglees": "Sources épinglées",

  // --- Recherche globale (2026-10-15) ---
  // Un titre cherché sur TOUTES les sources actives, depuis le catalogue.
  // Le résumé est composé de fragments qui se tiennent **chacun** seuls : une
  // clé unique « {n} sources · {m} en échec » mentirait sur le pluriel de
  // l'une des deux langues (mesuré le 2026-10-06 : « 1 sources »), et `·`
  // entre deux fragments nickel est agrammatical dans l'autre. D'où une clé
  // singulière et une plurielle par fragment, choisies dans le code.
  "catalogue.recherche.libelle": "Rechercher un webtoon dans toutes les sources",
  "catalogue.recherche.placeholder": "Titre du webtoon…",
  "catalogue.recherche.lancer": "Rechercher",
  "catalogue.recherche.attente": "Recherche en cours…",
  "catalogue.recherche.effacer": "Effacer la recherche",
  "catalogue.recherche.langue": "Langue des sources interrogées",
  "catalogue.recherche.toutes.langues": "Toutes les langues",
  "catalogue.recherche.recents": "Recherches récentes",
  "catalogue.recherche.vide": "Aucune source active n’a renvoyé de résultat.",
  "catalogue.recherche.pour": "Résultats pour « {q} »",
  "catalogue.recherche.erreur": "Recherche impossible : {raison}",
  "catalogue.recherche.voir.plus": "Voir plus de résultats",
  "catalogue.recherche.resultats1": "{n} résultat",
  "catalogue.recherche.resultats": "{n} résultats",
  "catalogue.recherche.interrogees1": "{n} source interrogée",
  "catalogue.recherche.interrogees": "{n} sources interrogées",
  "catalogue.recherche.echec1": "{n} source en échec",
  "catalogue.recherche.echec": "{n} sources en échec",
  "catalogue.recherche.partielle": "recherche partielle",

  // --- Sources personnalisées (S2) ---
  // Panneau dans les réglages : importer, lister, supprimer des scripts .js.
  "sources.perso.titre": "Sources personnalisées",
  "sources.perso.note":
    "Importez un script JavaScript (.js, max 256 Ko) qui s'adapte à un site non couvert par les sources intégrées. Le moteur le charge au démarrage.",
  "sources.perso.importer": "Importer un script…",
  "sources.perso.en.cours": "Import en cours…",
  "sources.perso.exemple": "Télécharger l’exemple de script",
  "sources.perso.exemple.ok": "Exemple enregistré : {chemin}",
  "sources.perso.vide": "Aucune source personnalisée.",
  "sources.perso.supprimer": "Supprimer la source {nom}",
  "sources.perso.ok": "Source « {nom} » importée.",
  "sources.perso.erreur": "Import impossible : {raison}",
  "sources.perso.suppr.ok": "Source « {nom} » supprimée.",
  "sources.perso.suppr.erreur": "Suppression impossible : {raison}",
  // Un fichier importé n'est pas un fichier CHARGÉ : le moteur peut refuser de
  // l'évaluer, et il ne l'annonce que sur stderr. Sans cette ligne, l'écran
  // montrait un script cassé comme s'il fonctionnait (mesuré le 2026-10-10).
  // On n'affiche que le refus : une mention « chargée » sur chaque rangée serait
  // de la décoration, et surtout une clé que rien ne prouve.
  "sources.perso.refuse": "Refusée par le moteur : {raison}",
  // Confirmation en deux temps : le bouton de suppression s'intègre par
  // « Confirmer », avec une issue (Annuler). Pas de dialogue natif : la
  // capability ne vaut que `dialog:allow-open` (AGENTS.md §7, strict minimum).
  "sources.perso.confirmer": "Supprimer {nom}",
  "sources.perso.annuler": "Annuler",
  // Badge affiché dans la grille du catalogue sur les cartes custom.
  "catalogue.perso": "Perso",
  // Barre « Sources importées » du catalogue (S2.3). `{s}` porte le pluriel
  // comme `catalogue.desactivees.afficher` : une seule clé ne peut pas servir
  // les deux langues.
  "catalogue.import.compte": "{n} source importée{s}",

  // --- Liste des titres

  // --- Fiche
  "fiche.ajouter.favori": "♡ Ajouter aux favoris",
  "fiche.dans.favoris": "♥ Dans vos favoris",
  "fiche.sans.categorie": "Sans catégorie",
  "fiche.sans.details":
    "Cette source ne fournit ni résumé ni métadonnées pour cette série.",

  // --- Accueil
  "accueil.incognito": "Incognito",
  "accueil.vider.historique": "Vider l’historique",
  "accueil.incognito.note":
    "Masque de l'accueil (reprise, signets, favoris) les titres classés adultes par leur source ou repérés par un mot-clé. Ils restent accessibles en recherche.",
  "accueil.reprendre": "Reprendre",
  "accueil.oublier": "Oublier",
  "accueil.fiche.titre": "Ouvrir la fiche de {titre}",
  "notification.fermer": "Fermer la notification",
  "guide.titre": "Guide de Tatami",
  "guide.etiquette": "Premiers pas",
  "guide.ouvrir": "Ouvrir le guide",
  "guide.fermer": "Fermer le guide",
  "guide.reglages.titre": "Guide intégré",
  "guide.reglages.info": "Affiche ou masque le guide et son bouton d’aide.",
  "guide.reglages.activer": "Afficher le guide",
  "guide.reglages.activer.note": "L’activation affiche le guide au premier lancement, puis le bouton « ? » reste disponible.",
  "guide.reglages.bouton": "Afficher le bouton « ? »",
  "guide.reglages.bouton.note": "Masquer le bouton n’empêche pas d’ouvrir le guide depuis ce réglage.",
  "guide.terminer": "Terminer",
  "guide.action.sources": "Ouvrir les sources",
  "guide.action.catalogue": "Ouvrir le catalogue",
  "guide.action.lectures": "Ouvrir les lectures",
  "guide.action.telechargements": "Ouvrir les téléchargements",
  "guide.action.lecteur": "Choisir une lecture",
  "guide.action.reglages": "Ouvrir les réglages",
  "guide.global.intro": "Tatami réunit les sources, la lecture, la bibliothèque et les téléchargements. Voici les points essentiels à connaître.",
  "guide.global.sources.titre": "Sources",
  "guide.global.sources.texte": "Choisissez une source dans le Catalogue. Les sources personnalisées peuvent être importées depuis Paramètres → Sources perso.",
  "guide.global.catalogue.titre": "Catalogue",
  "guide.global.catalogue.texte": "Filtrez les sources par langue, utilisez la recherche globale et ouvrez une fiche pour voir ses chapitres.",
  "guide.global.lectures.titre": "Lectures",
  "guide.global.lectures.texte": "La collection garde favoris, historique et signets. Elle permet de reprendre une série, un chapitre ou une page précise.",
  "guide.global.telechargements.titre": "Téléchargements",
  "guide.global.telechargements.texte": "Téléchargez des chapitres depuis une fiche ou importez des dossiers/.cbz locaux depuis Téléchargements.",
  "guide.global.lecteur.titre": "Lecteur",
  "guide.global.lecteur.texte": "Le dock du bas gère la navigation. La roue ouvre les options de lecture ; le rail permet d’aller rapidement à une page.",
  "guide.global.reglages.titre": "Réglages",
  "guide.global.reglages.texte": "Le dossier de stockage, l’apparence, la langue, les sources perso, le planificateur et les notifications sont regroupés dans Paramètres.",
  "toast.categorie.info": "Information",
  "toast.categorie.download": "Téléchargement",
  "toast.categorie.resume": "Lecture",
  "toast.categorie.new": "Nouveautés",
  "toast.categorie.update": "Mise à jour",
  "toast.categorie.error": "Erreur",
  "toast.telechargement.termine.titre": "Téléchargement terminé",
  "toast.telechargement.erreur.titre": "Téléchargement incomplet",
  "toast.action.ouvrir.telechargements": "Voir les téléchargements",
  "toast.action.reprendre": "Reprendre",
  "toast.nouveaux.titre": "Nouveaux chapitres",
  "toast.nouveaux.description": "{n} chapitres dans {s} séries",
  "toast.action.nouveautes": "Voir les nouveautés",
  "maj.disponible.titre": "Mise à jour disponible",
  "toast.action.voir.mise.a.jour": "Voir la mise à jour",
  "accueil.rouvrir": "Rouvrir",
  "accueil.retirer": "Retirer",
  "accueil.oublier.titre": "Oublier {titre} dans l’historique",
  "accueil.ouverture": "Ouverture…",
  "accueil.page.sur": "page {p}/{n} · {quand}",
  "catalogue.bandeau.langues": "Toutes les langues",
  "catalogue.compte.langues":
    "{n} sources réparties en {langs} langues. Choisissez une langue pour parcourir ses sources.",
  "catalogue.chargement": "Chargement des séries…",
  "catalogue.chargement.sources": "Chargement des catalogues…",
  "chapitres.chargement": "Chargement des chapitres…",
  "accueil.chargement": "Chargement de votre bibliothèque…",
  "telechargements.chargement": "Chargement de la bibliothèque téléchargée…",
  "lecteur.page.sur": "{n} / {total}",
  "catalogue.vide.langue":
    "Toutes les sources de cette langue sont désactivées.",
  "telechargements.verification.ouverte":
    "{source} demande une vérification : une fenêtre va s’ouvrir, confirmez-y vous-même puis relancez le téléchargement.",
  "telechargements.verification.titre": "Vérification — {source}",
  "telechargements.verification.note":
    "Confirmez dans la fenêtre du site. Une fois fait, revenez ici et relancez le téléchargement : le cookie sera transmis automatiquement.",
  "telechargements.verification.appliquer": "C’est fait, appliquer",
  "telechargements.verification.fermer": "Fermer",
  "telechargements.verification.aucun.cookie":
    "Aucun cookie : la vérification n’est sans doute pas terminée.",
  "telechargements.verification.cookies":
    "{n} cookie(s) transmis à {source}. Relancez le téléchargement.",
  "telechargements.verification.erreur":
    "Vérification non appliquée : {detail}",
  "telechargements.lecture.VIDE":
    "Le fichier de « {chapitre} » ne contient aucune page lisible. Lance le téléchargement de nouveau, ou ouvre le .cbz dans un autre lecteur.",
  "telechargements.lecture.horsligne":
    "Hors ligne — lu dans le fichier téléchargé",
  "telechargements.lecture.lancer": "Lire",
  "lecteur.navigation": "Changer de page",
  "lecteur.retour.fiche": "Revenir à la fiche",
  "lecteur.retour.source": "Retour à la source",
  "lecteur.haut": "Revenir au début du chapitre",
  "lecteur.page.precedente": "Page précédente",
  "lecteur.page.suivante": "Page suivante",
  "liste.haut": "Revenir en haut de la liste",
  "lecteur.largeur": "Largeur de la page en pourcentage",
  "lecteur.chapitre": "Changer de chapitre",
  "lecteur.chapitre.precedent": "Chapitre précédent",
  "lecteur.chapitre.suivant": "Chapitre suivant",
  "lecteur.chapitre.position": "Chapitre {n} sur {total}",
  "lecteur.chapitre.suivant.nom": "Chapitre suivant · {chapitre}",
  "lecteur.chapitre.fin": "Dernier chapitre de la série.",
  "lecteur.auto.groupe": "Défilement automatique",
  "lecteur.auto.jouer": "Démarrer le défilement automatique",
  "lecteur.auto.pause": "Mettre le défilement automatique en pause",
  "lecteur.auto.vitesse": "Vitesse du défilement automatique",
  "lecteur.auto.vitesse.valeur": "{n} px/s",
  "lecteur.mode": "Mode de lecture",
  "lecteur.options": "Options de lecture",
  "lecteur.options.fermer": "Fermer les options de lecture",
  "lecteur.mode.webtoon": "Bande webtoon",
  "lecteur.mode.page": "Page",
  "lecteur.mode.sens": "Sens de lecture (RTL pour un manga)",
  "lecteur.mode.double": "Double page",
  "lecteur.mode.ajustement": "Ajustement de la page",
  "lecteur.mode.largeur": "Ajuster à la largeur",
  "lecteur.mode.hauteur": "Ajuster à la hauteur",
  "lecteur.chapitre.raccourci": "Chapitre précédent / suivant : N et P",
  "lecteur.chapitre.raccourci.court": "N/P",
  "lecteur.signet.info": "Marquer cette page pour la retrouver plus tard",
  "lecteur.page.une": "Page {n}",
  "lecteur.rail": "Aperçus des pages",
  "lecteur.rail.page": "Aller à la page {n}",
  "lecteur.rail.afficher": "Afficher les aperçus de pages",
  "lecteur.rail.masquer": "Masquer les aperçus de pages",
  "lecteur.page.indisponible.numero": "Page {n} : {raison}",
  "lecteur.plein.ecran": "Plein écran",
  "lecteur.plein.ecran.erreur": "Plein écran indisponible : {raison}",
  "telechargements.chapitres.ouvrir": "Choisir un chapitre",
  "telechargements.chapitres.aucun":
    "Aucun chapitre téléchargé pour le moment.",
  "lecteur.horsligne": "Hors ligne",
  "lecteur.chargement": "Chargement du chapitre…",
  "lecteur.chargement.detail": "Préparation de la source — {s} s",
  "lecteur.page.indisponible": "Page indisponible chez la source.",
  "lecteur.pages.manquantes":
    "{n} page(s) sur {total} ne sont pas servies par la source. Le reste du chapitre est lisible.",
  "telechargements.vide.titre": "Aucun webtoon téléchargé.",
  "telechargements.vide.note":
    "Téléchargez des chapitres depuis une fiche : ils apparaissent ici, lisibles hors ligne.",
  "telechargements.preparation": "Préparation…",
  "telechargements.pages.compte": "{n}/{total} pages",
  "telechargements.etape.liste": "lecture de la liste des chapitres…",
  "telechargements.etape.fichiers": "vérification des fichiers déjà présents…",
  "telechargements.recap": "Récapitulatif des téléchargements",
  "telechargements.stat.webtoons": "webtoon{s}",
  "telechargements.stat.chapitres": "chapitres",
  "telechargements.stat.disque": "sur le disque",
  "telechargements.stat.a.completer": "à compléter",
  "telechargements.vos.webtoons": "Vos webtoons",
  "telechargements.chapitres.compte": "{n}/{total} chapitres",
  "telechargements.chapitres.compte1": "{n}/{total} chapitre",
  // Une clé unique ne peut pas servir les deux langues : le français et
  // l'anglais n'ont pas la même règle de pluriel (leçon AGENTS.md §14).
  "telechargements.chapitres.sans.total": "{n} chapitres",
  "telechargements.chapitres.sans.total1": "1 chapitre",
  "telechargements.etat.termine": "Terminé",
  "telechargements.etat.partiel": "Partiel",
  "chapitres.selection.scope.filtre": "Sur les chapitres filtrés",
  "chapitres.selection.scope.tous": "Choisir",

  // --- Import d'un dossier de webtoon (tâche 2.4) ---
  "import.titre": "Importer un dossier",
  "import.note":
    "Copie les fichiers .cbz d’un dossier de votre disque dans la bibliothèque, pour les lire hors ligne.",
  "import.dossier.choisir": "Choisir un dossier…",
  "import.en.cours": "Import en cours…",
  "import.rapport.fermer": "Masquer le résultat",
  "import.rapport.ok": "{n} chapitres importés dans « {titre} ».",
  "import.rapport.ok1": "1 chapitre importé dans « {titre} ».",
  "import.rapport.refuses": "{n} fichiers n’ont pas été importés :",
  "import.rapport.refuse1": "1 fichier n’a pas été importé :",
  "import.erreur": "Import impossible : {raison}",
  // Motifs d'import : les clés sont les **codes** renvoyés par Rust
  // (`RefusCode` sérialisé en kebab-case), donc ajouter un motif côté moteur
  // oblige à ajouter la paire de clés — et `i18n:check` le signalera.
  "import.refus.pas-un-cbz": "ce n’est pas un fichier .cbz",
  "import.refus.archive-illisible": "archive illisible ({detail})",
  "import.refus.aucune-image": "l’archive ne contient aucune image",
  "import.refus.nom-chapitre":
    "ce nom de fichier ne peut pas servir de nom de chapitre",
  "import.refus.collision":
    "un autre chapitre de ce dossier porte déjà le nom {detail}",
  "import.refus.copie-impossible": "copie impossible ({detail})",
  "telechargements.file": "File de téléchargement",
  "telechargements.file.interrompue": "File interrompue",
  "telechargements.file.interrompue.note":
    "{n} webtoon{s} attendaient encore des chapitres. Les chapitres déjà téléchargés seront ignorés.",
  "telechargements.file.reprendre": "Reprendre la file",
  "telechargements.file.abandonner": "Abandonner la file",

  // --- Téléchargements
  "fiche.chapitres.vide": "Aucun chapitre disponible sur cette source.",
  "source.chapitres.vide": "Clique un webtoon pour voir ses chapitres.",
  "source.chapitres.nombre": "Nombre de chapitres",
  "source.vide": "Aucun résultat sur cette source.",
  "source.chargement.long": "Cette source met du temps à répondre. Si une fenêtre de vérification s’est ouverte, résolvez-la pour continuer.",
  "telechargements.dossier": "Dossier de téléchargement",
  "telechargements.dossier.note":
    "Les chapitres sont écrits dans ce dossier, un .cbz par chapitre. Changer de dossier ne déplace rien : les téléchargements déjà faits restent dans l’ancien, et la bibliothèque n’affichera plus que ceux du nouveau.",
  "telechargements.dossier.parcourir": "Choisir un dossier…",
  "telechargements.dossier.defaut": "Revenir au dossier par défaut",
  "telechargements.dossier.ligne": "Dossier de téléchargement :",
  "telechargements.dossier.change":
    "Dossier changé. Les prochains téléchargements iront là.",
  "telechargements.dossier.retour": "Retour au dossier {chemin}",
  "telechargements.dossier.erreur": "Dossier de téléchargement : {raison}",
  "sauvegarde.titre": "Sauvegarde de la bibliothèque",
  "sauvegarde.note":
    "Enregistre favoris, catégories, position de lecture et signets dans un fichier JSON. Les fichiers téléchargés restent où ils sont.",
  "sauvegarde.exporter": "Exporter…",
  "sauvegarde.importer": "Importer…",
  "sauvegarde.export.ok":
    "Sauvegarde écrite dans {chemin} — favoris : {favoris} · chapitres lus : {historique} · signets : {signets} · catégories : {categories}",
  "sauvegarde.import.ok":
    "Bibliothèque mise à jour depuis {chemin} — favoris : {favoris} · chapitres lus : {historique} · signets : {signets} · catégories : {categories}",
  "sauvegarde.fusion":
    "L’import ajoute et met à jour, jamais l’inverse : rien de ce que vous avez déjà n’est supprimé ni remis en arrière.",
  "sauvegarde.erreur": "Sauvegarde : {raison}",
  "telechargements.pause": "Mettre en pause",
  "telechargements.pause.note":
    "Le chapitre en cours est terminé, puis la file s’arrête. Reprendre la reprendra où elle s’est arrêtée.",
  "telechargements.pause.etat": "en pause",
  "telechargements.effacer.file": "Effacer la file",
  "telechargements.supprimer.titre": "Supprimer {nom} ?",
  "telechargements.supprimer.note":
    "{n} chapitre(s), {poids} seront supprimés du dossier de téléchargements. Le webtoon reste téléchargeable ensuite.",
  "telechargements.supprimer.definitif": "Supprimer définitivement",
  "telechargements.nettoyage.bouton": "Supprimer le chapitre lu",
  "telechargements.nettoyage.titre": "Supprimer un chapitre téléchargé",
  "telechargements.nettoyage.note": "« {chapitre} » a été lu jusqu’à la dernière page. Le fichier sera supprimé du disque, sans retour possible.",
  "telechargements.nettoyage.confirmer": "Supprimer ce chapitre",
  "telechargements.nettoyage.ok": "Chapitre supprimé du disque.",
  "telechargements.nettoyage.aucun": "Aucun chapitre terminé pour ce webtoon.",
  "telechargements.annuler": "Annuler",
  "telechargements.vider": "Vider la liste",
  "telechargements.vider.titre": "Vider la liste des téléchargements ?",
  "telechargements.vider.note":
    "{n} webtoon{s}, {chapitres} chapitre(s) ({poids}) seront supprimés du dossier de téléchargements. Les favoris et le catalogue ne sont pas touchés.",
  "telechargements.vider.definitif": "Tout supprimer",
  "telechargements.vider.file":
    "La file de téléchargement est en cours : la mettre en pause avant de vider la liste.",
  "telechargements.vider.fait": "{n} webtoon{s} supprimé{s}.",
  "telechargements.vider.partiel":
    "Suppression incomplète : {n} webtoon{s} encore présent{s} ({raison}). La liste a été rafraîchie.",

  // --- Lecteur
  "lecteur.signet": "Signet",
  "lecteur.signet.actif": "Signet ✓",

  // --- Erreurs
  "erreur.lecture": "Lecture impossible : {raison}",
  "erreur.chapitres": "Chapitres indisponibles : {raison}",
  "erreur.reprise.introuvable":
    "Reprise introuvable : ce chapitre n'apparaît pas dans la liste de la source.",
  "erreur.source.inconnue":
    "Source inconnue : cette série n'est rattachée à aucun catalogue. Réouvre sa fiche depuis le catalogue, ou réessaie depuis l'accueil.",
  "erreur.chapitre.vide": "Ce chapitre n’a aucune page lisible.",
  "erreur.signet": "Signet : {raison}",
  "erreur.categorie": "Catégorie : {raison}",
  "erreur.favori": "Favori : {raison}",
  "erreur.chapitre.lu": "Chapitres lus : {raison}",
  "erreur.source": "Activation de la source impossible : {raison}",
  "erreur.reactivation": "Réactivation impossible : {raison}",
  "erreur.purge": "Purge impossible : {raison}",
  "erreur.delai": "{source} n'a pas répondu à temps. Site mort ou trop lent.",
  "erreur.verification":
    "{source} demande une vérification anti-robot, pas encore gérée.",
  "erreur.verification.non.rejouable":
    "{source} exige une vérification que l'application ne sait pas rejouer. Ouvrir la source dans un navigateur reste possible.",
  "erreur.sourcebloquee":
    "{source} est refusée par sa protection anti-robot, sans aucune vérification à passer. Ouvrir la source dans un navigateur reste la seule voie.",
  "challenge.domaine.indisponible":
    "L'URL de vérification ne correspond à aucun domaine déclaré pour cette source.",
  "challenge.transport.reussi":
    "{source} : page obtenue par le navigateur ({octets}), sans vérification à passer.",
  "challenge.transport.attente":
    "{source} : obtention de la page par le navigateur…",
  "challenge.transport.echoue":
    "{source} : la page n'a pas pu être obtenue par le navigateur ({raison}).",
  "challenge.non.rejouable":
    "La vérification de {source} a abouti, mais le site refuse quand même la requête. Ce n'est pas un problème de connexion : la source reste inaccessible depuis l'application.",
  "erreur.source.bloquee":
    "La vérification de {source} n’a pas pu être reproduite : cette source reste inaccessible.",
  "erreur.compte.requis":
    "{source} demande un compte pour ouvrir ce chapitre. Cette source n’est pas utilisable sans.",
  "erreur.surcharge": "{source} est surchargé. Réessaie dans quelques minutes.",
  "erreur.domaine": "Le domaine de {source} n’existe plus.",
  "erreur.404": "{source} renvoie 404 : la source est hors service.",
  "erreur.403": "{source} bloque les requêtes (403).",
  "erreur.serveur": "{source} a renvoyé une erreur serveur.",
  "erreur.source.morte":
    "{source} est hors service : son domaine a disparu ou la page demandée n’existe plus.",
  "erreur.origine.injoignable":
    "{source} est momentanément indisponible : le serveur du site ne répond plus (Cloudflare).",
  "erreur.parseur.perime":
    "{source} a changé de page : son parseur doit être mis à jour.",
  "erreur.categories.ordre": "Ordre des catégories : {raison}",
  "erreur.suppression": "Suppression impossible : {raison}",
  "erreur.telechargement": "Téléchargement : {raison}",
  "erreur.telechargement.chapitre": "Chapitre « {chapitre} » : {raison}",
  "erreur.fiche": "Fiche indisponible : {raison}",
  "telechargements.deja.la": "déjà là",
  "telechargements.en.echec": "en échec",
  "telechargements.chapitres.nouveaux": "{n} nouveau(x) chapitre(s)",

  // --- Libellés qui étaient écrits en français dans le JSX (audit 2026-10-08) ---
  //
  // Ces quatorze chaînes se lisaient littéralement dans `page.tsx`, donc
  // l'interface anglaise en affichait une moitié. Le cas le plus net était le
  // compteur de chapitres, qui composait son pluriel à la main — ce que la
  // section « Notifications système » ci-dessus interdit déjà par convention :
  // le français et l'anglais n'ont pas la même règle, donc un pluriel construit
  // dans le composant ment dans une des deux langues.
  "chapitres.compte1": "{n} chapitre · {k} sélectionné",
  "chapitres.compte": "{n} chapitres · {k} sélectionnés",
  "chapitres.compte.selection1": "{n} chapitre · 1 sélectionné",
  "chapitres.compte.selection": "{n} chapitres · {k} sélectionnés",
  "chapitres.lus": "{n}/{total} lus",
  "chapitres.tout.lu": "Tout marquer comme lu",
  "chapitres.tout.non.lu": "Tout marquer comme non lu",
  "libelle.aucun": "Aucun",
  "libelle.rechercher": "Rechercher",
  "libelle.annuler": "Annuler",
  "libelle.selectionner": "Sélectionner",
  "libelle.categories.vides":
    "Créez vos catégories dans Réglages pour ranger vos favoris.",
  "libelle.recherche.aria": "Rechercher un webtoon dans cette source",
  "libelle.recherche.placeholder": "Rechercher un webtoon.",
  "libelle.selection.nb": "Nombre de chapitres à sélectionner ({n})",
  "libelle.selection.un": "Sélectionner {chapitre}",
  "libelle.marquer.lu": "Marquer {chapitre} comme lu",
  "libelle.marquer.non.lu": "Marquer {chapitre} comme non lu",
  "libelle.lu": "Lu",
  "libelle.non.lu": "Non lu",
  "libelle.chapitre.introuvable": "Aucun chapitre ne correspond à « {q} ».",
  "libelle.webtoon.sans.chapitre":
    "Ce webtoon n'a plus aucun chapitre lisible.",
  "libelle.verification.note":
    "Ce site demande une vérification anti-robot. Résous-la dans la fenêtre qui va s'ouvrir, puis reviens ici : les cookies seront transmis au moteur et la requête rejouée.",
  "libelle.verification.resoudre": "Résoudre la vérification",
  "libelle.verification.applique": "C'est fait, réessayer",
  "libelle.verification.cookies": "{n} cookie(s) transmis à {source}.",
  "libelle.verification.fenetre.fermee":
    "La fenêtre de vérification est fermée : ses cookies sont illisibles. Rouvre la fenêtre, passe la vérification, puis clique ici.",
  "libelle.verification.non.appliquee": "Vérification non appliquée :",
  "libelle.verification.annulation": "Annulation impossible : {raison}",
  "fiche.statut": "Statut",
  "fiche.reprendre": "Reprendre la lecture",
  "fiche.reprendre.chapitre": "Reprendre « {chapitre} »",
  "libelle.chapitre.ici": "Vous êtes ici",
  "libelle.chapitre.en.cours": "Vous êtes ici · page {page}/{total}",
  "libelle.chapitre.courant": "Chapitre courant : {chapitre}",
  "libelle.chapitre.premium":
    "Réservé aux abonnés — lisible seulement avec un abonnement actif",
  "fiche.auteur": "Auteur",
  "fiche.genres": "Genres",
  "fiche.titre.alternatif": "Titre alternatif",
  "fiche.note": "Note",
  "fiche.note.valeur": "{note} / 5",
  "fiche.source": "Source",
  "fiche.etat.ONGOING": "En cours",
  "fiche.etat.FINISHED": "Terminé",
  "fiche.etat.ABANDONED": "Abandonné",
  "fiche.etat.LICENSED": "Sous licence",
  "fiche.etat.PUBLISHING_FINISHED": "Publication terminée",
  "fiche.etat.ON_HIATUS": "En pause",
  "fiche.etat.NOT_YET": "Pas encore publié",
  "fiche.etat.DISCONTINUED": "Interrompu",
  "lia.aller.page": "Aller à la page",
  "lia.selection.rapide": "Sélection rapide de chapitres",
  "lia.lecture.rapide": "Marquage rapide des chapitres lus",
  "lia.filtrer": "Filtrer les chapitres par numéro ou titre",
  "lia.filtrer.court": "Filtrer un chapitre…",
  "libelle.tout": "Tout",
  "libelle.supprimer": "Supprimer",
  "libelle.telecharger": "Télécharger",
  "libelle.telecharger.un": "Télécharger {chapitre}",
  "sources.tout.desactiver": "Tout désactiver",
  "sources.tout.activer": "Tout activer",
  "dl.en.cours": "Téléchargement.",
  "dl.selection": "Télécharger la sélection ({n})",
  "dl.compter": "Télécharger ({n})",
  "dl.ajouter.file": "Ajouter à la file ({n})",
  "recent.en.cours": "{n} en cours.",
  "notice.telecharge": "Téléchargé : {f}",
  "notice.lot": "{n} chapitres téléchargés.",
  "notice.lot.echecs": "{n} chapitres téléchargés, {e} en échec.",
  "notice.telechargement.file": "« {chapitre} » ajouté à la file ({n} en attente)",
  "selection.webtoon1": "{n} webtoon sélectionné",
  "selection.webtoon": "{n} webtoons sélectionnés",
  "catalogue.webtoon1": "{n} webtoon",
  "catalogue.webtoon": "{n} webtoons",
  "catalogue.source1": "{n} source",
  "catalogue.source": "{n} sources",
  "bandeau.base_en_memoire":
    "La base de données est en mémoire : les favoris et l'historique ne seront pas conservés.",

  // --- Libellés que `check-francais-dur.mjs` a fait apparaître le 2026-10-15 ---
  //
  // Cette porte existait déjà mais ne pouvait rien voir : elle lisait le fichier
  // ligne par ligne, donc un littéral en dur **dans une expression** JSX lui
  // échappait. Les vingt chaînes ci-dessous étaient affichées en français, en
  // dur, dans les deux langues. Elles sont ici parce que la porte a été réécrite
  // en AST (`scripts/check-francais-dur.mjs`), pas parce qu'un audit les a aimées.
  "fiche.categorie": "Catégorie",
  "lecteur.page.intitre": "Page",
  "chapitre.pick.derniers": "{n} derniers",
  "chapitre.pick.premiers": "{n} premiers",
  "chapitre.afficher.plus": "Afficher plus ({n} restants)",
  "filtre.effacer": "Effacer ({n})",
  "filtre.genres.total": "{n} genres au total",
  "filtre.genres.voir.reste": "Voir les {n} autres",
  "filtre.genres.reduire": "Réduire",
  "carte.chapitres": "{n} ch.",
  "carte.adulte": "ADULTE",
  "carte.adulte.titre": "Contenu classé adulte",
  "catalogue.compte.titres": "{visibles} / {total} catalogues",
  "catalogue.tronque":
    "200 premiers catalogues sur {n}. Utilise la recherche pour les autres.",
  "recherche.chargement": "Chargement…",
  "recherche.voir.plus": "Voir plus ({n} chargés)",
  "sources.voir.plus": "Voir plus ({n} restantes)",
  "survol.resume": "Résumé",

  // --- Refonte accueil, Paramètres et Mes Lectures (2026-12-18) ---
  "nav.collection": "Ma collection",
  "lectures.sous.titre": "Favoris, lectures et signets",
  "collection.vues": "Sections de la collection",
  "collection.favoris": "Favoris",
  "collection.historique": "Historique",
  "collection.signets": "Signets",
  "collection.rechercher": "Rechercher dans ma collection",
  "collection.recherche.vide": "Aucun résultat pour « {q} ».",
  "collection.signets.vide": "Aucun signet pour l’instant.",
  "collection.signets.vide.note": "Marquez une page dans le lecteur pour la retrouver ici.",
  "lectures.vide.titre": "Aucune lecture pour l’instant.",
  "lectures.vide.note": "Ouvrez un webtoon depuis les catalogues pour commencer.",
  "lectures.explorer": "Explorer les catalogues",
  // --- Bibliothèque (favoris) ---
  "biblio.filtre": "Filtrer les favoris par catégorie",
  "biblio.toutes": "Toutes",
  "biblio.avancement": "{n}/{total} chapitres lus",
  "biblio.chapitres": "Chapitres",
  "biblio.retirer.titre": "Retirer {titre} des favoris",
  "biblio.vide.titre": "Aucun favori pour l’instant.",
  "biblio.vide.note": "Ajoutez une série depuis sa fiche (☆) pour la retrouver ici.",
  "biblio.vide.filtre": "Aucun favori dans cette catégorie.",
  "biblio.vide.filtre.note": "Choisissez « Toutes » pour revoir toute votre bibliothèque.",
  "biblio.explorer": "Explorer les catalogues",
  "tri.recent": "Ajout récent",
  "reglages.sidebar.titre": "Rubriques des paramètres",
  "reglages.info.contenu": "Choisit les classifications affichées.",
  "reglages.info.categories": "Organise les favoris par catégories et couleurs.",
  "reglages.info.apparence": "Bascule entre le thème sombre et le thème clair.",
  "reglages.info.langue": "Change la langue de l’interface.",
  "reglages.info.dossier": "Emplacement des chapitres téléchargés.",
  "reglages.info.sauvegarde": "Exporte ou restaure la bibliothèque dans un fichier.",
  "reglages.info.reseau": "Délai d’attente des requêtes vers les sources.",
  "reglages.info.planificateur": "Vérifications automatiques des nouveaux chapitres.",
  "reglages.info.notifications": "Notifications des nouveaux chapitres.",
  "reglages.info.demarrage": "Ouvre l’application au démarrage de Windows.",
  "reglages.info.maj": "Vérifie et installe les mises à jour de l’application.",
  "reglages.info.journal": "Exporte ou purge les journaux de diagnostic.",
  "reglages.info.lecture": "Nombre de webtoons chargés par page.",
  "reglages.info.etat": "Santé des sources et dernières erreurs.",
  "reglages.info.catalogues": "Catalogues affichés dans l’onglet Catalogues.",
  "reglages.info.sources-perso": "Importe ou supprime les sources personnalisées.",
  "reglages.info.accueil": "Sources tirées au hasard pour la découverte de l’accueil.",
  "accueil.reglages.titre": "Découverte de l’accueil",
  "accueil.reglages.note":
    "Les séries de « À la une » et de la grille de découverte sont tirées au hasard parmi ces sources. Décochez une source pour l’exclure.",
  "accueil.reglages.perso":
    "Tenir compte de mes favoris et de mes lectures dans le tirage",
  "accueil.reglages.compte": "{actives} sur {total} sources",
  "accueil.reglages.reinitialiser": "Tout réactiver",
  "accueil.reglages.desactiver": "Tout désactiver",
  "accueil.reglages.filtrer": "Filtrer les sources…",
  "accueil.reglages.aucune": "Aucune source ne correspond à ce filtre.",
  "accueil.une.titre": "À la une",
  "accueil.une.choisir": "Choisir le webtoon mis en avant",
  "accueil.une.selection": "Mettre {titre} en avant",
  "accueil.une.ouvrir": "Ouvrir la fiche de {titre}",
  "accueil.decouverte.titre": "Découverte",
  "accueil.decouverte.sous.titre": "Tirée au hasard de vos sources",
  "accueil.decouverte.chargement": "Chargement de la découverte.",
  "accueil.decouverte.plus": "Charger plus",
  "accueil.decouverte.plus.rien": "Aucune nouvelle série pour ce tirage.",
  "accueil.decouverte.vide":
    "Aucune série découverte pour l’instant. Vérifiez les sources de l’accueil dans les paramètres.",
  "reglages.sidebar.chercher": "Chercher un réglage",
  "reglages.sidebar.note": "Les réglages sont enregistrés sur cet appareil.",
  "reglages.sidebar.aucune": "Aucun réglage ne correspond.",
} as const;

type Cle = keyof typeof FR;

/**
 * Traductions anglaises. Le type `Record<Cle, string>` fait échouer
 * `pnpm typecheck` dès qu'une clé française n'a pas de traduction : c'est la
 * seule garantie qu'on ne peut pas contourner sans le voir.
 */
const EN: Record<Cle, string> = {
  "nav.accueil": "Home",
  "nav.catalogues": "Catalogues",
  "nav.telechargements": "Downloads",
  "nav.parametres": "Settings",
  "app.nom": "Tatami",

  "tri.source": "Site order",
  "tri.az": "A → Z",
  "tri.za": "Z → A",
  "tri.titre": "Sort titles",
  "reglages.telechargement": "Download",
  "reglages.par.page": "Number of webtoons per page",
  "reglages.catalogues": "Catalogues shown",
  "reglages.rating.suggestive": "Suggestive — default, excludes adult content",
  "reglages.rating.safe": "Safe — several sources then return zero results",
  "reglages.rating.all": "All — no filter",
  "reglages.contenu": "Content",
  "reglages.contenu.affiche": "Content shown",
  "reglages.contenu.note":
    "One rating at a time: sources do not accept several. Sources that expose no rating are not filtered.",

  "reglages.categories": "Favourite categories",
  "reglages.categories.note":
    "A favourite belongs to a single category. Deleting a category does not delete its favourites: they go back to “no category”.",
  "reglages.categories.vide": "No category yet.",
  "reglages.categories.nouvelle": "New category…",
  "reglages.categories.ajouter": "Add",
  "reglages.categories.supprimer": "Delete",
  "reglages.categories.monter": "Move {nom} up",
  "reglages.categories.descendre": "Move {nom} down",
  "reglages.categories.nom": "Name of category {nom}",
  "reglages.categories.couleur": "Colour of {nom}",
  "reglages.categories.favoris": "Favourites in this category: {n}",

  "reglages.reseau": "Network",
  "reglages.reseau.delai": "Timeout",
  "reglages.reseau.secondes": "{n} seconds",
  "reglages.reseau.note":
    "Some sources scan their whole catalogue before answering (EXHENTA: 36 s). Past the timeout the source is marked as down rather than made to wait.",

  // --- System notifications (task 3.3) ---
  "notif.titre": "New chapters",
  "notif.titre.panneau": "System notifications",
  "notif.c1": "1 new chapter",
  "notif.cn": "{n} new chapters",
  "notif.c1p": "1 new chapter or more",
  "notif.cnp": "{n} new chapters or more",
  "notif.s1": "1 series",
  "notif.sn": "{s} series",
  "notif.reglage": "Tell me when a run finds something",
  "notif.reglage.note":
    "One alert per run, never one per chapter. Turning this off does not stop the watch.",
  "notif.reglage.note2":
    "While the window has focus the alert stays quiet: the “updates” feed on the home screen already shows the same thing.",

  // --- Diagnostic logs (task 5.5) ---
  "journal.titre": "Diagnostic logs",
  "journal.exporter": "Export a report",
  "journal.exporter.note":
    "Writes a text file in your Downloads, to attach to a bug report.",
  "journal.purger": "Delete the logs",
  "journal.purger.note":
    "Deletes the logs written on disk. Your library is untouched.",
  "journal.fait": "Report written: {chemin}",
  "journal.purge.ok": "{n} file(s) deleted.",
  "journal.purge.rien": "No log to delete.",
  "journal.mention":
    "The report contains your counts and your source identifiers, which help diagnose. Your manga URLs are replaced by a fingerprint.",
  "journal.echec": "Failed: {raison}",

  // --- Autostart (task 3.4) ---
  "demarrage.titre": "Start on login",
  "demarrage.reglage": "Launch Tatami when I sign in",
  "demarrage.lecture": "Reading the system state…",
  "demarrage.indisponible":
    "The system refuses to register an autostart entry; the option stays unavailable.",
  "demarrage.note":
    "Independent from “closing hides to the notification area”: the two settings do not have the same consequence.",

  // --- Application updates (ADR 0020) ---
  "maj.titre": "Updates",
  "maj.auto": "Check for updates on startup",
  "maj.auto.note":
    "At most one check every 24 hours. The request reads the published releases page on GitHub, which sees your IP address; nothing else is sent.",
  "maj.version": "Installed version: {version}",
  "maj.dernier": "Last check: {date}",
  "maj.verifier": "Check for updates",
  "maj.verification": "Checking…",
  "maj.disponible": "Version {version} is available.",
  "maj.a.jour": "Tatami is up to date.",
  "maj.installer": "Download and install {version}",
  "maj.confirmer":
    "Tatami will close, install version {version}, then restart. Continue?",
  "maj.telechargement": "Downloading the update…",
  "maj.progression": "Downloading: {p}%",
  "maj.toast": "Update {version} available in Settings.",
  "maj.file.active":
    "A chapter download is in progress: finish it before installing an update, or the queue would be lost.",
  "maj.erreur.reseau": "The releases page is unreachable. Check your connection, then try again.",
  "maj.erreur.signature":
    "The update could not be verified (missing or invalid signature). Nothing was installed.",
  "maj.erreur.espace": "There is not enough disk space to download the installer.",
  "maj.erreur.droits":
    "Windows refused to write the downloaded file. Check the permissions of the download folder.",
  "maj.erreur.non.configure":
    "This build has no update channel (no updater configuration): it does not query the network.",
  "maj.erreur.inconnu": "The check failed. Try again later.",

  // --- Notification area (task 3.4) ---
  "zone.ouvrir": "Open Tatami",
  "zone.quitter": "Quit",

  // --- Durations (shared with the scheduler settings) ---
  "duree.min": "{n} min",
  "duree.heure1": "1 h",
  "duree.heure": "{n} h",
  "duree.jour1": "1 day",
  "duree.jour": "{n} days",

  // --- Scheduler settings (task 3.5) ---
  "plan.titre": "New-chapter watch",
  "plan.chargement": "Reading settings…",
  "plan.actif": "Look for new chapters",
  "plan.dernier": "Last checked: {quand}.",
  "plan.jamais": "No check recorded since the watch started.",
  "plan.periode": "Frequency",
  "plan.periode.valeur": "every {duree}",
  "plan.periode.heure1": "every 1 hour",
  "plan.delai.source": "Delay between two requests to the same source",
  "plan.delai.valeur": "{n} s",
  "plan.max.passe": "Favourites checked per run",
  "plan.max.sources": "Sources queried per run",
  "plan.auto.telecharger": "Automatically download new chapters of favourites",
  "plan.auto.note":
    "Chapters found by the watch are downloaded one by one in the background: at most two downloads at a time, one per source.",
  "plan.note":
    "Favourites skipped because of a cap are not lost: they go to the front of the next run.",
  "plan.erreur": "Unreadable setting: {detail}",

  // --- Source status screen (task 5.4) ---
  // --- "Updates" feed (task 3.2) ---

  "etat.titre": "Source status",
  "etat.tout.va":
    "No source has failed. Recorded failures are cleared as soon as a visit succeeds.",
  "etat.resume1": "1 source failed during a visit.",
  "etat.resume": "{n} sources failed during visits.",
  "etat.sources1": "1 source",
  "etat.sources": "{n} sources",
  "etat.source": "Source",
  "etat.code": "Error",
  "etat.dernier": "Reported",
  "etat.mention": "Each row shows the latest reported failure, its reason, and when it happened. Any successful response clears it, even with no results.",
  "etat.reessayer": "Retry all",

  // --- Translated age of an event (was hardcoded French in `sinceFr`) ---
  "temps.aujourdhui": "today",
  "temps.instance": "just now",
  "temps.min": "{n} min ago",
  "temps.heure": "{n} h ago",
  "temps.jour": "{n} d ago",
  "temps.mois1": "1 month ago",
  "temps.mois": "{n} months ago",
  "temps.an": "1 year ago",
  "temps.ans": "{n} years ago",

  "reglages.apparence": "Appearance",
  "reglages.apparence.sombre": "Dark",
  "reglages.apparence.clair": "Light",
  "reglages.apparence.note":
    "The reader stays dark in both themes: pages are mostly white, and a light background would make their edges disappear.",
  "reglages.langue": "Language",
  "reglages.langue.fr": "Français",
  "reglages.langue.en": "English",
  "reglages.langue.note":
    "Changes the language of the whole interface. Titles stay in their original language.",

  "catalogue.sources.disponibles": "{n} sources available",
  "catalogue.sources.desactivees": "{n} disabled",
  "catalogue.rechercher": "Search a catalogue…",
  "catalogue.langue.toutes": "All",
  "catalogue.desactivees.afficher": "Show the {n} disabled source{s}",
  "catalogue.reactiver.tout": "Enable all",
  "catalogue.hors.service": "down",
  "catalogue.desactivees.note":
    "Disabled sources stay recorded, they are only hidden.",
  "catalogue.vide.titre": "No source to show",
  "catalogue.vide.texte": "No source matches “{nom}”.",
  "catalogue.ouvrir": "Open source {nom}",
  "catalogue.desactiver": "Disable source {nom}",
  "catalogue.reactiver": "Enable source {nom}",
  "catalogue.epingler": "Pin source {nom}",
  "catalogue.desespingler": "Unpin source {nom}",
  "catalogue.epinglees": "Pinned sources",

  // --- Global search (2026-10-15) ---
  // A title searched across ALL active sources, from the catalogue. The summary
  // is made of fragments that each stand alone: a single "{n} sources · {m}
  // failed" key would lie about the plural of one of the two languages
  // (measured on 2026-10-06: "1 sources"). Hence one singular and one plural
  // key per fragment, chosen in code.
  "catalogue.recherche.libelle": "Search a webtoon across all sources",
  "catalogue.recherche.placeholder": "Webtoon title…",
  "catalogue.recherche.lancer": "Search",
  "catalogue.recherche.attente": "Searching…",
  "catalogue.recherche.effacer": "Clear search",
  "catalogue.recherche.langue": "Language of the sources searched",
  "catalogue.recherche.toutes.langues": "All languages",
  "catalogue.recherche.recents": "Recent searches",
  "catalogue.recherche.vide": "No active source returned a result.",
  "catalogue.recherche.pour": "Results for “{q}”",
  "catalogue.recherche.erreur": "Search failed: {raison}",
  "catalogue.recherche.voir.plus": "Show more results",
  "catalogue.recherche.resultats1": "{n} result",
  "catalogue.recherche.resultats": "{n} results",
  "catalogue.recherche.interrogees1": "{n} source searched",
  "catalogue.recherche.interrogees": "{n} sources searched",
  "catalogue.recherche.echec1": "{n} source failed",
  "catalogue.recherche.echec": "{n} sources failed",
  "catalogue.recherche.partielle": "partial search",

  // --- Custom sources (S2) ---
  "sources.perso.titre": "Custom sources",
  "sources.perso.note":
    "Import a JavaScript script (.js, max 256 KB) that adapts to a site not covered by built-in sources. The engine loads it on startup.",
  "sources.perso.importer": "Import a script…",
  "sources.perso.en.cours": "Importing…",
  "sources.perso.exemple": "Download the example script",
  "sources.perso.exemple.ok": "Example saved: {chemin}",
  "sources.perso.vide": "No custom sources.",
  "sources.perso.supprimer": "Delete source {nom}",
  "sources.perso.ok": 'Source "{nom}" imported.',
  "sources.perso.erreur": "Import failed: {raison}",
  "sources.perso.suppr.ok": 'Source "{nom}" deleted.',
  "sources.perso.suppr.erreur": "Deletion failed: {raison}",
  // An imported file is not a LOADED file: the engine can refuse to evaluate it,
  // and it only says so on stderr. Without this line the settings screen showed
  // a broken script as if it worked (measured 2026-10-10). Only the refusal is
  // shown: a "loaded" note on every row would be decoration.
  "sources.perso.refuse": "Refused by the engine: {raison}",
  "sources.perso.confirmer": "Delete {nom}",
  "sources.perso.annuler": "Cancel",
  "catalogue.perso": "Custom",
  "catalogue.import.compte": "{n} imported source{s}",

  "fiche.ajouter.favori": "♡ Add to favourites",
  "fiche.dans.favoris": "♥ In your favourites",
  "fiche.sans.categorie": "No category",
  "fiche.sans.details":
    "This source provides neither a summary nor metadata for this series.",

  "accueil.oublier.titre": "Forget {titre} in the history",
  "accueil.ouverture": "Opening…",
  "accueil.page.sur": "page {p}/{n} · {quand}",
  "catalogue.bandeau.langues": "All languages",
  "catalogue.compte.langues":
    "{n} sources across {langs} languages. Pick a language to browse its sources.",
  "catalogue.chargement": "Loading series…",
  "catalogue.chargement.sources": "Loading catalogues…",
  "chapitres.chargement": "Loading chapters…",
  "accueil.chargement": "Loading your library…",
  "telechargements.chargement": "Loading the downloaded library…",
  "lecteur.page.sur": "{n} / {total}",
  "catalogue.vide.langue": "Every source in this language is disabled.",
  "telechargements.verification.ouverte":
    "{source} asks for a verification: a window will open, confirm there yourself then retry the download.",
  "telechargements.verification.titre": "Verification — {source}",
  "telechargements.verification.note":
    "Confirm in the site window. Once done, come back and retry the download: the cookie is sent automatically.",
  "telechargements.verification.appliquer": "Done, apply",
  "telechargements.verification.fermer": "Close",
  "telechargements.verification.aucun.cookie":
    "No cookie: the verification is probably not finished.",
  "telechargements.verification.cookies":
    "{n} cookie(s) sent to {source}. Retry the download.",
  "telechargements.verification.erreur": "Verification not applied: {detail}",
  "telechargements.lecture.VIDE":
    "The file for “{chapitre}” contains no readable page. Download it again, or open the .cbz in another reader.",
  "telechargements.lecture.horsligne":
    "Offline — read from the downloaded file",
  "telechargements.lecture.lancer": "Read",
  "lecteur.navigation": "Change page",
  "lecteur.retour.fiche": "Back to details",
  "lecteur.retour.source": "Back to the source",
  "lecteur.haut": "Back to the start of the chapter",
  "lecteur.page.precedente": "Previous page",
  "lecteur.page.suivante": "Next page",
  "liste.haut": "Back to top of the list",
  "lecteur.largeur": "Page width as a percentage",
  "lecteur.chapitre": "Change chapter",
  "lecteur.chapitre.precedent": "Previous chapter",
  "lecteur.chapitre.suivant": "Next chapter",
  "lecteur.chapitre.position": "Chapter {n} of {total}",
  "lecteur.chapitre.suivant.nom": "Next chapter · {chapitre}",
  "lecteur.chapitre.fin": "Last chapter of the series.",
  "lecteur.auto.groupe": "Auto-scroll",
  "lecteur.auto.jouer": "Start auto-scroll",
  "lecteur.auto.pause": "Pause auto-scroll",
  "lecteur.auto.vitesse": "Auto-scroll speed",
  "lecteur.auto.vitesse.valeur": "{n} px/s",
  "lecteur.mode": "Reading mode",
  "lecteur.options": "Reading options",
  "lecteur.options.fermer": "Close reading options",
  "lecteur.mode.webtoon": "Webtoon strip",
  "lecteur.mode.page": "Page",
  "lecteur.mode.sens": "Reading direction (RTL for manga)",
  "lecteur.mode.double": "Double page",
  "lecteur.mode.ajustement": "Page fit",
  "lecteur.mode.largeur": "Fit width",
  "lecteur.mode.hauteur": "Fit height",
  "lecteur.chapitre.raccourci": "Previous / next chapter: N and P",
  "lecteur.chapitre.raccourci.court": "N/P",
  "lecteur.signet.info": "Bookmark this page to find it later",
  "lecteur.page.une": "Page {n}",
  "lecteur.rail": "Page previews",
  "lecteur.rail.page": "Go to page {n}",
  "lecteur.rail.afficher": "Show page previews",
  "lecteur.rail.masquer": "Hide page previews",
  "lecteur.page.indisponible.numero": "Page {n}: {reason}",
  "lecteur.plein.ecran": "Fullscreen",
  "lecteur.plein.ecran.erreur": "Fullscreen unavailable: {raison}",
  "telechargements.chapitres.ouvrir": "Choose a chapter",
  "telechargements.chapitres.aucun": "No chapter downloaded yet.",
  "lecteur.horsligne": "Offline",
  "lecteur.chargement": "Loading chapter…",
  "lecteur.chargement.detail": "Preparing the source — {s} s",
  // « not served by the source » : the wording matters. Measured on
  // `custom:mangadex-api` (2026-10-09) — chapter 1 serves 7/8 pages as ~200 KB
  // JPEGs, chapter 3 serves 0/8, same code, same second. The 404 is MangaDex's,
  // so the English must not blame the network or the app.
  "lecteur.page.indisponible": "Page not served by the source.",
  "lecteur.pages.manquantes":
    "{n} of {total} pages are not served by the source. The rest of the chapter is readable.",
  "telechargements.vide.titre": "No downloaded webtoon yet.",
  "telechargements.vide.note":
    "Download chapters from a page: they appear here, readable offline.",
  "telechargements.preparation": "Preparing…",
  "telechargements.pages.compte": "{n}/{total} pages",
  "telechargements.etape.liste": "fetching the chapter list…",
  "telechargements.etape.fichiers": "checking files already on disk…",
  "telechargements.recap": "Downloads summary",
  "telechargements.stat.webtoons": "webtoon{s}",
  "telechargements.stat.chapitres": "chapters",
  "telechargements.stat.disque": "on disk",
  "telechargements.stat.a.completer": "to finish",
  "telechargements.vos.webtoons": "Your webtoons",
  "telechargements.chapitres.compte": "{n}/{total} chapters",
  "telechargements.chapitres.compte1": "{n}/{total} chapter",
  "telechargements.chapitres.sans.total": "{n} chapters",
  "telechargements.chapitres.sans.total1": "1 chapter",
  "telechargements.etat.termine": "Complete",
  "telechargements.etat.partiel": "Partial",
  "chapitres.selection.scope.filtre": "On filtered chapters",
  "chapitres.selection.scope.tous": "Select",

  // --- Webtoon folder import (task 2.4) ---
  "import.titre": "Import a folder",
  "import.note":
    "Copies the .cbz files from a folder on your disk into the library, so you can read them offline.",
  "import.dossier.choisir": "Choose a folder…",
  "import.en.cours": "Importing…",
  "import.rapport.fermer": "Hide the result",
  "import.rapport.ok": "Imported {n} chapters into “{titre}”.",
  "import.rapport.ok1": "Imported 1 chapter into “{titre}”.",
  "import.rapport.refuses": "{n} files were not imported:",
  "import.rapport.refuse1": "1 file was not imported:",
  "import.erreur": "Import failed: {raison}",
  // Import refusal reasons: the keys are the **codes** returned by Rust.
  "import.refus.pas-un-cbz": "not a .cbz file",
  "import.refus.archive-illisible": "unreadable archive ({detail})",
  "import.refus.aucune-image": "the archive holds no image",
  "import.refus.nom-chapitre":
    "this file name cannot be used as a chapter name",
  "import.refus.collision":
    "another chapter in this folder is already named {detail}",
  "import.refus.copie-impossible": "copy failed ({detail})",
  "telechargements.file": "Download queue",
  "telechargements.file.interrompue": "Interrupted queue",
  "telechargements.file.interrompue.note":
    "{n} webtoon{s} were still waiting for chapters. Already downloaded chapters will be skipped.",
  "telechargements.file.reprendre": "Resume the queue",
  "telechargements.file.abandonner": "Abandon the queue",
  "accueil.incognito": "Incognito",
  "accueil.vider.historique": "Clear history",
  "accueil.incognito.note":
    "Hides adult-rated or keyword-flagged titles from Home (resume, bookmarks, favourites). They stay reachable through search.",
  "accueil.reprendre": "Resume",
  "accueil.oublier": "Forget",
  "accueil.fiche.titre": "Open the details for {titre}",
  "notification.fermer": "Close the notification",
  "guide.titre": "Tatami guide",
  "guide.etiquette": "Getting started",
  "guide.ouvrir": "Open guide",
  "guide.fermer": "Close guide",
  "guide.reglages.titre": "Integrated guide",
  "guide.reglages.info": "Show or hide the guide and its help button.",
  "guide.reglages.activer": "Show guide",
  "guide.reglages.activer.note": "When enabled, the guide appears on first launch and the “?” button stays available.",
  "guide.reglages.bouton": "Show “?” button",
  "guide.reglages.bouton.note": "Hiding the button does not prevent reopening the guide from this setting.",
  "guide.terminer": "Finish",
  "guide.action.sources": "Open sources",
  "guide.action.catalogue": "Open catalog",
  "guide.action.lectures": "Open reading",
  "guide.action.telechargements": "Open downloads",
  "guide.action.lecteur": "Choose a reading",
  "guide.action.reglages": "Open settings",
  "guide.global.intro": "Tatami brings sources, reading, library and downloads together. Here are the essentials.",
  "guide.global.sources.titre": "Sources",
  "guide.global.sources.texte": "Choose a source in Catalog. Custom sources can be imported in Settings → Personal sources.",
  "guide.global.catalogue.titre": "Catalog",
  "guide.global.catalogue.texte": "Filter sources by language, use global search and open a series to see its chapters.",
  "guide.global.lectures.titre": "Reading",
  "guide.global.lectures.texte": "Collection keeps favourites, history and bookmarks, and lets you resume a series, chapter or exact page.",
  "guide.global.telechargements.titre": "Downloads",
  "guide.global.telechargements.texte": "Download chapters from a series page or import local folders/.cbz files from Downloads.",
  "guide.global.lecteur.titre": "Reader",
  "guide.global.lecteur.texte": "The bottom dock handles navigation. The gear opens reading options; the preview rail jumps to a page.",
  "guide.global.reglages.titre": "Settings",
  "guide.global.reglages.texte": "Storage folder, appearance, language, personal sources, scheduler and notifications are grouped in Settings.",
  "toast.categorie.info": "Information",
  "toast.categorie.download": "Download",
  "toast.categorie.resume": "Reading",
  "toast.categorie.new": "New chapters",
  "toast.categorie.update": "Update",
  "toast.categorie.error": "Error",
  "toast.telechargement.termine.titre": "Download complete",
  "toast.telechargement.erreur.titre": "Download incomplete",
  "toast.action.ouvrir.telechargements": "View downloads",
  "toast.action.reprendre": "Resume",
  "toast.nouveaux.titre": "New chapters",
  "toast.nouveaux.description": "{n} chapters across {s} series",
  "toast.action.nouveautes": "View updates",
  "maj.disponible.titre": "Update available",
  "toast.action.voir.mise.a.jour": "View update",
  "accueil.rouvrir": "Open",
  "accueil.retirer": "Remove",

  "fiche.chapitres.vide": "No chapter available on this source.",
  "source.chapitres.vide": "Click a webtoon to see its chapters.",
  "source.chapitres.nombre": "Chapter count",
  "source.vide": "No result on this source.",
  "source.chargement.long": "This source is slow to answer. If a verification window opened, solve it to continue.",
  "telechargements.dossier": "Downloads folder",
  "telechargements.dossier.note":
    "Chapters are written to this folder, one .cbz per chapter. Changing it moves nothing: existing downloads stay where they are, and the library will only show the ones in the new folder.",
  "telechargements.dossier.parcourir": "Choose a folder…",
  "telechargements.dossier.defaut": "Back to the default folder",
  "telechargements.dossier.ligne": "Downloads folder:",
  "telechargements.dossier.change":
    "Folder changed. New downloads will go there.",
  "telechargements.dossier.retour": "Back to {chemin}",
  "telechargements.dossier.erreur": "Downloads folder: {raison}",
  "sauvegarde.titre": "Library backup",
  "sauvegarde.note":
    "Saves favourites, categories, reading positions and bookmarks into a JSON file. Downloaded files stay where they are.",
  "sauvegarde.exporter": "Export…",
  "sauvegarde.importer": "Import…",
  "sauvegarde.export.ok":
    "Backup written to {chemin} — favourites: {favoris} · read chapters: {historique} · bookmarks: {signets} · categories: {categories}",
  "sauvegarde.import.ok":
    "Library updated from {chemin} — favourites: {favoris} · read chapters: {historique} · bookmarks: {signets} · categories: {categories}",
  "sauvegarde.fusion":
    "Importing only adds and updates, never the opposite: nothing you already have is removed or moved back.",
  "sauvegarde.erreur": "Backup: {raison}",
  "telechargements.pause": "Pause",
  "telechargements.pause.note":
    "The current chapter finishes, then the queue stops. Resuming continues where it left off.",
  "telechargements.pause.etat": "paused",
  "telechargements.effacer.file": "Clear the queue",
  "telechargements.supprimer.titre": "Delete {nom}?",
  "telechargements.supprimer.note":
    "{n} chapter(s), {poids} will be deleted from the downloads folder. The webtoon stays downloadable.",
  "telechargements.supprimer.definitif": "Delete permanently",
  "telechargements.nettoyage.bouton": "Delete the read chapter",
  "telechargements.nettoyage.titre": "Delete a downloaded chapter",
  "telechargements.nettoyage.note": "“{chapitre}” was read to the last page. The file will be deleted from disk, irreversibly.",
  "telechargements.nettoyage.confirmer": "Delete this chapter",
  "telechargements.nettoyage.ok": "Chapter deleted from disk.",
  "telechargements.nettoyage.aucun": "No finished chapter for this webtoon.",
  "telechargements.annuler": "Cancel",
  "telechargements.vider": "Clear the list",
  "telechargements.vider.titre": "Clear the downloads list?",
  "telechargements.vider.note":
    "{n} webtoon{s}, {chapitres} chapter(s) ({poids}) will be deleted from the downloads folder. Favourites and the catalogue are untouched.",
  "telechargements.vider.definitif": "Delete all",
  "telechargements.vider.file":
    "The download queue is running: pause it before clearing the list.",
  "telechargements.vider.fait": "{n} webtoon{s} deleted.",
  "telechargements.vider.partiel":
    "Incomplete deletion: {n} webtoon{s} still present ({raison}). The list was refreshed.",

  "lecteur.signet": "Bookmark",
  "lecteur.signet.actif": "Bookmark ✓",

  "erreur.lecture": "Cannot read: {raison}",
  "erreur.chapitres": "Chapters unavailable: {raison}",
  "erreur.reprise.introuvable":
    "Resume point not found: this chapter is not in the source's list.",
  "erreur.source.inconnue":
    "Unknown source: this series is not attached to any catalogue. Open its page from the catalogue, or try again from Home.",
  "erreur.chapitre.vide": "This chapter has no readable page.",
  "erreur.signet": "Bookmark: {raison}",
  "erreur.categorie": "Category: {raison}",
  "erreur.favori": "Favourite: {raison}",
  "erreur.chapitre.lu": "Read chapters: {raison}",
  "erreur.source": "Cannot enable source: {raison}",
  "erreur.reactivation": "Cannot re-enable: {raison}",
  "erreur.purge": "Cannot clear: {raison}",
  "erreur.delai": "{source} did not answer in time. Site down or very slow.",
  "erreur.verification":
    "{source} asks for an anti-bot check, not handled yet.",
  "erreur.verification.non.rejouable":
    "{source} requires a verification the app cannot replay. Opening the source in a browser still works.",
  "erreur.sourcebloquee":
    "{source} is refused by its anti-robot protection, with no check to pass. Opening the source in a browser is the only way.",
  "challenge.domaine.indisponible":
    "The verification URL does not match any domain declared for this source.",
  "challenge.transport.reussi":
    "{source}: page obtained through the browser ({octets}), with no check to pass.",
  "challenge.transport.attente":
    "{source}: fetching the page through the browser…",
  "challenge.transport.echoue":
    "{source}: the page could not be obtained through the browser ({raison}).",
  "challenge.non.rejouable":
    "The check for {source} succeeded, but the site still refuses the request. This is not a connection problem: the source stays unreachable from the app.",
  "erreur.source.bloquee":
    "The verification for {source} could not be reproduced: this source remains inaccessible.",
  "erreur.compte.requis":
    "{source} asks for an account to open this chapter. This source is unusable without one.",
  "erreur.surcharge": "{source} is overloaded. Try again in a few minutes.",
  "erreur.domaine": "The domain of {source} no longer exists.",
  "erreur.404": "{source} returns 404: the source is out of service.",
  "erreur.403": "{source} blocks requests (403).",
  "erreur.serveur": "{source} returned a server error.",
  "erreur.source.morte":
    "{source} is out of service: its domain is gone or the requested page no longer exists.",
  "erreur.origine.injoignable":
    "{source} is temporarily unavailable: the site server no longer responds (Cloudflare).",
  "erreur.parseur.perime":
    "{source} changed its pages: its parser needs to be updated.",
  "erreur.categories.ordre": "Category order: {raison}",
  "erreur.suppression": "Cannot delete: {raison}",
  "erreur.telechargement": "Download: {raison}",
  "erreur.telechargement.chapitre": 'Chapter "{chapitre}": {raison}',
  "erreur.fiche": "Details unavailable: {raison}",
  "telechargements.deja.la": "already there",
  "telechargements.en.echec": "failed",
  "telechargements.chapitres.nouveaux": "{n} new chapter(s)",

  // --- Labels that were written in French inside the JSX (audit 2026-10-08) ---
  //
  // Same fourteen strings as the French section above. The chapter counter was
  // the clearest case: it built its plural by hand, which the "System
  // notifications" section already forbids by convention, because French and
  // English do not share a rule.
  "chapitres.compte1": "{n} chapter · {k} selected",
  "chapitres.compte": "{n} chapters · {k} selected",
  "chapitres.compte.selection1": "{n} chapter · 1 selected",
  "chapitres.compte.selection": "{n} chapters · {k} selected",
  "chapitres.lus": "{n}/{total} read",
  "chapitres.tout.lu": "Mark all as read",
  "chapitres.tout.non.lu": "Mark all as unread",
  "libelle.aucun": "None",
  "libelle.rechercher": "Search",
  "libelle.annuler": "Cancel",
  "libelle.selectionner": "Select",
  "libelle.categories.vides":
    "Create your categories in Settings to sort your favourites.",
  "libelle.recherche.aria": "Search a webtoon in this source",
  "libelle.recherche.placeholder": "Search a webtoon.",
  "libelle.selection.nb": "Number of chapters to select ({n})",
  "libelle.selection.un": "Select {chapitre}",
  "libelle.marquer.lu": "Mark {chapitre} as read",
  "libelle.marquer.non.lu": "Mark {chapitre} as unread",
  "libelle.lu": "Read",
  "libelle.non.lu": "Unread",
  "libelle.chapitre.introuvable": "No chapter matches “{q}”.",
  "libelle.webtoon.sans.chapitre": "This webtoon has no readable chapter left.",
  "libelle.verification.note":
    "This site asks for an anti-robot check. Solve it in the window that is about to open, then come back: the cookies are sent to the engine and the request is replayed.",
  "libelle.verification.resoudre": "Solve the check",
  "libelle.verification.applique": "Done, retry",
  "libelle.verification.cookies": "{n} cookie(s) sent to {source}.",
  "libelle.verification.fenetre.fermee":
    "The check window is closed, so its cookies cannot be read. Reopen the window, solve the check, then click here.",
  "libelle.verification.non.appliquee": "Check not applied:",
  "libelle.verification.annulation": "Could not cancel: {raison}",
  "fiche.statut": "Status",
  "fiche.reprendre": "Resume reading",
  "fiche.reprendre.chapitre": 'Resume "{chapitre}"',
  "libelle.chapitre.ici": "You are here",
  "libelle.chapitre.en.cours": "You are here · page {page}/{total}",
  "libelle.chapitre.courant": "Current chapter: {chapitre}",
  "libelle.chapitre.premium":
    "Subscribers only — readable with an active subscription",
  "fiche.auteur": "Author",
  "fiche.genres": "Genres",
  "fiche.titre.alternatif": "Alternative title",
  "fiche.note": "Rating",
  "fiche.note.valeur": "{note} / 5",
  "fiche.source": "Source",
  "fiche.etat.ONGOING": "Ongoing",
  "fiche.etat.FINISHED": "Finished",
  "fiche.etat.ABANDONED": "Abandoned",
  "fiche.etat.LICENSED": "Licensed",
  "fiche.etat.PUBLISHING_FINISHED": "Publication finished",
  "fiche.etat.ON_HIATUS": "On hiatus",
  "fiche.etat.NOT_YET": "Not yet published",
  "fiche.etat.DISCONTINUED": "Discontinued",
  "lia.aller.page": "Go to page",
  "lia.selection.rapide": "Quick chapter selection",
  "lia.lecture.rapide": "Quick read marking",
  "lia.filtrer": "Filter chapters by number or title",
  "lia.filtrer.court": "Filter a chapter…",
  "libelle.tout": "All",
  "libelle.supprimer": "Delete",
  "libelle.telecharger": "Download",
  "libelle.telecharger.un": "Download {chapitre}",
  "sources.tout.desactiver": "Disable all",
  "sources.tout.activer": "Enable all",
  "dl.en.cours": "Downloading.",
  "dl.selection": "Download selection ({n})",
  "dl.compter": "Download ({n})",
  "dl.ajouter.file": "Add to queue ({n})",
  "recent.en.cours": "{n} in progress.",
  "notice.telecharge": "Downloaded: {f}",
  "notice.lot": "{n} chapters downloaded.",
  "notice.lot.echecs": "{n} chapters downloaded, {e} failed.",
  "notice.telechargement.file": "« {chapitre} » queued ({n} waiting)",
  "selection.webtoon1": "{n} webtoon selected",
  "selection.webtoon": "{n} webtoons selected",
  "catalogue.webtoon1": "{n} webtoon",
  "catalogue.webtoon": "{n} webtoons",
  "catalogue.source1": "{n} source",
  "catalogue.source": "{n} sources",
  "bandeau.base_en_memoire":
    "The database is in memory: favourites and history will not be persisted.",

  // Contreparties des seize clés ajoutées au dictionnaire FR le 2026-10-15.
  "fiche.categorie": "Category",
  "lecteur.page.intitre": "Page",
  "chapitre.pick.derniers": "Last {n}",
  "chapitre.pick.premiers": "First {n}",
  "chapitre.afficher.plus": "Show more ({n} remaining)",
  "filtre.effacer": "Clear ({n})",
  "filtre.genres.total": "{n} genres in total",
  "filtre.genres.voir.reste": "See the {n} others",
  "filtre.genres.reduire": "Show less",
  "carte.chapitres": "{n} ch.",
  "carte.adulte": "ADULT",
  "carte.adulte.titre": "Adult content",
  "catalogue.compte.titres": "{visibles} / {total} catalogues",
  "catalogue.tronque": "First 200 catalogues out of {n}. Use the search for the others.",
  "recherche.chargement": "Loading…",
  "recherche.voir.plus": "Show more ({n} loaded)",
  "sources.voir.plus": "Show more ({n} remaining)",
  "survol.resume": "Summary",

  // Home, Settings and My Reading redesign (2026-12-18).
  "nav.collection": "My collection",
  "lectures.sous.titre": "Favourites, reading and bookmarks",
  "collection.vues": "Collection sections",
  "collection.favoris": "Favourites",
  "collection.historique": "History",
  "collection.signets": "Bookmarks",
  "collection.rechercher": "Search my collection",
  "collection.recherche.vide": "No result for “{q}”.",
  "collection.signets.vide": "No bookmarks yet.",
  "collection.signets.vide.note": "Mark a page in the reader to find it here.",
  "lectures.vide.titre": "No reading history yet.",
  "lectures.vide.note": "Open a webtoon from the catalogues to start reading.",
  "lectures.explorer": "Browse catalogues",
  // --- Library (favourites) ---
  "biblio.filtre": "Filter favourites by category",
  "biblio.toutes": "All",
  "biblio.avancement": "{n}/{total} chapters read",
  "biblio.chapitres": "Chapters",
  "biblio.retirer.titre": "Remove {titre} from favourites",
  "biblio.vide.titre": "No favourites yet.",
  "biblio.vide.note": "Add a series from its page (☆) to find it here.",
  "biblio.vide.filtre": "No favourites in this category.",
  "biblio.vide.filtre.note": "Choose “All” to see your whole library again.",
  "biblio.explorer": "Browse catalogues",
  "tri.recent": "Recently added",
  "reglages.sidebar.titre": "Settings sections",
  "reglages.info.contenu": "Choose which ratings are displayed.",
  "reglages.info.categories": "Organise favourites into categories and colours.",
  "reglages.info.apparence": "Switch between the dark and light theme.",
  "reglages.info.langue": "Change the interface language.",
  "reglages.info.dossier": "Where downloaded chapters are saved.",
  "reglages.info.sauvegarde": "Export or restore the library in a file.",
  "reglages.info.reseau": "Request timeout when contacting sources.",
  "reglages.info.planificateur": "Automatic checks for new chapters.",
  "reglages.info.notifications": "Notifications for new chapters.",
  "reglages.info.demarrage": "Launch the application when Windows starts.",
  "reglages.info.maj": "Check for and install application updates.",
  "reglages.info.journal": "Export or clear diagnostic logs.",
  "reglages.info.lecture": "How many webtoons are loaded per page.",
  "reglages.info.etat": "Source health and latest failures.",
  "reglages.info.catalogues": "Catalogues shown in the Catalogues tab.",
  "reglages.info.sources-perso": "Import or remove custom sources.",
  "reglages.info.accueil": "Sources randomly drawn for the home discovery.",
  "accueil.reglages.titre": "Home discovery",
  "accueil.reglages.note":
    "Series in Featured and the discovery grid are randomly drawn from these sources. Uncheck a source to exclude it.",
  "accueil.reglages.perso": "Use my favourites and reading history when drawing",
  "accueil.reglages.compte": "{actives} of {total} sources",
  "accueil.reglages.reinitialiser": "Enable all",
  "accueil.reglages.desactiver": "Disable all",
  "accueil.reglages.filtrer": "Filter sources…",
  "accueil.reglages.aucune": "No source matches this filter.",
  "accueil.une.titre": "Featured",
  "accueil.une.choisir": "Choose the featured webtoon",
  "accueil.une.selection": "Feature {titre}",
  "accueil.une.ouvrir": "Open the details for {titre}",
  "accueil.decouverte.titre": "Discovery",
  "accueil.decouverte.sous.titre": "Randomly drawn from your sources",
  "accueil.decouverte.chargement": "Loading discovery.",
  "accueil.decouverte.plus": "Load more",
  "accueil.decouverte.plus.rien": "No new series in this draw.",
  "accueil.decouverte.vide":
    "No series discovered yet. Check the home sources in the settings.",
  "reglages.sidebar.chercher": "Search settings",
  "reglages.sidebar.note": "Settings are stored on this device.",
  "reglages.sidebar.aucune": "No setting matches.",
};

const DICTIONNAIRES: Record<Lang, Record<Cle, string>> = { fr: FR, en: EN };

// La langue courante EST l'état de `localStorage` : pas de second magasin à
// tenir à jour, donc aucune variable globale qui pourrait s'en désynchroniser.
const abonnes = new Set<() => void>();

/** La langue est une préférence d'affichage : `localStorage` suffit. */
function lireLangue(): Lang {
  if (typeof window === "undefined") return "fr";
  return window.localStorage.getItem(LANG_KEY) === "en" ? "en" : "fr";
}

function abonner(cb: () => void): () => void {
  abonnes.add(cb);
  return () => abonnes.delete(cb);
}

/**
 * Aligne `document.documentElement.lang` sur la langue réellement stockée.
 *
 * L'attribut n'était posé que dans `setLang`, donc **jamais au démarrage** :
 * mesuré le 2026-10-05, `localStorage` portait `en` et l'attribut valait `fr`.
 * Un lecteur d'écran annonçait donc le français pendant que l'écran affichait
 * l'anglais. Même correction de fond que pour le thème : l'attribut est posé par
 * le script bloquant de `layout.tsx`, **avant** l'hydratation de React. Le poser
 * au chargement du module — ce qu'il faisait — arrive trop tôt pour React, qui
 * signalait « some attributes of the server rendered HTML didn't match ».
 * Ici on ne le fait plus qu'au changement explicite de langue.
 */
function alignerAttribut(): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lireLangue();
}

/** Change la langue et prévient tous les composants. */
export function setLang(lang: Lang): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LANG_KEY, lang);
  }
  // Utile pour les lecteurs d'écran et le rendu des chiffres.
  alignerAttribut();
  abonnes.forEach((cb) => cb());
}

export interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Traduit une clé. Les `{placeholders}` sont remplacés par `vars`. */
  t: (key: Cle, vars?: Record<string, string | number>) => string;
}

/**
 * Accès à la traduction. La langue est lue via `useSyncExternalStore` : le
 * rerendu est déclenché par l'abonnement, pas par un effet, donc un changement
 * de langue est visible immédiatement partout.
 */
export function useI18n(): I18n {
  const lang = useSyncExternalStore(abonner, lireLangue, () => "fr" as Lang);
  const t = (key: Cle, vars?: Record<string, string | number>): string => {
    // Repli sur le français si la clé manque : convertir l'interface écran par
    // écran ne doit jamais afficher une clé brute à l'utilisateur.
    let texte = DICTIONNAIRES[lang][key] ?? FR[key] ?? key;
    if (vars) {
      for (const [nom, valeur] of Object.entries(vars)) {
        texte = texte.replaceAll(`{${nom}}`, String(valeur));
      }
    }
    return texte;
  };
  return { lang, setLang, t };
}

export type { Cle as MessageKey };
