import React from 'react';
import type { Metadata, Viewport } from 'next';
import Providers from '@/components/Providers';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import PWAInstallPrompt from '@/components/PWAInstallPrompt';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#020617',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'ETalk - Real-time Voice Language Practice',
  description: 'Instantly create or join live audio rooms to practice languages with learners worldwide.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ETalk',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: '/icons/icon-192.png',
    shortcut: '/favicon.ico',
    apple: '/icons/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased font-sans">
        <Providers>
          {children}
          <ServiceWorkerRegister />
          <PWAInstallPrompt />
        </Providers>
      </body>
    </html>
  );
}
