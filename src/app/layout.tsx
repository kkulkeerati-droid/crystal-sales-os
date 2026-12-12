import type { Metadata } from 'next';
import { IBM_Plex_Sans_Thai, Plus_Jakarta_Sans } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import { SalesOSProvider } from '@/lib/store';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-thai',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Sale AITeamMate — AI Teammates for Sales Teams',
  description:
    'ระบบปฏิบัติการทีมขายอัจฉริยะ B2B/SME: Pipeline CRM, Voice MoM, AI Role-Play และ Team Command',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${plusJakartaSans.variable} ${ibmPlexSansThai.variable}`}
    >
      <body className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
        <SalesOSProvider>
          <AppShell>{children}</AppShell>
        </SalesOSProvider>
      </body>
    </html>
  );
}
