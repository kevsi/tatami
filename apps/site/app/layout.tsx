import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Tatami — votre mangathèque de bureau',
  description:
    'Tatami réunit plus de 1 370 sources, un lecteur vertical, une bibliothèque et le téléchargement hors ligne dans une seule application Windows. Aucun compte, aucune télémétrie.',
  icons: { icon: '/logo.svg' },
};

/**
 * Applique le thème **avant** que React n'hydrate, comme l'application
 * (`apps/desktop/app/layout.tsx`) : le HTML exporté est produit au build et ne
 * peut pas contenir une préférence qui vit sur la machine. Un script bloquant
 * dans le `<head>` évite l'éclair de thème sombre, et `suppressHydrationWarning`
 * sur `<html>` empêche React de signaler cet écart qui n'en est pas un.
 *
 * `?apparence=clair|sombre` force un thème (captures, partage) et prime sur la
 * préférence enregistrée.
 */
const AVANT_HYDRATATION = `(function(){try{
  var force = new URLSearchParams(location.search).get('apparence');
  var t = (force === 'clair' || force === 'sombre')
    ? force
    : (localStorage.getItem('tatami-site.apparence') === 'clair' ? 'clair' : 'sombre');
  document.documentElement.setAttribute('data-apparence', t);
}catch(e){document.documentElement.setAttribute('data-apparence','sombre');}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="dark light" />
        <script dangerouslySetInnerHTML={{ __html: AVANT_HYDRATATION }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
