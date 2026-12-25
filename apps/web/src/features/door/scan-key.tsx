import { CopyButton } from '@/components/copy-button';
import { QrCode } from './qr-code';

/** The key for an authenticator app: to scan, to open on the same phone, or to type. */
export function ScanKey({ secret, uri }: { secret: string; uri: string }) {
  return (
    <div className="grid gap-4">
      <h2 className="text-xl">1. Scan this with the app</h2>
      <QrCode
        text={uri}
        label="QR code for your authenticator app. The same key is written below."
      />
      <a
        href={uri}
        className="inline-flex min-h-11 items-center justify-self-start text-blue underline-offset-4 hover:underline md:hidden"
      >
        Open your authenticator app on this phone
      </a>
      <div className="grid justify-items-start gap-2">
        <p id="setup-key" className="text-soft">
          Can&apos;t scan it? Type this key in the app:
        </p>
        <code
          aria-labelledby="setup-key"
          className="font-sans tracking-wider wrap-anywhere select-all"
        >
          {secret.match(/.{1,4}/g)?.join(' ')}
        </code>
        <CopyButton text={secret} label="Copy the key" />
      </div>
    </div>
  );
}
