import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Announcer, useAnnounce } from './announcer';
import { ChangingNumber } from './changing-number';
import { Menu, MenuContent, MenuItem, MenuTrigger } from './ui/menu';
import { Table, Row } from './ui/table';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('messages wait behind the newest one, three at most, and each leaves by itself', () => {
  vi.useFakeTimers();
  let say: (text: string) => void = () => undefined;
  const Page = () => {
    const announce = useAnnounce();
    say = announce;
    return null;
  };
  render(
    <Announcer>
      <Page />
    </Announcer>,
  );
  const shown = () => [...screen.getByRole('status').children].map((one) => one.textContent);
  act(() => say('One'));
  act(() => void vi.advanceTimersByTime(3000));
  for (const text of ['Two', 'Three', 'Four']) act(() => say(text));
  expect(shown()).toEqual(['Four', 'Three', 'Two']);
  act(() => void vi.advanceTimersByTime(7300));
  expect(shown()).toEqual([]);
});

test('a number rolls only when it changes, and says nothing else meanwhile', () => {
  const { container, rerender } = render(<ChangingNumber n={9} />);
  const look = () => container.firstElementChild!.className;
  expect(look()).not.toMatch(/animate/);
  rerender(<ChangingNumber n={10} />);
  expect(look()).toMatch(/animate-count-up/);
  expect(container.textContent).toBe('10');
  rerender(<ChangingNumber n={8} />);
  expect(look()).toMatch(/animate-count-down/);
  expect(container.textContent).toBe('8');
});

test('a menu grows out of its button for a mouse, and is there at once by keyboard', () => {
  render(
    <Menu>
      <MenuTrigger>More</MenuTrigger>
      <MenuContent>
        <MenuItem>Rename</MenuItem>
      </MenuContent>
    </Menu>,
  );
  const button = screen.getByRole('button', { name: 'More' });
  fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
  expect(screen.getByRole('menu').className).toMatch(/animate-open/);
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  expect(screen.queryByRole('menu')).toBeNull();
  fireEvent.keyDown(button, { key: 'Enter' });
  expect(screen.getByRole('menu').className).not.toMatch(/animate-open/);
});

test('when a row leaves, only the ones below it move, and only then', () => {
  let grown: () => void = () => undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(done: () => void) {
        grown = done;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const moved: (string | null)[] = [];
  HTMLElement.prototype.animate = function (this: HTMLElement) {
    moved.push(this.textContent);
    return {} as Animation;
  };
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.children.length * 40;
  });
  const table = (names: string[]) => (
    <Table label="Teams" columns={['Team']}>
      {names.map((name) => (
        <Row key={name}>
          <td>{name}</td>
        </Row>
      ))}
    </Table>
  );
  const { rerender } = render(table(['a', 'b', 'c', 'd']));
  grown();
  rerender(table(['a', 'c', 'd']));
  expect(moved).toEqual(['c', 'd']);
  grown();
  // Another order, or a filter that takes more than one away, is not a row that was deleted.
  rerender(table(['d', 'c', 'a']));
  rerender(table(['d']));
  expect(moved).toEqual(['c', 'd']);
});
