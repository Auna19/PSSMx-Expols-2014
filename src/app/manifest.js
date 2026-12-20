export default function manifest() {
  return {
    id: '/',
    name: 'PSSMx Expols — Police Secondary School Minna (2014 Set)',
    short_name: 'PSSMx Expols',
    description:
      'Official digital community, contributions, and financial transparency portal for the 2014 graduating set of Police Secondary School, Minna.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0F2342',
    theme_color: '#0F2342',
    icons: [
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192x192-maskable.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
