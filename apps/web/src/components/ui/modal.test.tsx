import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, expect, test } from 'vitest';
import { Modal } from './modal';

afterEach(cleanup);

function Example() {
  const [open, setOpen] = useState(true);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={opener}>Open</button>
      {open && (
        <Modal title="New" onClose={() => setOpen(false)} opener={opener}>
          <textarea aria-label="Text" />
        </Modal>
      )}
    </>
  );
}
const text = () => screen.getByLabelText('Text');
const write = (value: string) => {
  fireEvent.focusIn(text());
  fireEvent.change(text(), { target: { value } });
};
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
const clickOutside = async () => {
  // The dialog starts listening a moment after it opens.
  await new Promise((resolve) => setTimeout(resolve, 0));
  fireEvent.pointerDown(document.body, { button: 0, pointerType: 'mouse' });
  fireEvent.click(document.body);
};
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

test('an empty dialog closes at once, with Escape or a click outside', async () => {
  render(<Example />);
  escape();
  await gone();
  cleanup();
  render(<Example />);
  await clickOutside();
  await gone();
});

test('a click outside does not close what someone has written', async () => {
  render(<Example />);
  write('A long description');
  await clickOutside();
  screen.getByRole('dialog', { name: 'New' });
  expect((text() as HTMLTextAreaElement).value).toBe('A long description');
});

test('Escape asks first, and an emptied field is not worth asking about', async () => {
  render(<Example />);
  write('A long description');
  escape();
  await screen.findByRole('alertdialog', { name: 'Close without saving?' });
  fireEvent.click(screen.getByRole('button', { name: 'Go on writing' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect((text() as HTMLTextAreaElement).value).toBe('A long description');
  escape();
  fireEvent.click(await screen.findByRole('button', { name: 'Close without saving' }));
  await gone();
  cleanup();

  render(<Example />);
  write('Something');
  write('');
  escape();
  await gone();
});
