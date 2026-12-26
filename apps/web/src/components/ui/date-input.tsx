import { useState, type ComponentProps, type RefCallback } from 'react';
import { dayText } from '@/lib/days';
import { Input } from './field';

type Props = Omit<ComponentProps<'input'>, 'type' | 'ref'> & {
  ref?: RefCallback<HTMLInputElement>;
};

/**
 * The browser decides how a date looks in its field, so 01/05/2027 can be the 1st of May or the 5th
 * of January. The words below cannot be misread. Screen readers already read the field in words.
 */
export function DateInput({ ref, onChange, ...rest }: Props) {
  const [day, setDay] = useState('');
  return (
    <span className="grid gap-1">
      <Input
        {...rest}
        type="date"
        // The form fills the field through this, also when it starts again with other values.
        ref={(field) => {
          ref?.(field);
          if (field) setDay(field.value);
          return () => {
            ref?.(null);
          };
        }}
        onChange={(event) => {
          setDay(event.target.value);
          onChange?.(event);
        }}
      />
      {/* While a year is typed it has fewer digits. */}
      {day >= '1000' && (
        <span aria-hidden="true" className="text-sm text-soft tabular-nums">
          {dayText(day)}
        </span>
      )}
    </span>
  );
}
