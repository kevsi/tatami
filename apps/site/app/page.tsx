import { ThemeToggle } from './theme-toggle';

const DEPOT = 'https://github.com/kevsi/tatami';
const VERSIONS = `${DEPOT}/releases/latest`;

export default function Page() {
  return (
    <>
      <AppBar />
      <main id="haut" className="page">
        <Hero />
        <Fonctionnalites />
        <Lecteur />
        <Confidentialite />
        <Telecharger />
        <Aide />
      </main>
      <Pied />
    </>
  );
}

function AppBar() {
  return (
    <header className="appbar">
      <div className="appbar-inner">
        <a className="brand" href="#haut" aria-label="Tatami, retour en haut">
          <span className="logo" aria-hidden="true" />
          Tatami
        </a>
        <nav className="tabs" aria-label="Sections du site">
          <a className="tab" href="#fonctionnalites">
            Fonctionnalités
          </a>
          <a className="tab" href="#lecteur">
            Lecteur
          </a>
          <a className="tab" href="#confidentialite">
            Confidentialité
          </a>
          <a className="tab" href="#telecharger">
            Télécharger
          </a>
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="hero">
      <div className="hero-texte">
        <p className="surtitre">
          <span className="point" aria-hidden="true" />
          Windows · GPLv3 · sans compte
        </p>
        <h1>
          Tout votre manga, <span className="dore">posé à plat</span>.
        </h1>
        <p className="lead">
          Plus de 1&nbsp;370 sources, un lecteur vertical, une bibliothèque et le
          téléchargement hors ligne réunis dans une seule application de bureau.
          Aucun compte, aucune télémétrie.
        </p>
        <div className="actions">
          <a className="btn btn-primary" href={VERSIONS}>
            <IconeTelechargement />
            Télécharger pour Windows
          </a>
          <a className="btn" href={DEPOT}>
            <IconeCode />
            Voir le code
          </a>
        </div>
        <p className="note">
          .msi ou -setup.exe · Windows 10/11, 64 bits · moteur Java inclus
        </p>
      </div>

      <div className="hero-apercu" aria-hidden="true">
        <div className="fenetre">
          <div className="fenetre-barre">
            <span className="brand brand-mini">
              <span className="logo" />
              Tatami
            </span>
            <span className="tabs-mini">
              <span className="tab-mini actif">Catalogue</span>
              <span className="tab-mini">Bibliothèque</span>
              <span className="tab-mini">Téléchargements</span>
              <span className="tab-mini">Réglages</span>
            </span>
          </div>
          <div className="fenetre-corps">
            <div className="champ-faux">
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              Rechercher une série, un auteur…
            </div>
            <div className="chips">
              <span className="chip actif">Français</span>
              <span className="chip">English</span>
              <span className="chip">日本語</span>
              <span className="chip">Español</span>
              <span className="chips-note">1&nbsp;370 sources</span>
            </div>
            <div className="manga-grid-mini">
              <ApercuCarte teinte={1} initiale="H" titre="Hanabi" chapitres={12} />
              <ApercuCarte teinte={2} initiale="K" titre="Kitsune" chapitres={48} />
              <ApercuCarte teinte={3} initiale="S" titre="Le Sablier" chapitres={7} />
              <ApercuCarte teinte={2} initiale="P" titre="Pluie d'été" chapitres={21} />
              <ApercuCarte teinte={3} initiale="R" titre="Ronin" chapitres={33} />
              <ApercuCarte teinte={1} initiale="L" titre="La Lanterne" chapitres={9} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ApercuCarte({
  teinte,
  initiale,
  titre,
  chapitres,
}: {
  teinte: 1 | 2 | 3;
  initiale: string;
  titre: string;
  chapitres: number;
}) {
  return (
    <article className="manga-mini">
      <span className={`thumb teinte-${teinte}`}>
        {initiale}
        <span className="card-count">{chapitres}</span>
      </span>
      <span className="label">{titre}</span>
    </article>
  );
}

function Fonctionnalites() {
  return (
    <section id="fonctionnalites" className="section">
      <header className="section-tete">
        <span className="etiquette">Fonctionnalités</span>
        <h2>Fait pour lire, pas pour scroller.</h2>
        <p className="sub">Six choses que Tatami fait, sans compte et sans nuage.</p>
      </header>
      <div className="grille-fonctions">
        <Carte
          titre="Catalogue"
          icone={
            <>
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </>
          }
        >
          Plus de 1&nbsp;370 sources, recherche globale, filtres par langue et tri.
        </Carte>
        <Carte
          titre="Lecteur"
          icone={
            <>
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
            </>
          }
        >
          Défilement vertical virtualisé, saut de page, zoom et raccourcis
          clavier. Reprise à la page exacte.
        </Carte>
        <Carte
          titre="Bibliothèque"
          icone={<path d="M6 3h12v18l-6-4-6 4Z" />}
        >
          Favoris, catégories, historique et signets à la page. L&apos;incognito
          masque le contenu adulte sur l&apos;accueil.
        </Carte>
        <Carte
          titre="Hors ligne"
          icone={
            <>
              <path d="M12 3v10" />
              <path d="m8 9 4 4 4-4" />
              <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </>
          }
        >
          Téléchargement des chapitres en <code>.cbz</code>, file d&apos;attente
          et reprise. Vos lectures restent sur votre disque.
        </Carte>
        <Carte
          titre="Nouveautés"
          icone={
            <>
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.7 21a2 2 0 0 1-3.4 0" />
            </>
          }
        >
          Chapitres récents et notifications pour les favoris que vous suivez.
        </Carte>
        <Carte
          titre="Interface"
          icone={
            <>
              <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2" />
              <circle cx="16" cy="6" r="2" />
              <circle cx="8" cy="12" r="2" />
              <circle cx="16" cy="18" r="2" />
            </>
          }
        >
          Français et anglais, thèmes clair et sombre, et des réglages de lecture
          qui restent d&apos;une session à l&apos;autre.
        </Carte>
      </div>
    </section>
  );
}

function Carte({
  titre,
  icone,
  children,
}: {
  titre: string;
  icone: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article className="carte">
      <span className="icone" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {icone}
        </svg>
      </span>
      <h3>{titre}</h3>
      <p>{children}</p>
    </article>
  );
}

function Lecteur() {
  return (
    <section id="lecteur" className="section">
      <div className="spotlight">
        <div className="spotlight-texte">
          <span className="etiquette">Lecteur</span>
          <h2>Une bande, pas des pages qui sautent.</h2>
          <p className="sub">
            Le lecteur de Tatami est une bande verticale virtualisée : seules les
            pages visibles restent montées, donc un webtoon de 300 pages défile
            comme un chapitre de 12.
          </p>
          <ul className="liste-checks">
            <li>Reprise à la page exacte, chapitre compris.</li>
            <li>Saut de page, zoom et raccourcis clavier.</li>
            <li>
              Une page que la source ne sert pas est annoncée, jamais une image
              cassée.
            </li>
          </ul>
        </div>
        <div className="spotlight-apercu" aria-hidden="true">
          <div className="fenetre lecteur-fenetre">
            <div className="lecteur-bande">
              <div className="page-faux">
                <span className="case case-large">
                  <span className="bulle" />
                </span>
                <span className="case case-trame" />
                <span className="case case-sombre" />
                <span className="case case-bande" />
              </div>
              <div className="page-faux">
                <span className="case case-sombre">
                  <span className="bulle" />
                </span>
                <span className="case" />
                <span className="case case-trame" />
                <span className="case case-large" />
              </div>
              <div className="page-faux">
                <span className="case case-large case-trame" />
                <span className="case" />
                <span className="case">
                  <span className="bulle" />
                </span>
              </div>
            </div>
            <div className="lecteur-barre">
              <span className="btn-ronde">
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </span>
              <span className="lecteur-compteur">Page 7 / 19</span>
              <span className="btn-ronde">
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </span>
              <span className="chip actif lecteur-etiquette">Webtoon</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Confidentialite() {
  return (
    <section id="confidentialite" className="section">
      <header className="section-tete">
        <span className="etiquette">Confidentialité</span>
        <h2>Tout reste sur votre machine.</h2>
        <p className="sub">Pas de compte, pas de télémétrie, pas de nuage.</p>
      </header>
      <div className="panneau-grille">
        <div className="panel">
          <table className="info-table">
            <thead>
              <tr>
                <th scope="col">Donnée</th>
                <th scope="col">Emplacement</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Bibliothèque, favoris, historique</td>
                <td>
                  <code>%APPDATA%\Tatami\tatami.db</code>
                </td>
              </tr>
              <tr>
                <td>Cache d&apos;images</td>
                <td>
                  <code>%APPDATA%\Tatami\cache\</code>
                </td>
              </tr>
              <tr>
                <td>Téléchargements</td>
                <td>
                  <code>%APPDATA%\Tatami\downloads\</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Le réseau, seulement quand il sert</h3>
          <ul className="liste-puces">
            <li>les sources que vous consultez ;</li>
            <li>la vérification des favoris par le planificateur, désactivable ;</li>
            <li>la résolution DNS en DNS-over-HTTPS via Cloudflare ;</li>
            <li>
              une mise à jour du moteur, uniquement si vous fournissez vous-même
              le manifeste signé.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function Telecharger() {
  return (
    <section id="telecharger" className="section">
      <div className="panel panel-cta">
        <div className="cta-texte">
          <span className="etiquette">Télécharger</span>
          <h2>Prêt à poser le tapis ?</h2>
          <p>
            Deux installateurs pour Windows 10/11 64 bits : <code>.msi</code>{' '}
            (Windows Installer) ou <code>-setup.exe</code> (NSIS). Le moteur et son
            runtime Java sont inclus.
          </p>
          <div className="actions">
            <a className="btn btn-primary" href={VERSIONS}>
              <IconeTelechargement />
              Télécharger (.msi)
            </a>
            <a className="btn" href={VERSIONS}>
              <IconeTelechargement />
              Télécharger (-setup.exe)
            </a>
          </div>
          <p className="note">
            Version non signée : SmartScreen peut afficher « Windows a protégé
            votre PC ». Cliquez sur « Informations complémentaires », puis
            « Exécuter quand même », après avoir comparé le SHA-256 publié dans la
            release.
          </p>
        </div>
        <div className="cta-stats" aria-hidden="true">
          <div className="stat">
            <b>1&nbsp;370+</b>
            <span>sources</span>
          </div>
          <div className="stat">
            <b>0</b>
            <span>compte requis</span>
          </div>
          <div className="stat">
            <b>FR · EN</b>
            <span>interface</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Aide() {
  return (
    <section className="section">
      <header className="section-tete">
        <span className="etiquette">Aide</span>
        <h2>Problèmes courants.</h2>
      </header>
      <div className="faq">
        <Question
          titre="SmartScreen bloque l'installation"
          reponse="Version non signée : cliquez sur « Informations complémentaires », puis « Exécuter quand même », après vérification du SHA-256."
        />
        <Question
          titre="Une fenêtre de vérification s'ouvre"
          reponse="La source demande un contrôle Cloudflare. Résolvez-le dans la fenêtre : Tatami réutilise ensuite les cookies."
        />
        <Question
          titre="Une source renvoie une erreur"
          reponse="Le site est peut-être indisponible ou bloqué. Essayez une autre source ; les journaux de diagnostic donnent le détail."
        />
        <Question
          titre="Une page reste vide"
          reponse="La source ne sert pas cette page ; le lecteur l'indique au lieu d'afficher une image cassée."
        />
      </div>
    </section>
  );
}

function Question({ titre, reponse }: { titre: string; reponse: string }) {
  return (
    <details className="faq-item">
      <summary>
        {titre}
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <p>{reponse}</p>
    </details>
  );
}

function Pied() {
  return (
    <footer className="pied">
      <div className="pied-inner">
        <div className="pied-haut">
          <div className="pied-marque">
            <span className="brand">
              <span className="logo" aria-hidden="true" />
              Tatami
            </span>
            <p className="muted">Client desktop de lecture de manga pour Windows.</p>
          </div>
          <nav className="pied-liens" aria-label="Liens externes">
            <a href={DEPOT}>GitHub</a>
            <a href={VERSIONS}>Versions</a>
            <a href={`${DEPOT}/blob/main/LICENSE`}>Licence GPLv3</a>
          </nav>
        </div>
        <p className="pied-credits">
          Construit sur{' '}
          <a href="https://github.com/KotatsuApp/Kotatsu">Kotatsu</a>,{' '}
          <a href="https://github.com/Kotatsu-Redo/Kotatsu-Redo">Kotatsu-Redo</a>{' '}
          et{' '}
          <a href="https://github.com/Kotatsu-Redo/kotatsu-parsers-redo">
            kotatsu-parsers-redo
          </a>
          . Code sous GPLv3. Tatami n&apos;héberge et ne distribue aucun contenu
          protégé : les sources sont des sites tiers consultés à la demande,
          comme un navigateur.
        </p>
      </div>
    </footer>
  );
}

function IconeTelechargement() {
  return (
    <svg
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
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function IconeCode() {
  return (
    <svg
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
      <path d="m8 7-5 5 5 5" />
      <path d="m16 7 5 5-5 5" />
    </svg>
  );
}
