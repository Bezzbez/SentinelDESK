import '@fontsource-variable/figtree';
import '@fontsource-variable/montserrat';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { barColor, themeCookie, toTheme } from '@/lib/kept-theme';

export const metadata: Metadata = {
  title: { default: 'SentinelDesk', template: '%s · SentinelDesk' },
  description: 'Project tasks and the security findings they fix, in one workspace.',
  robots: { index: false, follow: false },
};
const keptTheme = async () => toTheme((await cookies()).get(themeCookie)?.value);

export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: barColor[await keptTheme()],
    // The page ends above the keyboard of a phone, so the buttons of a dialog are never behind it.
    // Safari does not know this yet.
    interactiveWidget: 'resizes-content',
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Pages are made per request, because each one carries its own nonce.
  await connection();
  return (
    <html lang="en" data-theme={await keptTheme()}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
