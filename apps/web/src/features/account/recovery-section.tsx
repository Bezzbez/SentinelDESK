'use client';

import { me } from '@sentineldesk/contracts';
import { useRef, useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { RecoveryCodes } from '@/components/recovery-codes';
import { Button } from '@/components/ui/button';
import { call } from '@/lib/api';
import { PasswordDialog } from './password-dialog';
import { Section } from './section';

export function RecoverySection({ email }: { email: string }) {
  const announce = useAnnounce();
  // Stays in place when the button makes room for the codes, so focus can land here.
  const area = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const [codes, setCodes] = useState<string[]>();

  return (
    <Section
      title="Recovery codes"
      about="They let you in when you don't have your authenticator app. Make new ones if you lost them or used most of them."
    >
      <div ref={area} tabIndex={-1} className="outline-none">
        {codes ? (
          <RecoveryCodes
            codes={codes}
            action="Done"
            onSaved={() => {
              setCodes(undefined);
              announce('Your new recovery codes are active.');
            }}
          />
        ) : (
          <Button look="quiet" onClick={() => setAsking(true)}>
            Make new recovery codes
          </Button>
        )}
      </div>
      {asking && (
        <PasswordDialog
          title="Make new recovery codes?"
          action="Make new codes"
          email={email}
          send={(password) => call(me.renewRecoveryCodes, { body: { password } })}
          onDone={({ recoveryCodes }) => setCodes(recoveryCodes)}
          onClose={() => setAsking(false)}
          opener={area}
        >
          The codes you have now stop working.
        </PasswordDialog>
      )}
    </Section>
  );
}
