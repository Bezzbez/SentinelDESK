import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { CancelButton, Modal, ModalActions, ModalFields } from './modal';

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
          <CancelButton />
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

test('Cancel closes an empty dialog and asks about typed text, like Escape', async () => {
  render(<Example />);
  const cancel = () => {
    const button = screen.getByRole('button', { name: 'Cancel' });
    button.focus();
    fireEvent.click(button);
  };
  write('Something long');
  cancel();
  fireEvent.click(await screen.findByRole('button', { name: 'Go on writing' }));
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Cancel'));
  expect((text() as HTMLTextAreaElement).value).toBe('Something long');
  write('');
  cancel();
  await gone();
});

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

test('going on writing returns to the field and to the place in it', async () => {
  render(<Example />);
  const field = text() as HTMLTextAreaElement;
  write('A long description');
  field.focus();
  field.setSelectionRange(6, 6);

  escape();
  fireEvent.click(await screen.findByRole('button', { name: 'Go on writing' }));
  await waitFor(() => expect(document.activeElement).toBe(field));
  expect([field.selectionStart, field.selectionEnd]).toEqual([6, 6]);

  // Escape again means the same.
  escape();
  await screen.findByRole('alertdialog');
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Go on writing'));
  escape();
  await waitFor(() => expect(document.activeElement).toBe(field));
  expect(field.selectionStart).toBe(6);
});

test('Escape right after the question appears goes on writing as well', async () => {
  render(<Example />);
  const field = text();
  write('A long description');
  field.focus();

  // `act` would finish the work that a very quick key comes in the middle of.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  try {
    const press = () =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    const pressed = new Promise<void>((done) =>
      document.addEventListener('focusin', function quick({ target }) {
        if ((target as Element).textContent !== 'Go on writing') return;
        document.removeEventListener('focusin', quick);
        queueMicrotask(() => {
          press();
          done();
        });
      }),
    );
    press();
    await pressed;
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(field));
  } finally {
    vi.unstubAllGlobals();
  }
});

test('only the fields scroll, and a fading edge says that there are more', () => {
  let measure: () => void = () => undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(done: () => void) {
        measure = done;
      }
      observe() {}
      disconnect() {}
    },
  );
  render(
    <Modal title="New" onClose={() => undefined} opener={{ current: null }}>
      <ModalFields>
        <textarea aria-label="Text" />
      </ModalFields>
      <ModalActions>
        <button>Save</button>
      </ModalActions>
    </Modal>,
  );
  const box = text().closest('.overflow-y-auto')!;
  expect(box.getAttribute('role')).toBeNull();
  expect(box.contains(screen.getByRole('button', { name: 'Save' }))).toBe(false);
  expect(box.contains(screen.getByRole('heading', { name: 'New' }))).toBe(false);

  const edges = () =>
    [...box.parentElement!.children]
      .slice(1)
      .map((edge) => 'more' in (edge as HTMLElement).dataset);
  expect(edges()).toEqual([false, false]);
  Object.defineProperties(box, { scrollHeight: { value: 900 }, clientHeight: { value: 500 } });
  act(() => measure());
  expect(edges()).toEqual([false, true]);
  fireEvent.scroll(box, { target: { scrollTop: 200 } });
  expect(edges()).toEqual([true, true]);
  fireEvent.scroll(box, { target: { scrollTop: 400 } });
  expect(edges()).toEqual([true, false]);
  vi.unstubAllGlobals();
});
