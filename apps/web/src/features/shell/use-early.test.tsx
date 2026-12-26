import { act, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { rememberEarly } from './early';
import { useEarly } from './use-early';

afterEach(() => {
  window.early?.stop.abort();
  window.early = undefined;
  document.body.innerHTML = '';
});

const send = vi.fn();
function Page() {
  useEarly();
  const [text, setText] = useState('');
  const [kind, setKind] = useState('any');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send(text, kind);
      }}
    >
      <input aria-label="Text" value={text} onChange={(event) => setText(event.target.value)} />
      <select aria-label="Kind" value={kind} onChange={(event) => setKind(event.target.value)}>
        <option>any</option>
        <option>late</option>
      </select>
      <button>Send</button>
      <output>{`${text}, ${kind}`}</output>
    </form>
  );
}

test('what someone types and presses before the page is ready counts as soon as it is', async () => {
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(<Page />);
  // The way it runs in the page.
  new Function(rememberEarly)();
  const text = screen.getByLabelText<HTMLInputElement>('Text');
  const kind = screen.getByLabelText<HTMLSelectElement>('Kind');
  text.value = 'scope';
  text.dispatchEvent(new Event('input', { bubbles: true }));
  kind.value = 'late';
  kind.dispatchEvent(new Event('input', { bubbles: true }));
  screen.getByRole('button').click();
  expect(send).not.toHaveBeenCalled();

  await act(async () => void hydrateRoot(box, <Page />));
  expect(screen.getByRole('status').textContent).toBe('scope, late');
  expect(text.value).toBe('scope');
  expect(send).toHaveBeenCalledOnce();
  expect(window.early).toBeUndefined();

  // From now on the page does everything itself, once.
  act(() => screen.getByRole('button').click());
  expect(send).toHaveBeenCalledTimes(2);
});

test('it waits for what is around the page, such as Next following the address', async () => {
  let following = false;
  const chosen = vi.fn();
  function Filter() {
    useEarly();
    return (
      <select aria-label="Sort by" onChange={() => chosen(following)}>
        <option>date</option>
        <option>priority</option>
      </select>
    );
  }
  function Around() {
    useEffect(() => {
      following = true;
    }, []);
    return <Filter />;
  }
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(<Around />);
  new Function(rememberEarly)();
  const sort = screen.getByLabelText<HTMLSelectElement>('Sort by');
  sort.value = 'priority';
  sort.dispatchEvent(new Event('input', { bubbles: true }));

  await act(async () => void hydrateRoot(box, <Around />));
  expect(chosen).toHaveBeenCalledExactlyOnceWith(true);
});

test('a page that the browser drew itself has nothing to catch up on', () => {
  render(<Page />);
  expect(screen.getByRole('status').textContent).toBe(', any');
});
