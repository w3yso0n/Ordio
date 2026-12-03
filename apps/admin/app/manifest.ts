import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ordio Panel',
    short_name: 'Ordio Panel',
    description: 'Ventas, caja y productos de tu negocio',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#f6f5f1',
    theme_color: '#f6f5f1',
    lang: 'es',
    icons: [
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  };
}
