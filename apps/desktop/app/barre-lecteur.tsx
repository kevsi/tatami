'use client';

/**
 * Barre du lecteur Tatami.
 *
 * Extrait de `page.tsx` le 2026-11-04, deuxième étage après la bande : titre du
 * chapitre, badge hors ligne, navigation entre pages, zoom, chapitre, saut de
 * page et plein écran.
 *
 * Comme pour la bande, ce composant ne **possède** aucune logique : il reçoit
 * les handlers et l'état par props. Le déplacement à petits pas est la règle.
 */
import type { Dispatch, SetStateAction } from 'react';
import { ZOOM_MAX, ZOOM_MIN } from './lecteur-constantes';
import { VITESSE_MAX, VITESSE_MIN } from '../lib/auto-defilement';
import type { ModeLecture } from '../lib/mode-lecture';
import type { I18n } from './i18n';
import type { Chapter } from './lecteur-types';

export type LecteurBarreProps = {
  /** Titre à afficher, déjà arbitré par le père (`reader.mangaTitre || openManga?.title`). */
  titre: string | undefined;
  horsLigne: boolean;
  chapter: Chapter;
  chapters: Chapter[];
  /** Chapitres voisins dans l'ordre de `chapters` (même règle que N/P). */
  chapitrePrecedent: Chapter | null;
  chapitreSuivant: Chapter | null;
  /** Position 1-based du chapitre ouvert dans la série (0 = inconnue). */
  positionChapitre: number;
  /** Mode de lecture courant et son écriture (bande, page, sens, double). */
  modeLecture: ModeLecture;
  changerModeLecture: (patch: Partial<ModeLecture>) => void;
  /** Pages sautées par la navigation (2 en double page). */
  pasPage: number;
  /** Panneau flottant des options (mode, sens, double, ajustement, zoom, vitesse). */
  optionsOuvertes: boolean;
  basculerOptions: () => void;
  /** Auto-défilement : actif, bascule, vitesse (px/s) et changement de vitesse. */
  autoActif: boolean;
  basculerAuto: () => void;
  vitesseAuto: number;
  changerVitesseAuto: (v: number) => void;
  chapterLabel: (chapter: Chapter) => string;
  /** Index de la page courante, 0-based. */
  index: number;
  totalPages: number;
  /** Nombre de pages que la source ne sert pas — le compteur à dire. */
  pagesEnErreur: number;
  marque: boolean;
  pleinEcran: boolean;
  railOuvert: boolean;
  /** Faux pendant le défilement : le dock est démonté, pas seulement masqué. */
  dockVisible: boolean;
  zoom: number;
  pageJump: string;
  readerLoading: boolean;
  setPageJump: Dispatch<SetStateAction<string>>;
  closeReader: () => void;
  /** Quitte le lecteur et rouvre la grille de la source. */
  retourSource: () => void;
  basculerSignet: () => void;
  scrollToPage: (index: number) => void;
  basculerPleinEcran: () => void;
  basculerRail: () => void;
  changeZoom: (zoom: number) => void;
  jumpToPage: (raw: string) => void;
  openReader: (chapter: Chapter) => void;
  t: I18n['t'];
};

export function LecteurBarre({
  titre,
  horsLigne,
  chapter,
  chapters,
  chapitrePrecedent,
  chapitreSuivant,
  positionChapitre,
  modeLecture,
  changerModeLecture,
  pasPage,
  optionsOuvertes,
  basculerOptions,
  autoActif,
  basculerAuto,
  vitesseAuto,
  changerVitesseAuto,
  chapterLabel,
  index,
  totalPages,
  pagesEnErreur,
  marque,
  pleinEcran,
  railOuvert,
  dockVisible,
  zoom,
  pageJump,
  readerLoading,
  setPageJump,
  closeReader,
  retourSource,
  basculerSignet,
  scrollToPage,
  basculerPleinEcran,
  basculerRail,
  changeZoom,
  jumpToPage,
  openReader,
  t,
}: LecteurBarreProps) {
  // En mode pagé RTL, les flèches du dock suivent le sens de lecture : la
  // « page précédente » est à droite.
  const sensRtl = modeLecture.mode === 'page' && modeLecture.sens === 'rtl';
  return (
    <>
      {/* Plus d'en-tête nommé au-dessus de la lecture (demandé le
          2026-12-19) : la page reste nue, et le retour à la fiche vit dans le
          dock, en première position. */}
      {/* Dock d'outils au bas du lecteur, en surimpression. Défilement de la
          bande le range (`dockVisible` faux), clic dans la zone de lecture le
          ramène : lire ne demande pas de boutons sous les yeux. */}
      {dockVisible && (
      <div className="reader-dock" role="toolbar" aria-label={t('lecteur.navigation')}>
        {/* Flèches de chapitre aux deux extrémités du dock (demandé le
            2026-12-19) : même ordre et même limite que les raccourcis N/P. */}
        <button
          className="seg-btn dock-extremite"
          data-action="chapitre-precedent"
          disabled={!chapitrePrecedent}
          onClick={() => chapitrePrecedent && void openReader(chapitrePrecedent)}
          aria-label={t('lecteur.chapitre.precedent')}
          title={t('lecteur.chapitre.precedent')}
        >
          {'«'}
        </button>
        <div className="reader-dock-milieu">
        <button
          className="seg-btn"
          data-action="retour-fiche"
          onClick={closeReader}
          aria-label={t('lecteur.retour.fiche')}
          title={titre ? `${t('lecteur.retour.fiche')} · ${titre}` : t('lecteur.retour.fiche')}
        >
          {'←'} {t('lecteur.retour.fiche')}
        </button>
        <button
          className="seg-btn"
          data-action="retour-source"
          onClick={retourSource}
          aria-label={t('lecteur.retour.source')}
          title={t('lecteur.retour.source')}
        >
          {'←'} {t('lecteur.retour.source')}
        </button>

        {/* Sans cette mention, impossible de savoir si l'affichage vient du
            disque ou du site — donc si une coupure réseau cassera la lecture.
            Cette information change tout pour l'utilisateur. */}
        {horsLigne && (
          <span className="reader-offline" title={t('telechargements.lecture.horsligne')}>
            {t('lecteur.horsligne')}
          </span>
        )}
        {/* Bilan des pages que la source ne sert pas.
            *
            * Le compteur seul ne suffit pas : il se lit comme un compteur
            * de pages, alors que ces pages **n'existent pas** de l'icros de
            * la source. Sans cette ligne, l'utilisateur ne peut pas
            * distinguer un chapitre incomplet d'une application cassee —
            * les deux affichent des images absentes.
            *
            * Mesuré le 2026-10-09 : ch.3 = 0/8 pages servies, ch.1 =
            * 7/8, par le meme code. C'est un fait de la source, pas de
            * l'application. */}
        {pagesEnErreur > 0 && (
          <p className="reader-pages-manquantes" role="status">
            {t('lecteur.pages.manquantes', {
              n: pagesEnErreur,
              total: totalPages,
            })}
          </p>
        )}
        <button
          className={`seg-btn${marque ? ' on' : ''}`}
          aria-pressed={marque}
          onClick={() => void basculerSignet()}
          title={t('lecteur.signet.info')}
        >
          {marque ? t('lecteur.signet.actif') : t('lecteur.signet')}
        </button>

        {/* Navigation du bandeau, dans la barre du lecteur (demande
            explicite). En mode webtoon, la navigation vivait sous la
            barre : changer de page imposait de remonter en haut de
            l'écran, soit parcourir 650 000 px sur un chapitre de 303
            pages. */}
        <div className="seg" role="group" aria-label={t('lecteur.navigation')}>
          {/* Retour au début du chapitre. Demande du 2026-10-23 : sur une
              bande de plusieurs milliers de pixels, remonter à la main
              revient à défiler tout le chapitre. `scrollToPage(0)` couvre
              les deux modes (offset calculé en virtualisé, géométrie DOM
              en flux). Inactif sur la page 1, comme « ← ». */}
          <button
            className="seg-btn"
            disabled={index === 0}
            onClick={() => scrollToPage(0)}
            aria-label={t('lecteur.haut')}
            title={t('lecteur.haut')}
          >
            {'⤒'}
          </button>
          <button
            className="seg-btn"
            disabled={index === 0}
            onClick={() => scrollToPage(index - pasPage)}
            aria-label={t('lecteur.page.precedente')}
            title={t('lecteur.page.precedente')}
          >
            {sensRtl ? '→' : '←'}
          </button>
          <button
            className="seg-btn"
            disabled={index >= totalPages - 1}
            onClick={() => scrollToPage(index + pasPage)}
            aria-label={t('lecteur.page.suivante')}
            title={t('lecteur.page.suivante')}
          >
            {sensRtl ? '←' : '→'}
          </button>
        </div>

        {/* Auto-défilement : la bascule seule dans le dock, la vitesse vit
            dans le panneau d'options. Le bouton porte son état
            (`aria-pressed`), donc le glyphe seul ne le décrit pas. */}
        {modeLecture.mode === 'webtoon' && (
          <div className="seg" role="group" aria-label={t('lecteur.auto.groupe')}>
            <button
              className="seg-btn"
              aria-pressed={autoActif}
              onClick={basculerAuto}
              aria-label={autoActif ? t('lecteur.auto.pause') : t('lecteur.auto.jouer')}
              title={autoActif ? t('lecteur.auto.pause') : t('lecteur.auto.jouer')}
            >
              {autoActif ? '⏸' : '▶'}
            </button>
          </div>
        )}

        <button
          className={`seg-btn solo${pleinEcran ? ' on' : ''}`}
          aria-pressed={pleinEcran}
          onClick={() => void basculerPleinEcran()}
          title={t('lecteur.plein.ecran')}
        >
          {pleinEcran ? '⤡' : '⤢'}
        </button>

        {/* Les réglages de lecture vivent dans un panneau flottant (demandé
            le 2026-12-19) : le dock ne garde que les gestes de lecture. */}
        <button
          className={`seg-btn solo${optionsOuvertes ? ' on' : ''}`}
          data-guide="reader-options"
          aria-pressed={optionsOuvertes}
          aria-label={t('lecteur.options')}
          title={t('lecteur.options')}
          onClick={basculerOptions}
        >
          {'⚙'}
        </button>

        {/* Rail d'aperçus : affiché par défaut, se souvient d'être masqué.
            Le libellé seul ne dit rien — un bouton à glyphe porte son nom
            accessible ET son info-bulle. Le rail n'existe qu'en bande. */}
        {modeLecture.mode === 'webtoon' && (
          <button
            className={`seg-btn solo${railOuvert ? ' on' : ''}`}
            aria-pressed={railOuvert}
            aria-label={railOuvert ? t('lecteur.rail.masquer') : t('lecteur.rail.afficher')}
            onClick={basculerRail}
            title={railOuvert ? t('lecteur.rail.masquer') : t('lecteur.rail.afficher')}
          >
            {railOuvert ? '▤' : '▥'}
          </button>
        )}

        {/* Le zoom ne règle que la largeur de la bande : en mode pagé,
            l'ajustement fait ce travail. Il vit dans le panneau d'options. */}
        {chapters.length > 0 && (
          <>
            <select
              className="chapter-select"
              aria-label={t('lecteur.chapitre')}
              title={t('lecteur.chapitre.raccourci')}
              value={chapter.url}
              disabled={readerLoading}
              onChange={(e) => {
                const target = chapters.find((c) => c.url === e.target.value);
                if (target) void openReader(target);
              }}
            >
              {chapters.map((c) => (
                <option key={c.url} value={c.url}>
                  {chapterLabel(c)}
                </option>
              ))}
            </select>
            {/* Demande du 2026-10-25 : le raccourci n'était qu'une info-bulle sur
                le sélecteur — personne ne la voit. Il reste donc visible,
                mais en pastille « N/P » : la phrase complète occupait
                ~200 px et poussait toute la barre sur une deuxième ligne
                (mesuré : outillage de 932 px pour 1 280 px de fenêtre).
                Le texte entier reste en info-bulle. */}
            <span className="raccourci-clavier" title={t('lecteur.chapitre.raccourci')}>
              {t('lecteur.chapitre.raccourci.court')}
            </span>
            {positionChapitre > 0 && (
              <span
                className="muted"
                title={t('lecteur.chapitre.position', {
                  n: positionChapitre,
                  total: chapters.length,
                })}
              >
                {positionChapitre}/{chapters.length}
              </span>
            )}
          </>
        )}
        <form
          className="page-jump"
          onSubmit={(e) => {
            e.preventDefault();
            jumpToPage(pageJump);
          }}
        >
          <label className="page-jump-label" htmlFor="reader-page">
            {t('lecteur.page.intitre')}
          </label>
          <input
            id="reader-page"
            type="number"
            inputMode="numeric"
            min={1}
            max={totalPages}
            // Affiche le numéro de page courant quand aucun destinataire n'est saisi,
            // sinon la valeur tapée par l'utilisateur.
            value={pageJump || String(index + 1)}
            placeholder={String(index + 1)}
            onChange={(e) => setPageJump(e.target.value)}
            // La page affichée est le `value` ; le champ ne sert qu'à
            // saisir une destination. Sans cette remise à zéro, une valeur
            // saisie puis validée restait affichée pendant que le lecteur
            // continuait à tourner : on lisait « 50 » en étant page 4
            // (mesuré), donc la reprise paraissait ne pas reprendre.
            onBlur={() => setPageJump('')}
            aria-label={t('lia.aller.page')}
          />
          <span className="muted">/ {totalPages}</span>
        </form>
        </div>
        <button
          className="seg-btn dock-extremite"
          data-action="chapitre-suivant"
          disabled={!chapitreSuivant}
          onClick={() => chapitreSuivant && void openReader(chapitreSuivant)}
          aria-label={t('lecteur.chapitre.suivant')}
          title={t('lecteur.chapitre.suivant')}
        >
          {'»'}
        </button>

        {/* Panneau flottant des options de lecture, posé AU-DESSUS du dock :
            enfant du dock (positionné en absolu), donc il suit sa hauteur
            réelle et ne le chevauche jamais, même quand la barre passe sur
            deux lignes. Même esprit que le rail d'aperçus, qui flotte à côté
            de la bande. */}
        {optionsOuvertes && (
          <div className="options-lecture" data-guide="reader-options-panel" role="dialog" aria-label={t('lecteur.options')}>
            <div className="options-tete">
              <b>{t('lecteur.options')}</b>
              <button
                className="btn btn-ghost"
                onClick={basculerOptions}
                aria-label={t('lecteur.options.fermer')}
                title={t('lecteur.options.fermer')}
              >
                {'×'}
              </button>
            </div>

            <label className="options-ligne">
              <span>{t('lecteur.mode')}</span>
              <select
                className="chapter-select"
                value={modeLecture.mode}
                onChange={(e) => changerModeLecture({ mode: e.target.value as ModeLecture['mode'] })}
              >
                <option value="webtoon">{t('lecteur.mode.webtoon')}</option>
                <option value="page">{t('lecteur.mode.page')}</option>
              </select>
            </label>

            {modeLecture.mode === 'page' ? (
              <>
                <div className="options-ligne">
                  <span>{t('lecteur.mode.sens')}</span>
                  <button
                    className="seg-btn solo"
                    aria-pressed={modeLecture.sens === 'rtl'}
                    onClick={() =>
                      changerModeLecture({ sens: modeLecture.sens === 'rtl' ? 'ltr' : 'rtl' })
                    }
                    aria-label={t('lecteur.mode.sens')}
                  >
                    {modeLecture.sens.toUpperCase()}
                  </button>
                </div>
                <label className="options-ligne">
                  <span>{t('lecteur.mode.double')}</span>
                  <input
                    type="checkbox"
                    checked={modeLecture.double}
                    onChange={() => changerModeLecture({ double: !modeLecture.double })}
                  />
                </label>
                <label className="options-ligne">
                  <span>{t('lecteur.mode.ajustement')}</span>
                  <select
                    className="chapter-select"
                    value={modeLecture.ajustement}
                    onChange={(e) =>
                      changerModeLecture({
                        ajustement: e.target.value as ModeLecture['ajustement'],
                      })
                    }
                  >
                    <option value="largeur">{t('lecteur.mode.largeur')}</option>
                    <option value="hauteur">{t('lecteur.mode.hauteur')}</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="options-ligne">
                  <span>
                    {t('lecteur.largeur')} · {zoom}%
                  </span>
                  <input
                    type="range"
                    min={ZOOM_MIN}
                    max={ZOOM_MAX}
                    step={10}
                    value={zoom}
                    onChange={(e) => changeZoom(Number(e.target.value))}
                    aria-label={t('lecteur.largeur')}
                  />
                </label>
                <label className="options-ligne">
                  <span>
                    {t('lecteur.auto.vitesse')} ·{' '}
                    {t('lecteur.auto.vitesse.valeur', { n: vitesseAuto })}
                  </span>
                  <input
                    type="range"
                    min={VITESSE_MIN}
                    max={VITESSE_MAX}
                    step={10}
                    value={vitesseAuto}
                    onChange={(e) => changerVitesseAuto(Number(e.target.value))}
                    aria-label={t('lecteur.auto.vitesse')}
                  />
                </label>
              </>
            )}
          </div>
        )}
      </div>
      )}
    </>
  );
}
