'use client';

import { useI18n, type MessageKey } from './i18n';

export type GuideAction =
  | 'sources'
  | 'catalog'
  | 'lectures'
  | 'downloads'
  | 'reader'
  | 'settings';

export function GuideOverlay({
  onClose,
  onNavigate,
}: {
  onClose: () => void;
  onNavigate: (action: GuideAction) => void;
}) {
  const { t } = useI18n();
  const sections: { titre: MessageKey; texte: MessageKey; action: GuideAction; actionLabel: MessageKey }[] = [
    { titre: 'guide.global.sources.titre', texte: 'guide.global.sources.texte', action: 'sources', actionLabel: 'guide.action.sources' },
    { titre: 'guide.global.catalogue.titre', texte: 'guide.global.catalogue.texte', action: 'catalog', actionLabel: 'guide.action.catalogue' },
    { titre: 'guide.global.lectures.titre', texte: 'guide.global.lectures.texte', action: 'lectures', actionLabel: 'guide.action.lectures' },
    { titre: 'guide.global.telechargements.titre', texte: 'guide.global.telechargements.texte', action: 'downloads', actionLabel: 'guide.action.telechargements' },
    { titre: 'guide.global.lecteur.titre', texte: 'guide.global.lecteur.texte', action: 'reader', actionLabel: 'guide.action.lecteur' },
    { titre: 'guide.global.reglages.titre', texte: 'guide.global.reglages.texte', action: 'settings', actionLabel: 'guide.action.reglages' },
  ];

  return (
    <div className="guide-voile">
      <section className="guide-carte guide-carte-global" role="dialog" aria-modal="true" aria-label={t('guide.titre')}>
        <div className="guide-tete">
          <div>
            <span className="guide-etiquette">{t('guide.etiquette')}</span>
            <h2>{t('guide.titre')}</h2>
          </div>
          <button className="guide-fermer" type="button" onClick={onClose} aria-label={t('guide.fermer')}>
            {'×'}
          </button>
        </div>
        <p className="guide-intro">{t('guide.global.intro')}</p>
        <div className="guide-global-grille">
          {sections.map((section, i) => (
            <button
              className="guide-global-section"
              type="button"
              key={String(section.titre)}
              onClick={() => onNavigate(section.action)}
            >
              <span className="guide-numero">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3>{t(section.titre)}</h3>
                <p>{t(section.texte)}</p>
                <span className="guide-global-action">{t(section.actionLabel)} →</span>
              </div>
            </button>
          ))}
        </div>
        <div className="guide-actions guide-actions-global">
          <span />
          <button className="btn btn-primary" type="button" onClick={onClose}>
            {t('guide.terminer')}
          </button>
        </div>
      </section>
    </div>
  );
}
