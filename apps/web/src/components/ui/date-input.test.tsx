import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterEach, expect, test } from 'vitest';
import { DateInput } from './date-input';

afterEach(cleanup);

function Form() {
  const { register, reset } = useForm({ defaultValues: { endsOn: '2031-05-01' } });
  return (
    <>
      <DateInput {...register('endsOn')} aria-label="End date" />
      <button onClick={() => reset({ endsOn: '2032-01-05' })}>Other</button>
    </>
  );
}

test('says the date in words, from the start, while typing and after a reset', () => {
  render(<Form />);
  const field = screen.getByLabelText<HTMLInputElement>('End date');
  expect(field.value).toBe('2031-05-01');
  screen.getByText('1 May 2031');
  fireEvent.change(field, { target: { value: '2031-02-03' } });
  screen.getByText('3 Feb 2031');
  fireEvent.change(field, { target: { value: '0203-02-03' } });
  expect(screen.queryByText(/Feb/)).toBeNull();
  fireEvent.change(field, { target: { value: '' } });
  expect(screen.queryByText(/20/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Other' }));
  screen.getByText('5 Jan 2032');
});
