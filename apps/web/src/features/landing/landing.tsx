import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { DecodeText } from '@/components/decode-text';
import { Magnetic } from '@/components/magnetic';
import { buttonStyle } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { ChainPanel, DatesPanel, ProofPanel, WorkPanel } from './panels';
import { Sky } from './sky';
import { Story } from './story';
import { Tour } from './tour';

const side = 'px-[max(5vw,1rem)]';
/**
 * Below the crystal, the text can come in front of it, so it brings its own dark ground. It fades
 * at the top and the bottom and goes on past both sides, where its section cuts it off.
 */
const ground =
  'relative before:absolute before:-inset-x-[100vw] before:-top-20 before:-bottom-20 before:-z-10 before:bg-[linear-gradient(transparent,rgb(8_13_24/0.88)_7rem_calc(100%-7rem),transparent)] beside:before:hidden';

/** What visitors see at "/". Every rule it names is one that the API enforces: docs/product-spec.md. */
export function Landing() {
  return (
    <>
      <main data-dark>
        <Story>
          <Sky />
          <header
            className={cn(
              'absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-5',
              side,
            )}
          >
            <Logo className="text-[min(1.25rem,5.6vw)] sm:text-[1.625rem]" />
            <SignIn look="quiet" />
          </header>
          <section
            className={cn(
              'flex min-h-svh items-end overflow-x-clip pt-28 pb-20 beside:items-center',
              side,
            )}
          >
            <div
              className={cn('animate-rise grid max-w-130 grid-cols-[minmax(0,1fr)] gap-5', ground)}
            >
              <h1 className="text-[clamp(min(2.125rem,11vw),4.3vw,3.375rem)] leading-[1.06]">
                Projects and security findings in one workspace
              </h1>
              <p className="max-w-[44ch] text-lg text-ink/85">
                SentinelDesk connects the work your team plans with the security problems it has to
                fix.
              </p>
              <div className="flex flex-wrap gap-3">
                <SignIn />
                <a href="#plan" className={buttonStyle({ look: 'quiet' })}>
                  See how it works
                </a>
              </div>
              <p className="text-sm text-soft">
                You join by invitation. Open the link in your email to start.
              </p>
            </div>
          </section>
          <Chapter id="plan" title="Plan the work" panel={<WorkPanel />}>
            Projects, owners and dates in one place, so that a late task is seen before it delays
            the next one.
          </Chapter>
          <Chapter title="See which finding blocks it" panel={<ChainPanel />}>
            Every finding points to the task that fixes it and to the project that waits for it.
          </Chapter>
          <Chapter title="Catch dates that can’t work" panel={<DatesPanel />}>
            When a finding is due before its task ends, both teams see it while there is still time.
          </Chapter>
          <Chapter title="Close it with proof" panel={<ProofPanel />}>
            A fix counts when someone else has tested it and written down how.
          </Chapter>
        </Story>

        <section className={cn('border-t border-line py-24 wide:py-32', side)}>
          <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 wide:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
            <div className="grid content-start gap-4">
              <h2 className="text-[clamp(min(1.875rem,11vw),3.4vw,2.625rem)] leading-[1.1]">
                What SentinelDesk won’t let anyone do
              </h2>
              <p className="max-w-[40ch] text-lg text-soft">
                The server checks these rules for every request. A hidden button is never the only
                protection.
              </p>
            </div>
            <dl className="divide-y divide-line border-y border-line">
              {refusals.map(({ what, why }) => (
                <div key={what} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-2">
                  <dt className="font-medium">{what}</dt>
                  <dd className="text-soft">{why}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="overflow-hidden border-t border-line py-24 wide:py-32">
          <div className={cn('mb-8 grid justify-items-center gap-3 text-center', side)}>
            <h2 className="text-[clamp(min(1.875rem,11vw),3.4vw,2.625rem)] leading-[1.1]">
              Look around before you sign in
            </h2>
            <p className="text-lg text-soft">Five pages of the app, with sample data.</p>
          </div>
          <div className={side}>
            <Tour />
          </div>
        </section>

        <section className={cn('pb-24 wide:pb-32', side)}>
          <div className="lit mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-12 gap-y-6 rounded-xl px-6 py-10 sm:px-12">
            <div className="grid gap-2">
              <h2 className="text-[min(2rem,10vw)] leading-[1.15]">
                <DecodeText>Open your workspace</DecodeText>
              </h2>
              <p className="max-w-[52ch] text-soft">
                Not a member yet? Ask an admin of your organization for an invitation.
              </p>
            </div>
            <SignIn />
          </div>
        </section>
      </main>
      <footer className={cn('border-t border-line py-8 text-sm text-soft', side)}>
        <p className="mx-auto max-w-6xl">
          All people, projects and findings on this page are samples.
        </p>
      </footer>
    </>
  );
}

const refusals = [
  {
    what: 'Confirm their own fix',
    why: 'Whoever owned the finding or its task can’t retest it, even after handing it over.',
  },
  {
    what: 'Close a serious finding without evidence',
    why: 'A critical or high finding passes only with a link to the proof, and a critical one needs a second person too.',
  },
  {
    what: 'Finish a project with an open critical finding',
    why: 'The project can’t be completed until that finding is closed.',
  },
  {
    what: 'Play down a critical finding',
    why: 'Only an admin can lower it, with a reason that stays in the history.',
  },
  {
    what: 'Rewrite the audit trail',
    why: 'Every change is recorded, and no page or role can edit or delete a record.',
  },
  {
    what: 'Look into another organization',
    why: 'The answer is the same as for something that doesn’t exist.',
  },
];

function Chapter({
  id,
  title,
  panel,
  children,
}: {
  id?: string;
  title: string;
  panel: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        'flex min-h-svh items-end overflow-x-clip pt-24 pb-20 beside:items-center beside:pb-24',
        side,
      )}
    >
      <div className={cn('grid w-full max-w-125 grid-cols-[minmax(0,1fr)] gap-5', ground)}>
        <h2 className="text-[clamp(min(1.875rem,11vw),3.4vw,2.625rem)] leading-[1.1]">{title}</h2>
        <p className="max-w-[44ch] text-lg text-ink/85">{children}</p>
        {panel}
      </div>
    </section>
  );
}

const SignIn = ({ look }: { look?: 'quiet' }) => (
  <Magnetic>
    <Link href="/sign-in" className={buttonStyle({ look })}>
      Sign in
    </Link>
  </Magnetic>
);
