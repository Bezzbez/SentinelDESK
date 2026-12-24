import { PageMissing } from '@/components/page-missing';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center p-6">
      <PageMissing />
    </main>
  );
}
