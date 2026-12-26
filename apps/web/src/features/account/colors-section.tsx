'use client';

import { Section } from '@/components/section';
import { Toggle } from '@/components/ui/toggle';
import { changeTheme, useTheme } from '@/lib/theme';

export function ColorsSection() {
  const theme = useTheme();
  return (
    <Section title="Colors" about="Kept in this browser. Other devices keep their own.">
      <Toggle
        on={theme === 'light'}
        onChange={(light, from) => changeTheme(light ? 'light' : 'dark', from)}
        className="justify-self-start"
      >
        Light colors
      </Toggle>
    </Section>
  );
}
