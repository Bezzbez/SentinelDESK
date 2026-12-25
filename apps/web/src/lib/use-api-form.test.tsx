import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { z } from 'zod';
import { renderPage } from '@/test/render';
import { ApiFailure } from './api';
import { useApiForm } from './use-api-form';

afterEach(cleanup);

const schema = z.strictObject({ name: z.string() });
function Form({ fields }: { fields: Record<string, string> }) {
  const { errors, problem, submit } = useApiForm({
    schema,
    defaultValues: { name: '' },
    send: () => Promise.reject(new ApiFailure(400, 'INVALID', 'Check the fields.', fields)),
    onDone: () => {},
  });
  return (
    <form onSubmit={submit}>
      <p>{errors.name?.message ?? 'no error'}</p>
      <p>{problem}</p>
      <button>Send</button>
    </form>
  );
}

test('errors land on fields of the form, and on nothing that every object has', async () => {
  renderPage(<Form fields={{ name: 'Too short.' }} />, {});
  act(() => screen.getByRole('button').click());
  expect(await screen.findByText('Too short.')).toBeTruthy();
  cleanup();

  const strange = JSON.parse('{"constructor":"a","__proto__":"b","toString":"c"}');
  renderPage(<Form fields={strange} />, {});
  act(() => screen.getByRole('button').click());
  // Not for a field, so the form shows the message as a whole.
  await waitFor(() => expect(screen.getByText('Check the fields.')).toBeTruthy());
  expect({}.constructor).toBe(Object);
});
