/**
 * Sommaire de l'écran Paramètres : chaque entrée de la barre latérale pointe
 * vers un panneau existant et porte une ligne d'information courte.
 *
 * La liste est la source unique de l'ordre : la page rend les liens depuis ce
 * tableau et chaque panneau porte l'id correspondant (`reglage-<id>`). Les
 * clés i18n restent des littéraux ici, ce que `check-i18n` compte comme usage.
 */

import type { MessageKey } from "../app/i18n";

export type SectionParametres = {
  id: string;
  cleTitre: MessageKey;
  cleInfo: MessageKey;
};

export const SECTIONS_PARAMETRES = [
  { id: "contenu", cleTitre: "reglages.contenu", cleInfo: "reglages.info.contenu" },
  { id: "categories", cleTitre: "reglages.categories", cleInfo: "reglages.info.categories" },
  { id: "apparence", cleTitre: "reglages.apparence", cleInfo: "reglages.info.apparence" },
  { id: "langue", cleTitre: "reglages.langue", cleInfo: "reglages.info.langue" },
  { id: "dossier", cleTitre: "telechargements.dossier", cleInfo: "reglages.info.dossier" },
  { id: "sauvegarde", cleTitre: "sauvegarde.titre", cleInfo: "reglages.info.sauvegarde" },
  { id: "reseau", cleTitre: "reglages.reseau", cleInfo: "reglages.info.reseau" },
  { id: "planificateur", cleTitre: "plan.titre", cleInfo: "reglages.info.planificateur" },
  { id: "notifications", cleTitre: "notif.titre.panneau", cleInfo: "reglages.info.notifications" },
  { id: "guide", cleTitre: "guide.reglages.titre", cleInfo: "guide.reglages.info" },
  { id: "demarrage", cleTitre: "demarrage.titre", cleInfo: "reglages.info.demarrage" },
  { id: "maj", cleTitre: "maj.titre", cleInfo: "reglages.info.maj" },
  { id: "journal", cleTitre: "journal.titre", cleInfo: "reglages.info.journal" },
  { id: "lecture", cleTitre: "reglages.telechargement", cleInfo: "reglages.info.lecture" },
  { id: "etat", cleTitre: "etat.titre", cleInfo: "reglages.info.etat" },
  { id: "catalogues", cleTitre: "reglages.catalogues", cleInfo: "reglages.info.catalogues" },
  { id: "sources-perso", cleTitre: "sources.perso.titre", cleInfo: "reglages.info.sources-perso" },
  { id: "accueil", cleTitre: "accueil.reglages.titre", cleInfo: "reglages.info.accueil" },
] as const satisfies readonly SectionParametres[];

/** Identifiant DOM d'un panneau de réglage (cible du lien de la barre latérale). */
export function ancreSection(id: string): string {
  return `reglage-${id}`;
}

/** Une entrée par identifiant, pour vérifier qu'aucun panneau n'est orphelin. */
export function sectionParId(id: string): SectionParametres | undefined {
  return SECTIONS_PARAMETRES.find((s) => s.id === id);
}
