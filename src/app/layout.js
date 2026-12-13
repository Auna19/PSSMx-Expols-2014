import './globals.css';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ProfileProvider } from '@/components/providers/ProfileProvider';
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt';
import AppSplashScreen from '@/components/pwa/AppSplashScreen';
import NetworkStatusBanner from '@/components/pwa/NetworkStatusBanner';

export const viewport = {
  themeColor: '#0F2342',
};

export const metadata = {
  title: 'PSSMx Expols — Police Secondary School Minna (2014 Set)',
  description:
    'Official digital home for the 2014 graduating set of Police Secondary School, Minna. Reconnecting classmates, managing contributions, and preserving school memories.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'PSSMx Expols',
  },
  icons: {
    icon: '/images/logo-expols.png',
    shortcut: '/images/logo-expols.png',
    apple: '/icons/icon-192x192.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen overflow-x-hidden bg-surface text-slate-900 antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-xl focus:bg-navy-900 focus:px-4 focus:py-2.5 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <ToastProvider>
          <ProfileProvider>
            <NetworkStatusBanner />
            <AppSplashScreen />
            {children}
            <PwaInstallPrompt />
          </ProfileProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
