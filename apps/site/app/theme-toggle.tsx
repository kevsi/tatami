'use client';

/**
 * Bascule clair/sombre. L'état vit sur `<html data-apparence>` (posé avant
 * hydratation par le script de `layout.tsx`) et dans `localStorage` ; le
 * composant ne porte donc aucune donnée React qui pourrait diverger du HTML
 * statique. L'icône affichée est choisie en CSS sur `[data-apparence]`.
 */
export function ThemeToggle() {
  function basculer() {
    const racine = document.documentElement;
    const suivant =
      racine.getAttribute('data-apparence') === 'clair' ? 'sombre' : 'clair';
    racine.setAttribute('data-apparence', suivant);
    try {
      localStorage.setItem('tatami-site.apparence', suivant);
    } catch {
      /* stockage indisponible : le thème reste valable pour la session */
    }
  }

  return (
    <button
      type="button"
      className="btn btn-ghost theme-toggle"
      onClick={basculer}
      aria-label="Changer de thème"
    >
      <svg
        className="icone-soleil"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg
        className="icone-lune"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
    </button>
  );
}
