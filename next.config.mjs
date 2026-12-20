const isDev = process.env.NODE_ENV !== 'production';

function getSupabaseOrigin() {
  try {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (raw && !raw.includes('your-project-id')) {
      const parsed = new URL(raw);
      return {
        https: `https://${parsed.hostname}`,
        wss: `wss://${parsed.hostname}`,
        hostname: parsed.hostname,
      };
    }
  } catch {
    // fallback
  }
  return {
    https: 'https://*.supabase.co',
    wss: 'wss://*.supabase.co',
    hostname: '**.supabase.co',
  };
}

const supabaseOrigin = getSupabaseOrigin();

const ContentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  `img-src 'self' ${supabaseOrigin.https} data: blob:`,
  `media-src 'self' ${supabaseOrigin.https} blob: data:`,
  `connect-src 'self' ${supabaseOrigin.https} ${supabaseOrigin.wss}`,
  "worker-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: supabaseOrigin.hostname,
      },
    ],
    unoptimized: true,
  },
  async headers() {
    const noStoreHeaders = [
      { key: 'Cache-Control', value: 'private, no-store, no-cache, must-revalidate, max-age=0' },
      { key: 'Pragma', value: 'no-cache' },
    ];

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: ContentSecurityPolicy },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()',
          },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
      {
        source: '/dashboard/:path*',
        headers: noStoreHeaders,
      },
      {
        source: '/admin/:path*',
        headers: noStoreHeaders,
      },
      {
        source: '/api/:path*',
        headers: noStoreHeaders,
      },
      {
        source: '/.well-known/assetlinks.json',
        headers: [
          { key: 'Content-Type', value: 'application/json; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
    ];
  },
};

export default nextConfig;
