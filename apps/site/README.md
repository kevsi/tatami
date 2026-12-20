# Tatami — site de présentation

Application Next.js (App Router, export statique) qui présente Tatami avec le
style de l'application de bureau : mêmes tokens, mêmes polices, mêmes formes.

## Lancer

```powershell
pnpm -C apps/site dev      # http://localhost:3002
pnpm -C apps/site build    # export statique dans apps/site/out
```

`out/` se sert avec n'importe quel hébergeur de fichiers statiques.

## Thème

Le bouton de la barre supérieure bascule clair/sombre et mémorise le choix dans
`localStorage` (`tatami-site.apparence`). Pour forcer un thème (capture,
partage) : `?apparence=clair` ou `?apparence=sombre`.

Le thème est posé **avant hydratation** par un script bloquant de
`app/layout.tsx`, comme dans l'application : le HTML exporté ne peut pas
contenir une préférence qui vit sur la machine.

## Fichiers

- `app/page.tsx` — contenu et sections.
- `app/globals.css` — tokens copiés de `apps/desktop/app/globals.css` (thème
  « Mangas Kaï ») et styles propres au site.
- `app/theme-toggle.tsx` — bascule de thème (seul composant client).
- `app/layout.tsx` — métadonnées et script d'avant-hydratation.
- `public/logo.svg` — favicon, carré nacre de la marque.
- `public/fonts/` — Fredoka et Open Sans (OFL, fichiers de licence inclus).
