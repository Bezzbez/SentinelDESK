import '@fontsource-variable/figtree';
import '@fontsource-variable/montserrat';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: { default: 'SentinelDesk', template: '%s · SentinelDesk' },
  description: 'Project tasks and the security findings they fix, in one workspace.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#080d18', colorScheme: 'dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Pages are made per request, because each one carries its own nonce.
  await connection();
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
