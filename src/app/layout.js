import './globals.css';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ProfileProvider } from '@/components/providers/ProfileProvider';

export const metadata = {
  title: 'PSSMx Expols — Police Secondary School Minna (2014 Set)',
  description:
    'Official digital home for the 2014 graduating set of Police Secondary School, Minna. Reconnecting classmates, managing contributions, and preserving school memories.',
  icons: {
    icon: '/images/logo-expols.png',
    shortcut: '/images/logo-expols.png',
    apple: '/images/logo-expols.png',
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
        <ToastProvider>
          <ProfileProvider>{children}</ProfileProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
