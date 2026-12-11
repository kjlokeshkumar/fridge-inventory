import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sourashtra Chef',
  description: 'AI-powered fridge and pantry tracking for Sourashtra-inspired cooking on Android & iOS',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Sourashtra Chef',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <main className="page-wrapper container">{children}</main>
        <footer className="site-footer">
          <Link href="/privacy">Privacy Policy</Link>
          {' · '}
          <Link href="/delete-account">Delete Account</Link>
        </footer>
      </body>
    </html>
  );
}
