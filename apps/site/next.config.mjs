/** @type {import('next').NextConfig} */
const nextConfig = {
  // Site de présentation : aucune donnée par requête, donc export statique
  // (`out/`) servable par n'importe quel hébergeur de fichiers.
  output: 'export',
  images: {
    unoptimized: true,
  },
  // Pas d'indicateur flottant de développement dans le coin de la page.
  devIndicators: false,
};

export default nextConfig;
